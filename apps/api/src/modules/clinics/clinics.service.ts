import { HttpStatus, Injectable } from '@nestjs/common';
import { ERROR_CODES, type ClinicProfile, type UpdateClinicInput } from '@dental-crm/shared';
import { eq } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService } from '../../db/db.service';
import { clinics } from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { mapClinicRow } from './clinic-mapper';

@Injectable()
export class ClinicsService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
  ) {}

  async getClinic(clinicId: string): Promise<ClinicProfile> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [row] = await tx.select().from(clinics).where(eq(clinics.id, clinicId)).limit(1);
      if (!row) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Clinic not found.', HttpStatus.NOT_FOUND);
      }
      return mapClinicRow(row);
    });
  }

  async updateClinic(
    clinicId: string,
    actorUserId: string,
    input: UpdateClinicInput,
    meta: RequestMetadata,
  ): Promise<ClinicProfile> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx.select().from(clinics).where(eq(clinics.id, clinicId)).limit(1);
      if (!existing) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Clinic not found.', HttpStatus.NOT_FOUND);
      }

      const mergedSettings = input.settings
        ? {
            ...(existing.settings ?? {}),
            ...input.settings,
          }
        : existing.settings;

      const [updated] = await tx
        .update(clinics)
        .set({
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.phone !== undefined ? { phone: input.phone } : {}),
          ...(input.email !== undefined ? { email: input.email } : {}),
          ...(input.address !== undefined ? { address: input.address } : {}),
          ...(input.licenseNumber !== undefined ? { licenseNumber: input.licenseNumber } : {}),
          ...(input.toothNumberingSystem !== undefined
            ? { toothNumberingSystem: input.toothNumberingSystem }
            : {}),
          ...(input.currency !== undefined ? { currency: input.currency } : {}),
          ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
          settings: mergedSettings,
          updatedAt: new Date(),
        })
        .where(eq(clinics.id, clinicId))
        .returning();

      if (!updated) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Clinic not found.', HttpStatus.NOT_FOUND);
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'clinic',
        entityId: clinicId,
        action: 'update',
        before: mapClinicRow(existing) as unknown as Record<string, unknown>,
        after: mapClinicRow(updated) as unknown as Record<string, unknown>,
        meta,
      });

      return mapClinicRow(updated);
    });
  }
}
