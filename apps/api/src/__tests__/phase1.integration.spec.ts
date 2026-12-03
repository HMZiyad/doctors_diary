import 'reflect-metadata';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { eq } from 'drizzle-orm';
import { Pool } from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../app.module';
import { HttpExceptionFilter } from '../common/filters/http-exception.filter';
import { sha256Hex } from '../common/security/crypto';
import { generateTotpCode } from '../common/security/totp';
import { DbService } from '../db/db.service';
import { clinics, passwordResetTokens, users } from '../db/schema';

const hasDatabase = Boolean(process.env['DATABASE_URL']);

describe.skipIf(!hasDatabase)(
  'Phase 1 Integration: Auth, Onboarding, RBAC, Clinics, Users & RLS',
  () => {
    let app: INestApplication;
    let dbService: DbService;
    const createdClinicIds: string[] = [];

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
        imports: [AppModule],
      }).compile();

      app = moduleRef.createNestApplication();
      app.useGlobalFilters(new HttpExceptionFilter());
      await app.init();
      dbService = moduleRef.get(DbService);
    });

    afterAll(async () => {
      if (createdClinicIds.length > 0 && process.env['DATABASE_URL']) {
        const pool = new Pool({ connectionString: process.env['DATABASE_URL'] });
        try {
          for (const id of createdClinicIds) {
            await pool.query('DELETE FROM procedures_catalog WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM audit_log WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM password_reset_tokens WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM user_sessions WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM users WHERE clinic_id = $1', [id]);
            await pool.query('DELETE FROM clinics WHERE id = $1', [id]);
          }
        } finally {
          await pool.end();
        }
      }
      await app.close();
    });

    it('supports clinic registration, settings update, team RBAC, 2FA, session revocation, lockout, password reset, and tenant isolation', async () => {
      const suffix = Date.now();
      const ownerEmail = `owner-${suffix}@testclinic.local`;
      const clinicASlug = `test-clinic-a-${suffix}`;
      const clinicBSlug = `test-clinic-b-${suffix}`;

      // 1. Register Clinic A
      const regARes = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Dr. Owner A',
          email: ownerEmail,
          password: 'Password123!',
          clinicName: 'Test Clinic A',
          clinicSlug: clinicASlug,
          toothNumberingSystem: 'FDI',
          currency: 'USD',
          timezone: 'UTC',
        })
        .expect(201);

      const clinicAId = regARes.body.clinic.id as string;
      createdClinicIds.push(clinicAId);
      let ownerAccessToken = regARes.body.accessToken as string;
      const ownerRefreshToken = regARes.body.refreshToken as string;

      expect(regARes.body.user.role).toBe('owner');
      expect(regARes.body.clinic.toothNumberingSystem).toBe('FDI');

      // 2. Register Clinic B to verify tenant isolation
      const regBRes = await request(app.getHttpServer())
        .post('/v1/auth/register')
        .send({
          ownerName: 'Dr. Owner B',
          email: `owner-b-${suffix}@testclinic.local`,
          password: 'Password123!',
          clinicName: 'Test Clinic B',
          clinicSlug: clinicBSlug,
        })
        .expect(201);

      const clinicBId = regBRes.body.clinic.id as string;
      createdClinicIds.push(clinicBId);
      const ownerBAccessToken = regBRes.body.accessToken as string;

      // 3. Update Clinic A settings (tooth numbering -> PALMER, chairs, workingHours)
      const patchClinicRes = await request(app.getHttpServer())
        .patch('/v1/clinic')
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .send({
          toothNumberingSystem: 'PALMER',
          currency: 'BDT',
          settings: {
            chairs: [{ id: 'chair-1', name: 'Suite 1' }],
          },
        })
        .expect(200);

      expect(patchClinicRes.body.toothNumberingSystem).toBe('PALMER');
      expect(patchClinicRes.body.currency).toBe('BDT');
      expect(patchClinicRes.body.settings.chairs).toEqual([{ id: 'chair-1', name: 'Suite 1' }]);

      // 4. Create a dentist and an accountant in Clinic A
      const dentistRes = await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .send({
          name: 'Dr. Dentist A',
          email: `dentist-${suffix}@testclinic.local`,
          password: 'Password123!',
          role: 'dentist',
        })
        .expect(201);
      const dentistId = dentistRes.body.id as string;

      await request(app.getHttpServer())
        .post('/v1/users')
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .send({
          name: 'Accountant A',
          email: `accountant-${suffix}@testclinic.local`,
          password: 'Password123!',
          role: 'accountant',
        })
        .expect(201);

      // 5. Verify last-owner safeguard
      const demoteOwnerRes = await request(app.getHttpServer())
        .patch(`/v1/users/${regARes.body.user.id}`)
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .send({ role: 'dentist' })
        .expect(409);
      expect(demoteOwnerRes.body.code).toBe('CONFLICT');

      // 6. Login as Dentist and verify RBAC restrictions
      const dentistLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: `dentist-${suffix}@testclinic.local`,
          password: 'Password123!',
        })
        .expect(200);
      const dentistToken = dentistLogin.body.accessToken as string;

      await request(app.getHttpServer())
        .patch('/v1/clinic')
        .set('Authorization', `Bearer ${dentistToken}`)
        .send({ name: 'Hijacked Name' })
        .expect(403);

      await request(app.getHttpServer())
        .get('/v1/audit-logs')
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(403);

      // Dentist CAN read clinic profile & practitioners
      const clinicFromDentist = await request(app.getHttpServer())
        .get('/v1/clinic')
        .set('Authorization', `Bearer ${dentistToken}`)
        .expect(200);
      expect(clinicFromDentist.body.id).toBe(clinicAId);

      // 7. Accountant CAN read audit logs
      const accountantLogin = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({
          email: `accountant-${suffix}@testclinic.local`,
          password: 'Password123!',
        })
        .expect(200);
      const auditRes = await request(app.getHttpServer())
        .get('/v1/audit-logs')
        .set('Authorization', `Bearer ${accountantLogin.body.accessToken}`)
        .expect(200);
      expect(auditRes.body.items.length).toBeGreaterThan(0);

      // 8. Tenant isolation: Clinic B cannot update/delete Clinic A user or see Clinic A in RLS
      await request(app.getHttpServer())
        .patch(`/v1/users/${dentistId}`)
        .set('Authorization', `Bearer ${ownerBAccessToken}`)
        .send({ name: 'Cross-Tenant Tamper' })
        .expect(404);

      const rlsCheck = await dbService.withClinic(clinicBId, async (tx) => {
        const clinicRows = await tx.select().from(clinics);
        const userRows = await tx.select().from(users);
        return { clinicRows, userRows };
      });
      expect(rlsCheck.clinicRows.every((c) => c.id === clinicBId)).toBe(true);
      expect(rlsCheck.userRows.every((u) => u.clinicId === clinicBId)).toBe(true);

      // 9. Refresh token rotation & replay protection
      const refreshRes = await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .send({ refreshToken: ownerRefreshToken })
        .expect(200);
      ownerAccessToken = refreshRes.body.accessToken as string;
      const rotatedRefreshToken = refreshRes.body.refreshToken as string;
      expect(rotatedRefreshToken).not.toBe(ownerRefreshToken);

      // Replaying old refresh token revokes the session
      await request(app.getHttpServer())
        .post('/v1/auth/refresh')
        .send({ refreshToken: ownerRefreshToken })
        .expect(401);

      await request(app.getHttpServer())
        .get('/v1/auth/me')
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .expect(401);

      // Re-login as Owner A
      const reLoginRes = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: ownerEmail, password: 'Password123!' })
        .expect(200);
      ownerAccessToken = reLoginRes.body.accessToken as string;

      // 10. 2FA setup, enable, challenge login, and disable
      const setup2faRes = await request(app.getHttpServer())
        .post('/v1/auth/2fa/setup')
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .expect(201);
      const secret = setup2faRes.body.secret as string;
      expect(setup2faRes.body.qrDataUrl).toContain('data:image/png;base64');

      const totpCode = generateTotpCode(secret);
      await request(app.getHttpServer())
        .post('/v1/auth/2fa/enable')
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .send({ code: totpCode })
        .expect(200);

      const challengeLoginRes = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: ownerEmail, password: 'Password123!' })
        .expect(200);
      expect(challengeLoginRes.body.requiresTwoFactor).toBe(true);

      const verify2faRes = await request(app.getHttpServer())
        .post('/v1/auth/2fa/verify')
        .send({
          challengeToken: challengeLoginRes.body.challengeToken,
          code: generateTotpCode(secret),
        })
        .expect(200);
      ownerAccessToken = verify2faRes.body.accessToken as string;

      await request(app.getHttpServer())
        .post('/v1/auth/2fa/disable')
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .send({ password: 'Password123!', code: generateTotpCode(secret) })
        .expect(200);

      // 11. Active sessions list & revoke
      const sessionsRes = await request(app.getHttpServer())
        .get('/v1/auth/sessions')
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .expect(200);
      expect(sessionsRes.body.length).toBeGreaterThanOrEqual(1);

      // 12. Lockout after 5 failed password attempts + password reset recovery
      for (let i = 0; i < 4; i++) {
        await request(app.getHttpServer())
          .post('/v1/auth/login')
          .send({ email: `dentist-${suffix}@testclinic.local`, password: 'WrongPassword!' })
          .expect(401);
      }
      const lockedRes = await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: `dentist-${suffix}@testclinic.local`, password: 'WrongPassword!' })
        .expect(429);
      expect(lockedRes.body.code).toBe('ACCOUNT_LOCKED');

      // Password reset clears lockout and updates password
      await request(app.getHttpServer())
        .post('/v1/auth/forgot-password')
        .send({ email: `dentist-${suffix}@testclinic.local` })
        .expect(200);

      // Inject known reset token hash into DB to test reset endpoint deterministically
      const rawResetToken = `reset-token-${suffix}-secret-value`;
      await dbService.withClinic(clinicAId, async (tx) => {
        await tx.insert(passwordResetTokens).values({
          clinicId: clinicAId,
          userId: dentistId,
          tokenHash: sha256Hex(rawResetToken),
          expiresAt: new Date(Date.now() + 3600_000),
        });
      });

      await request(app.getHttpServer())
        .post('/v1/auth/reset-password')
        .send({ token: rawResetToken, newPassword: 'NewPassword456!' })
        .expect(200);

      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: `dentist-${suffix}@testclinic.local`, password: 'NewPassword456!' })
        .expect(200);

      // 13. Soft delete dentist
      await request(app.getHttpServer())
        .delete(`/v1/users/${dentistId}`)
        .set('Authorization', `Bearer ${ownerAccessToken}`)
        .expect(204);

      await request(app.getHttpServer())
        .post('/v1/auth/login')
        .send({ email: `dentist-${suffix}@testclinic.local`, password: 'NewPassword456!' })
        .expect(401);

      // Verify dentist row still exists (soft delete, never hard-deleted)
      const softDeleted = await dbService.withClinic(clinicAId, async (tx) => {
        const [row] = await tx.select().from(users).where(eq(users.id, dentistId)).limit(1);
        return row;
      });
      expect(softDeleted?.deletedAt).toBeTruthy();
    });
  },
);
