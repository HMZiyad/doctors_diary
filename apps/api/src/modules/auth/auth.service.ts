import { randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { HttpStatus, Injectable } from '@nestjs/common';
import {
  DEFAULT_CHAIRS,
  DEFAULT_PROCEDURES,
  DEFAULT_WORKING_HOURS,
  ERROR_CODES,
  ROLE_PERMISSIONS,
  type AuthSessionItem,
  type AuthSuccessResponse,
  type ChangePasswordInput,
  type ClinicProfile,
  type Disable2faInput,
  type Enable2faInput,
  type ForgotPasswordInput,
  type LoginInput,
  type LoginResponse,
  type RegisterClinicInput,
  type ResetPasswordInput,
  type TwoFactorSetupResponse,
  type Verify2faInput,
} from '@dental-crm/shared';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import QRCode from 'qrcode';
import type { AuthContext, RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import {
  decryptSecret,
  encryptSecret,
  generateOpaqueToken,
  sha256Hex,
} from '../../common/security/crypto';
import {
  parseTtlToMs,
  signAccessToken,
  signRefreshToken,
  signTwoFactorChallengeToken,
  verifyRefreshToken,
  verifyTwoFactorChallengeToken,
} from '../../common/security/jwt';
import { MailerService } from '../../common/security/mailer';
import { hashPassword, verifyPassword } from '../../common/security/password';
import { buildOtpauthUrl, generateTotpSecret, verifyTotpCode } from '../../common/security/totp';
import { getEnv } from '../../config/env';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  clinics,
  passwordResetTokens,
  proceduresCatalog,
  userSessions,
  users,
  type ClinicRow,
  type UserRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { mapAuthUser, mapClinicRow } from '../clinics/clinic-mapper';

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
    private readonly mailerService: MailerService,
  ) {}

  async register(input: RegisterClinicInput, meta: RequestMetadata): Promise<AuthSuccessResponse> {
    const env = getEnv();
    const passwordHash = await hashPassword(input.password);
    const refreshTtlMs = parseTtlToMs(env.JWT_REFRESH_TTL);
    const sessionId = randomUUID();
    const jti = randomUUID();

    const baseSlug =
      input.clinicSlug ??
      (input.clinicName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 80) ||
        'clinic');

    const result = await this.dbService.withSystemAuth(async (tx) => {
      const existingBySlug = await tx
        .select({ id: clinics.id })
        .from(clinics)
        .where(eq(clinics.slug, baseSlug))
        .limit(1);

      let slug = baseSlug;
      if (existingBySlug.length > 0) {
        if (input.clinicSlug) {
          throw new AppException(
            ERROR_CODES.CONFLICT,
            'That clinic URL code is already in use. Please choose a different one.',
            HttpStatus.CONFLICT,
          );
        }
        slug = `${baseSlug.slice(0, 72)}-${randomBytes(3).toString('hex')}`;
      }

      const [clinicRow] = await tx
        .insert(clinics)
        .values({
          name: input.clinicName,
          slug,
          phone: input.phone ?? null,
          email: input.email,
          address: input.address ?? null,
          toothNumberingSystem: input.toothNumberingSystem,
          currency: input.currency,
          timezone: input.timezone,
          settings: {
            workingHours: input.workingHours ?? DEFAULT_WORKING_HOURS,
            chairs: input.chairs ?? DEFAULT_CHAIRS,
            dateFormat: 'DD/MM/YYYY',
            locale: 'en',
            onboardingCompleted: true,
          },
        })
        .returning();

      if (!clinicRow) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create clinic.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const [userRow] = await tx
        .insert(users)
        .values({
          clinicId: clinicRow.id,
          name: input.ownerName,
          email: input.email,
          passwordHash,
          role: 'owner',
          isActive: true,
          lastLoginAt: new Date(),
        })
        .returning();

      if (!userRow) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create owner account.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const refreshToken = signRefreshToken(
        { sub: userRow.id, clinicId: clinicRow.id, sessionId, jti },
        env.JWT_REFRESH_SECRET,
        env.JWT_REFRESH_TTL,
      );

      await tx.insert(userSessions).values({
        id: sessionId,
        clinicId: clinicRow.id,
        userId: userRow.id,
        refreshTokenHash: sha256Hex(refreshToken),
        userAgent: meta.userAgent,
        ip: meta.ip,
        expiresAt: new Date(Date.now() + refreshTtlMs),
      });

      await tx.insert(proceduresCatalog).values(
        DEFAULT_PROCEDURES.map((proc) => ({
          clinicId: clinicRow.id,
          code: proc.code,
          name: proc.name,
          category: proc.category,
          description: proc.description ?? null,
          defaultPrice: proc.defaultPrice,
          estMaterialCost: proc.estMaterialCost,
          estDurationMin: proc.estDurationMin,
          isActive: true,
        })),
      );

      await this.auditService.writeInTx(tx, {
        clinicId: clinicRow.id,
        userId: userRow.id,
        entity: 'clinic',
        entityId: clinicRow.id,
        action: 'create',
        after: mapClinicRow(clinicRow) as unknown as Record<string, unknown>,
        meta,
      });

      await this.auditService.writeInTx(tx, {
        clinicId: clinicRow.id,
        userId: userRow.id,
        entity: 'user',
        entityId: userRow.id,
        action: 'login',
        meta,
      });

      const accessToken = signAccessToken(
        {
          sub: userRow.id,
          clinicId: clinicRow.id,
          role: userRow.role,
          email: userRow.email,
          sessionId,
        },
        env.JWT_ACCESS_SECRET,
        env.JWT_ACCESS_TTL,
      );

      return this.buildAuthSuccessResponse(accessToken, refreshToken, userRow, clinicRow);
    });

    return result;
  }

  async login(input: LoginInput, meta: RequestMetadata): Promise<LoginResponse> {
    const env = getEnv();

    const matches = await this.dbService.withSystemAuth(async (tx) => {
      const conditions = [
        eq(users.email, input.email),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ];
      if (input.clinicSlug) {
        conditions.push(eq(clinics.slug, input.clinicSlug));
      }
      return tx
        .select({ user: users, clinic: clinics })
        .from(users)
        .innerJoin(clinics, eq(clinics.id, users.clinicId))
        .where(and(...conditions));
    });

    if (matches.length === 0) {
      throw new AppException(
        ERROR_CODES.INVALID_CREDENTIALS,
        "Email or password didn't match. Please try again.",
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (matches.length > 1) {
      throw new AppException(
        ERROR_CODES.CLINIC_SELECTION_REQUIRED,
        'This email belongs to multiple clinics. Please select your clinic to continue.',
        HttpStatus.CONFLICT,
        matches.map((m) => ({ slug: m.clinic.slug, name: m.clinic.name })),
      );
    }

    const match = matches[0];
    if (!match) {
      throw new AppException(
        ERROR_CODES.INVALID_CREDENTIALS,
        "Email or password didn't match. Please try again.",
        HttpStatus.UNAUTHORIZED,
      );
    }

    const { user, clinic } = match;
    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      const remainingMin = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000),
      );
      throw new AppException(
        ERROR_CODES.ACCOUNT_LOCKED,
        `Too many failed sign-in attempts. Please try again in ${remainingMin} minute${remainingMin === 1 ? '' : 's'}.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const passwordValid = await verifyPassword(input.password, user.passwordHash);
    if (!passwordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const lockedUntil =
        nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS
          ? new Date(Date.now() + LOCKOUT_DURATION_MS)
          : null;

      await this.dbService.withClinic(clinic.id, async (tx) => {
        await tx
          .update(users)
          .set({
            failedLoginAttempts: nextAttempts,
            lockedUntil,
            updatedAt: new Date(),
          })
          .where(eq(users.id, user.id));
      });

      if (lockedUntil) {
        throw new AppException(
          ERROR_CODES.ACCOUNT_LOCKED,
          'Too many failed sign-in attempts. Your account is locked for 15 minutes.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      throw new AppException(
        ERROR_CODES.INVALID_CREDENTIALS,
        "Email or password didn't match. Please try again.",
        HttpStatus.UNAUTHORIZED,
      );
    }

    if (user.totpEnabled && user.totpSecretEncrypted) {
      await this.dbService.withClinic(clinic.id, async (tx) => {
        await tx
          .update(users)
          .set({ failedLoginAttempts: 0, lockedUntil: null, updatedAt: new Date() })
          .where(eq(users.id, user.id));
      });

      const challengeToken = signTwoFactorChallengeToken(
        { sub: user.id, clinicId: clinic.id },
        env.JWT_ACCESS_SECRET,
      );
      return {
        requiresTwoFactor: true,
        challengeToken,
        user: {
          name: user.name,
          email: user.email,
        },
      };
    }

    return this.dbService.withClinic(clinic.id, async (tx) =>
      this.createSessionAndIssueTokens(tx, user, clinic, meta),
    );
  }

  async verifyTwoFactor(
    input: Verify2faInput,
    meta: RequestMetadata,
  ): Promise<AuthSuccessResponse> {
    const env = getEnv();
    let challenge;
    try {
      challenge = verifyTwoFactorChallengeToken(input.challengeToken, env.JWT_ACCESS_SECRET);
    } catch {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Your verification step expired. Please sign in again.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    return this.dbService.withClinic(challenge.clinicId, async (tx) => {
      const [row] = await tx
        .select({ user: users, clinic: clinics })
        .from(users)
        .innerJoin(clinics, eq(clinics.id, users.clinicId))
        .where(
          and(
            eq(users.id, challenge.sub),
            eq(users.clinicId, challenge.clinicId),
            eq(users.isActive, true),
            isNull(users.deletedAt),
          ),
        )
        .limit(1);

      if (!row || !row.user.totpEnabled || !row.user.totpSecretEncrypted) {
        throw new AppException(
          ERROR_CODES.UNAUTHORIZED,
          'Two-factor authentication is not active for this account.',
          HttpStatus.UNAUTHORIZED,
        );
      }

      const secret = decryptSecret(row.user.totpSecretEncrypted, env.TOTP_ENCRYPTION_KEY);
      if (!verifyTotpCode(secret, input.code)) {
        throw new AppException(
          ERROR_CODES.INVALID_2FA_CODE,
          "That 6-digit code didn't match. Check your authenticator app and try again.",
          HttpStatus.UNAUTHORIZED,
        );
      }

      return this.createSessionAndIssueTokens(tx, row.user, row.clinic, meta);
    });
  }

  async refresh(refreshToken: string, meta: RequestMetadata): Promise<AuthSuccessResponse> {
    const env = getEnv();
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken, env.JWT_REFRESH_SECRET);
    } catch {
      throw new AppException(
        ERROR_CODES.UNAUTHORIZED,
        'Your session expired. Please sign in again.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    const incomingHash = sha256Hex(refreshToken);

    const outcome = await this.dbService.withClinic(payload.clinicId, async (tx) => {
      const [row] = await tx
        .select({ session: userSessions, user: users, clinic: clinics })
        .from(userSessions)
        .innerJoin(users, eq(users.id, userSessions.userId))
        .innerJoin(clinics, eq(clinics.id, users.clinicId))
        .where(
          and(
            eq(userSessions.id, payload.sessionId),
            eq(userSessions.userId, payload.sub),
            eq(userSessions.clinicId, payload.clinicId),
          ),
        )
        .limit(1);

      if (
        !row ||
        row.session.revokedAt !== null ||
        row.session.expiresAt <= new Date() ||
        !row.user.isActive ||
        row.user.deletedAt !== null
      ) {
        return { ok: false as const };
      }

      const storedBuf = Buffer.from(row.session.refreshTokenHash, 'utf8');
      const incomingBuf = Buffer.from(incomingHash, 'utf8');
      if (storedBuf.length !== incomingBuf.length || !timingSafeEqual(storedBuf, incomingBuf)) {
        // Possible refresh token replay — revoke the session immediately.
        await tx
          .update(userSessions)
          .set({ revokedAt: new Date() })
          .where(eq(userSessions.id, row.session.id));
        return { ok: false as const };
      }

      const nextRefreshToken = signRefreshToken(
        {
          sub: row.user.id,
          clinicId: row.clinic.id,
          sessionId: row.session.id,
          jti: randomUUID(),
        },
        env.JWT_REFRESH_SECRET,
        env.JWT_REFRESH_TTL,
      );

      const refreshTtlMs = parseTtlToMs(env.JWT_REFRESH_TTL);
      await tx
        .update(userSessions)
        .set({
          refreshTokenHash: sha256Hex(nextRefreshToken),
          lastUsedAt: new Date(),
          expiresAt: new Date(Date.now() + refreshTtlMs),
          ip: meta.ip,
          userAgent: meta.userAgent,
        })
        .where(eq(userSessions.id, row.session.id));

      const accessToken = signAccessToken(
        {
          sub: row.user.id,
          clinicId: row.clinic.id,
          role: row.user.role,
          email: row.user.email,
          sessionId: row.session.id,
        },
        env.JWT_ACCESS_SECRET,
        env.JWT_ACCESS_TTL,
      );

      return {
        ok: true as const,
        response: this.buildAuthSuccessResponse(
          accessToken,
          nextRefreshToken,
          row.user,
          row.clinic,
        ),
      };
    });

    if (!outcome.ok) {
      throw new AppException(
        ERROR_CODES.SESSION_REVOKED,
        'Your session is no longer active. Please sign in again.',
        HttpStatus.UNAUTHORIZED,
      );
    }

    return outcome.response;
  }

  async logout(auth: AuthContext, meta: RequestMetadata): Promise<void> {
    await this.dbService.withClinic(auth.clinicId, async (tx) => {
      await tx
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(userSessions.id, auth.sessionId), eq(userSessions.userId, auth.userId)));

      await this.auditService.writeInTx(tx, {
        clinicId: auth.clinicId,
        userId: auth.userId,
        entity: 'user_session',
        entityId: auth.sessionId,
        action: 'logout',
        meta,
      });
    });
  }

  async logoutAll(auth: AuthContext, meta: RequestMetadata): Promise<void> {
    await this.dbService.withClinic(auth.clinicId, async (tx) => {
      await tx
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(userSessions.userId, auth.userId), isNull(userSessions.revokedAt)));

      await this.auditService.writeInTx(tx, {
        clinicId: auth.clinicId,
        userId: auth.userId,
        entity: 'user',
        entityId: auth.userId,
        action: 'logout',
        after: { scope: 'all_sessions' },
        meta,
      });
    });
  }

  async me(auth: AuthContext): Promise<{
    user: ReturnType<typeof mapAuthUser>;
    clinic: ClinicProfile;
    permissions: (typeof ROLE_PERMISSIONS)[AuthContext['role']];
  }> {
    return this.dbService.withClinic(auth.clinicId, async (tx) => {
      const [row] = await tx
        .select({ user: users, clinic: clinics })
        .from(users)
        .innerJoin(clinics, eq(clinics.id, users.clinicId))
        .where(eq(users.id, auth.userId))
        .limit(1);

      if (!row) {
        throw new AppException(
          ERROR_CODES.UNAUTHORIZED,
          'User not found.',
          HttpStatus.UNAUTHORIZED,
        );
      }

      return {
        user: mapAuthUser(row.user),
        clinic: mapClinicRow(row.clinic),
        permissions: ROLE_PERMISSIONS[row.user.role],
      };
    });
  }

  async listSessions(auth: AuthContext): Promise<AuthSessionItem[]> {
    return this.dbService.withClinic(auth.clinicId, async (tx) => {
      const rows = await tx
        .select()
        .from(userSessions)
        .where(
          and(
            eq(userSessions.clinicId, auth.clinicId),
            eq(userSessions.userId, auth.userId),
            isNull(userSessions.revokedAt),
            gt(userSessions.expiresAt, new Date()),
          ),
        )
        .orderBy(desc(userSessions.lastUsedAt));

      return rows.map((row) => ({
        id: row.id,
        userAgent: row.userAgent,
        ip: row.ip,
        lastUsedAt: row.lastUsedAt.toISOString(),
        expiresAt: row.expiresAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
        isCurrent: row.id === auth.sessionId,
      }));
    });
  }

  async revokeSession(auth: AuthContext, sessionId: string, meta: RequestMetadata): Promise<void> {
    await this.dbService.withClinic(auth.clinicId, async (tx) => {
      const [revoked] = await tx
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(userSessions.id, sessionId),
            eq(userSessions.clinicId, auth.clinicId),
            eq(userSessions.userId, auth.userId),
            isNull(userSessions.revokedAt),
          ),
        )
        .returning({ id: userSessions.id });

      if (!revoked) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Active session not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId: auth.clinicId,
        userId: auth.userId,
        entity: 'user_session',
        entityId: sessionId,
        action: 'logout',
        after: { revokedByUser: true },
        meta,
      });
    });
  }

  async setupTwoFactor(auth: AuthContext): Promise<TwoFactorSetupResponse> {
    const env = getEnv();
    const secret = generateTotpSecret();
    const encrypted = encryptSecret(secret, env.TOTP_ENCRYPTION_KEY);

    await this.dbService.withClinic(auth.clinicId, async (tx) => {
      await tx
        .update(users)
        .set({
          totpSecretEncrypted: encrypted,
          totpEnabled: false,
          updatedAt: new Date(),
        })
        .where(eq(users.id, auth.userId));
    });

    const otpauthUrl = buildOtpauthUrl({ secret, email: auth.email });
    const qrDataUrl = await QRCode.toDataURL(otpauthUrl, { width: 220, margin: 1 });
    return { secret, otpauthUrl, qrDataUrl };
  }

  async enableTwoFactor(
    auth: AuthContext,
    input: Enable2faInput,
    meta: RequestMetadata,
  ): Promise<{ totpEnabled: true }> {
    const env = getEnv();
    return this.dbService.withClinic(auth.clinicId, async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, auth.userId)).limit(1);
      if (!user || !user.totpSecretEncrypted) {
        throw new AppException(
          ERROR_CODES.VALIDATION_ERROR,
          'Please start two-factor setup before verifying a code.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const secret = decryptSecret(user.totpSecretEncrypted, env.TOTP_ENCRYPTION_KEY);
      if (!verifyTotpCode(secret, input.code)) {
        throw new AppException(
          ERROR_CODES.INVALID_2FA_CODE,
          "That 6-digit code didn't match. Please check your authenticator app and try again.",
          HttpStatus.BAD_REQUEST,
        );
      }

      await tx
        .update(users)
        .set({ totpEnabled: true, updatedAt: new Date() })
        .where(eq(users.id, auth.userId));

      await this.auditService.writeInTx(tx, {
        clinicId: auth.clinicId,
        userId: auth.userId,
        entity: 'user',
        entityId: auth.userId,
        action: 'update',
        after: { totpEnabled: true },
        meta,
      });

      return { totpEnabled: true };
    });
  }

  async disableTwoFactor(
    auth: AuthContext,
    input: Disable2faInput,
    meta: RequestMetadata,
  ): Promise<{ totpEnabled: false }> {
    const env = getEnv();
    return this.dbService.withClinic(auth.clinicId, async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, auth.userId)).limit(1);
      if (!user || !user.totpEnabled || !user.totpSecretEncrypted) {
        throw new AppException(
          ERROR_CODES.VALIDATION_ERROR,
          'Two-factor authentication is not enabled.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const passwordOk = await verifyPassword(input.password, user.passwordHash);
      if (!passwordOk) {
        throw new AppException(
          ERROR_CODES.INVALID_CREDENTIALS,
          'Your current password is incorrect.',
          HttpStatus.UNAUTHORIZED,
        );
      }

      const secret = decryptSecret(user.totpSecretEncrypted, env.TOTP_ENCRYPTION_KEY);
      if (!verifyTotpCode(secret, input.code)) {
        throw new AppException(
          ERROR_CODES.INVALID_2FA_CODE,
          "That 6-digit code didn't match.",
          HttpStatus.BAD_REQUEST,
        );
      }

      await tx
        .update(users)
        .set({ totpEnabled: false, totpSecretEncrypted: null, updatedAt: new Date() })
        .where(eq(users.id, auth.userId));

      await this.auditService.writeInTx(tx, {
        clinicId: auth.clinicId,
        userId: auth.userId,
        entity: 'user',
        entityId: auth.userId,
        action: 'update',
        after: { totpEnabled: false },
        meta,
      });

      return { totpEnabled: false };
    });
  }

  async changePassword(
    auth: AuthContext,
    input: ChangePasswordInput,
    meta: RequestMetadata,
  ): Promise<{ ok: true }> {
    const nextHash = await hashPassword(input.newPassword);

    return this.dbService.withClinic(auth.clinicId, async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, auth.userId)).limit(1);
      if (!user) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
      }

      const currentOk = await verifyPassword(input.currentPassword, user.passwordHash);
      if (!currentOk) {
        throw new AppException(
          ERROR_CODES.INVALID_CREDENTIALS,
          'Your current password is incorrect.',
          HttpStatus.UNAUTHORIZED,
        );
      }

      await tx
        .update(users)
        .set({ passwordHash: nextHash, updatedAt: new Date() })
        .where(eq(users.id, auth.userId));

      // Revoke all other sessions when password changes.
      await tx
        .update(userSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(userSessions.userId, auth.userId),
            ne(userSessions.id, auth.sessionId),
            isNull(userSessions.revokedAt),
          ),
        );

      await this.auditService.writeInTx(tx, {
        clinicId: auth.clinicId,
        userId: auth.userId,
        entity: 'user',
        entityId: auth.userId,
        action: 'update',
        after: { passwordChanged: true },
        meta,
      });

      return { ok: true };
    });
  }

  async forgotPassword(
    input: ForgotPasswordInput,
    meta: RequestMetadata,
  ): Promise<{ ok: true; message: string }> {
    const env = getEnv();
    const genericMessage = 'If an account matches that email, we sent password reset instructions.';

    const matches = await this.dbService.withSystemAuth(async (tx) => {
      const conditions = [
        eq(users.email, input.email),
        eq(users.isActive, true),
        isNull(users.deletedAt),
      ];
      if (input.clinicSlug) {
        conditions.push(eq(clinics.slug, input.clinicSlug));
      }
      return tx
        .select({ user: users, clinic: clinics })
        .from(users)
        .innerJoin(clinics, eq(clinics.id, users.clinicId))
        .where(and(...conditions));
    });

    if (matches.length !== 1 || !matches[0]) {
      return { ok: true, message: genericMessage };
    }

    const { user, clinic } = matches[0];
    const rawToken = generateOpaqueToken(32);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    await this.dbService.withClinic(clinic.id, async (tx) => {
      await tx.insert(passwordResetTokens).values({
        clinicId: clinic.id,
        userId: user.id,
        tokenHash,
        expiresAt,
      });

      await this.auditService.writeInTx(tx, {
        clinicId: clinic.id,
        userId: user.id,
        entity: 'password_reset',
        entityId: user.id,
        action: 'create',
        meta,
      });
    });

    const resetLink = `${env.APP_URL}/reset-password?token=${encodeURIComponent(rawToken)}`;
    await this.mailerService.sendMail({
      to: user.email,
      subject: `Reset your ${clinic.name} Dental CRM password`,
      text: `Hi ${user.name},\n\nUse this link within 1 hour to reset your password:\n${resetLink}\n\nIf you didn't ask for this, you can safely ignore this email.`,
      html: `<p>Hi ${user.name},</p><p>Click the link below within 1 hour to reset your password for <strong>${clinic.name}</strong>:</p><p><a href="${resetLink}">${resetLink}</a></p><p>If you didn't ask for this, you can safely ignore this email.</p>`,
    });

    return { ok: true, message: genericMessage };
  }

  async resetPassword(
    input: ResetPasswordInput,
    meta: RequestMetadata,
  ): Promise<{ ok: true; message: string }> {
    const tokenHash = sha256Hex(input.token);
    const nextPasswordHash = await hashPassword(input.newPassword);

    const outcome = await this.dbService.withSystemAuth(async (tx) => {
      const [row] = await tx
        .select()
        .from(passwordResetTokens)
        .where(
          and(
            eq(passwordResetTokens.tokenHash, tokenHash),
            isNull(passwordResetTokens.usedAt),
            gt(passwordResetTokens.expiresAt, new Date()),
          ),
        )
        .limit(1);

      if (!row) {
        return { ok: false as const };
      }

      const now = new Date();
      await tx
        .update(users)
        .set({
          passwordHash: nextPasswordHash,
          failedLoginAttempts: 0,
          lockedUntil: null,
          updatedAt: now,
        })
        .where(eq(users.id, row.userId));

      await tx
        .update(passwordResetTokens)
        .set({ usedAt: now })
        .where(eq(passwordResetTokens.id, row.id));

      await tx
        .update(userSessions)
        .set({ revokedAt: now })
        .where(and(eq(userSessions.userId, row.userId), isNull(userSessions.revokedAt)));

      await this.auditService.writeInTx(tx, {
        clinicId: row.clinicId,
        userId: row.userId,
        entity: 'password_reset',
        entityId: row.userId,
        action: 'update',
        after: { passwordReset: true },
        meta,
      });

      return { ok: true as const };
    });

    if (!outcome.ok) {
      throw new AppException(
        ERROR_CODES.INVALID_RESET_TOKEN,
        'This password reset link is invalid or has expired. Please request a new one.',
        HttpStatus.BAD_REQUEST,
      );
    }

    return { ok: true, message: 'Password updated. You can now sign in.' };
  }

  private async createSessionAndIssueTokens(
    tx: AppDatabase,
    user: UserRow,
    clinic: ClinicRow,
    meta: RequestMetadata,
  ): Promise<AuthSuccessResponse> {
    const env = getEnv();
    const sessionId = randomUUID();
    const jti = randomUUID();
    const refreshTtlMs = parseTtlToMs(env.JWT_REFRESH_TTL);
    const now = new Date();

    const refreshToken = signRefreshToken(
      { sub: user.id, clinicId: clinic.id, sessionId, jti },
      env.JWT_REFRESH_SECRET,
      env.JWT_REFRESH_TTL,
    );

    await tx
      .update(users)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(users.id, user.id));

    await tx.insert(userSessions).values({
      id: sessionId,
      clinicId: clinic.id,
      userId: user.id,
      refreshTokenHash: sha256Hex(refreshToken),
      userAgent: meta.userAgent,
      ip: meta.ip,
      expiresAt: new Date(Date.now() + refreshTtlMs),
      lastUsedAt: now,
    });

    await this.auditService.writeInTx(tx, {
      clinicId: clinic.id,
      userId: user.id,
      entity: 'user',
      entityId: user.id,
      action: 'login',
      meta,
    });

    const accessToken = signAccessToken(
      {
        sub: user.id,
        clinicId: clinic.id,
        role: user.role,
        email: user.email,
        sessionId,
      },
      env.JWT_ACCESS_SECRET,
      env.JWT_ACCESS_TTL,
    );

    return this.buildAuthSuccessResponse(
      accessToken,
      refreshToken,
      { ...user, lastLoginAt: now },
      clinic,
    );
  }

  private buildAuthSuccessResponse(
    accessToken: string,
    refreshToken: string,
    user: UserRow,
    clinic: ClinicRow,
  ): AuthSuccessResponse {
    return {
      requiresTwoFactor: false,
      accessToken,
      refreshToken,
      user: mapAuthUser(user),
      clinic: mapClinicRow(clinic),
      permissions: ROLE_PERMISSIONS[user.role],
    };
  }
}
