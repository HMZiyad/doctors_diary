import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type CreateUserInput,
  type PractitionerSummary,
  type TeamMember,
  type UpdateUserInput,
} from '@dental-crm/shared';
import { and, asc, eq, isNull, ne } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { hashPassword } from '../../common/security/password';
import { DbService, type AppDatabase } from '../../db/db.service';
import { userSessions, users } from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { mapTeamMember } from '../clinics/clinic-mapper';

@Injectable()
export class UsersService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
  ) {}

  async listUsers(clinicId: string): Promise<TeamMember[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const rows = await tx
        .select()
        .from(users)
        .where(and(eq(users.clinicId, clinicId), isNull(users.deletedAt)))
        .orderBy(asc(users.createdAt));

      return rows.map(mapTeamMember);
    });
  }

  async listPractitioners(clinicId: string): Promise<PractitionerSummary[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const rows = await tx
        .select({
          id: users.id,
          name: users.name,
          role: users.role,
        })
        .from(users)
        .where(and(eq(users.clinicId, clinicId), eq(users.isActive, true), isNull(users.deletedAt)))
        .orderBy(asc(users.name));

      return rows;
    });
  }

  async createUser(
    clinicId: string,
    actorUserId: string,
    input: CreateUserInput,
    meta: RequestMetadata,
  ): Promise<TeamMember> {
    const passwordHash = await hashPassword(input.password);

    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select({ id: users.id, deletedAt: users.deletedAt })
        .from(users)
        .where(and(eq(users.clinicId, clinicId), eq(users.email, input.email)))
        .limit(1);

      if (existing) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'A team member with this email already exists in your clinic.',
          HttpStatus.CONFLICT,
        );
      }

      const [created] = await tx
        .insert(users)
        .values({
          clinicId,
          name: input.name,
          email: input.email,
          passwordHash,
          role: input.role,
          isActive: true,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to create team member.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const mapped = mapTeamMember(created);
      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'user',
        entityId: created.id,
        action: 'create',
        after: mapped as unknown as Record<string, unknown>,
        meta,
      });

      return mapped;
    });
  }

  async updateUser(
    clinicId: string,
    actorUserId: string,
    targetUserId: string,
    input: UpdateUserInput,
    meta: RequestMetadata,
  ): Promise<TeamMember> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [target] = await tx
        .select()
        .from(users)
        .where(
          and(eq(users.id, targetUserId), eq(users.clinicId, clinicId), isNull(users.deletedAt)),
        )
        .limit(1);

      if (!target) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Team member not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      const willLoseOwnerStatus =
        target.role === 'owner' &&
        target.isActive &&
        ((input.role !== undefined && input.role !== 'owner') || input.isActive === false);

      if (willLoseOwnerStatus) {
        await this.ensureAnotherActiveOwnerExists(tx, clinicId, targetUserId);
      }

      const [updated] = await tx
        .update(users)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.role !== undefined ? { role: input.role } : {}),
          ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(users.id, targetUserId), eq(users.clinicId, clinicId)))
        .returning();

      if (!updated) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Team member not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      if (input.isActive === false) {
        await tx
          .update(userSessions)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(userSessions.clinicId, clinicId),
              eq(userSessions.userId, targetUserId),
              isNull(userSessions.revokedAt),
            ),
          );
      }

      const before = mapTeamMember(target);
      const after = mapTeamMember(updated);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'user',
        entityId: targetUserId,
        action: 'update',
        before: before as unknown as Record<string, unknown>,
        after: after as unknown as Record<string, unknown>,
        meta,
      });

      return after;
    });
  }

  async deleteUser(
    clinicId: string,
    actorUserId: string,
    targetUserId: string,
    meta: RequestMetadata,
  ): Promise<void> {
    if (targetUserId === actorUserId) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'You cannot remove your own account while signed in.',
        HttpStatus.BAD_REQUEST,
      );
    }

    await this.dbService.withClinic(clinicId, async (tx) => {
      const [target] = await tx
        .select()
        .from(users)
        .where(
          and(eq(users.id, targetUserId), eq(users.clinicId, clinicId), isNull(users.deletedAt)),
        )
        .limit(1);

      if (!target) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Team member not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      if (target.role === 'owner' && target.isActive) {
        await this.ensureAnotherActiveOwnerExists(tx, clinicId, targetUserId);
      }

      const now = new Date();
      await tx
        .update(users)
        .set({
          deletedAt: now,
          isActive: false,
          updatedAt: now,
        })
        .where(and(eq(users.id, targetUserId), eq(users.clinicId, clinicId)));

      await tx
        .update(userSessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(userSessions.clinicId, clinicId),
            eq(userSessions.userId, targetUserId),
            isNull(userSessions.revokedAt),
          ),
        );

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'user',
        entityId: targetUserId,
        action: 'delete',
        before: mapTeamMember(target) as unknown as Record<string, unknown>,
        meta,
      });
    });
  }

  private async ensureAnotherActiveOwnerExists(
    tx: AppDatabase,
    clinicId: string,
    excludingUserId: string,
  ): Promise<void> {
    const otherOwners = await tx
      .select({ id: users.id })
      .from(users)
      .where(
        and(
          eq(users.clinicId, clinicId),
          eq(users.role, 'owner'),
          eq(users.isActive, true),
          isNull(users.deletedAt),
          ne(users.id, excludingUserId),
        ),
      )
      .limit(1);

    if (otherOwners.length === 0) {
      throw new AppException(
        ERROR_CODES.CONFLICT,
        'Your clinic must keep at least one active owner.',
        HttpStatus.CONFLICT,
      );
    }
  }
}
