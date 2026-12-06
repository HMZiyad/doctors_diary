import { HttpStatus, Injectable } from '@nestjs/common';
import {
  DENTAL_MEDICATION_CATALOG,
  ERROR_CODES,
  PRESCRIPTION_TEMPLATES,
  detectPrescriptionAllergyWarnings,
  type CreatePrescriptionInput,
  type PrescriptionRecord,
} from '@dental-crm/shared';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  medicalHistory,
  patients,
  prescriptions,
  users,
  visits,
  type PrescriptionRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';

function mapPrescription(row: PrescriptionRow, dentistName: string | null): PrescriptionRecord {
  return {
    id: row.id,
    clinicId: row.clinicId,
    patientId: row.patientId,
    visitId: row.visitId,
    dentistId: row.dentistId,
    dentistName,
    rxNumber: row.rxNumber,
    diagnosis: row.diagnosis,
    items: row.items,
    allergyWarnings: row.allergyWarnings,
    notes: row.notes,
    prescribedAt: row.prescribedAt.toISOString(),
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class PrescriptionsService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
  ) {}

  getCatalogAndTemplates() {
    return {
      medications: DENTAL_MEDICATION_CATALOG,
      templates: PRESCRIPTION_TEMPLATES,
    };
  }

  private async nextRxNumberInTx(tx: AppDatabase, clinicId: string): Promise<string> {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`${clinicId}:rx`}))`);
    const result = await tx
      .select({ rxNumber: prescriptions.rxNumber })
      .from(prescriptions)
      .where(eq(prescriptions.clinicId, clinicId));

    let maxNum = 1000;
    for (const row of result) {
      const m = /^RX-(\d+)$/.exec(row.rxNumber);
      if (m) {
        const num = Number(m[1]);
        if (num > maxNum) maxNum = num;
      }
    }
    return `RX-${maxNum + 1}`;
  }

  async listPatientPrescriptions(
    clinicId: string,
    patientId: string,
  ): Promise<PrescriptionRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [patient] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(
          and(
            eq(patients.clinicId, clinicId),
            eq(patients.id, patientId),
            isNull(patients.deletedAt),
          ),
        )
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const rows = await tx
        .select({ rx: prescriptions, dentistName: users.name })
        .from(prescriptions)
        .leftJoin(users, and(eq(users.id, prescriptions.dentistId), eq(users.clinicId, clinicId)))
        .where(
          and(
            eq(prescriptions.clinicId, clinicId),
            eq(prescriptions.patientId, patientId),
            isNull(prescriptions.deletedAt),
          ),
        )
        .orderBy(desc(prescriptions.prescribedAt));

      return rows.map((r) => mapPrescription(r.rx, r.dentistName ?? null));
    });
  }

  async createPrescription(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    input: CreatePrescriptionInput,
    meta: RequestMetadata,
  ): Promise<PrescriptionRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [patient] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(
          and(
            eq(patients.clinicId, clinicId),
            eq(patients.id, patientId),
            isNull(patients.deletedAt),
          ),
        )
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      if (input.visitId) {
        const [visitRow] = await tx
          .select({ id: visits.id })
          .from(visits)
          .where(
            and(
              eq(visits.clinicId, clinicId),
              eq(visits.id, input.visitId),
              eq(visits.patientId, patientId),
            ),
          )
          .limit(1);
        if (!visitRow) {
          throw new AppException(ERROR_CODES.NOT_FOUND, 'Visit not found.', HttpStatus.NOT_FOUND);
        }
      }

      const [medHist] = await tx
        .select({ allergies: medicalHistory.allergies })
        .from(medicalHistory)
        .where(and(eq(medicalHistory.clinicId, clinicId), eq(medicalHistory.patientId, patientId)))
        .limit(1);

      const allergyWarnings = detectPrescriptionAllergyWarnings(
        medHist?.allergies ?? [],
        input.items,
      );

      const rxNumber = await this.nextRxNumberInTx(tx, clinicId);

      const [created] = await tx
        .insert(prescriptions)
        .values({
          clinicId,
          patientId,
          visitId: input.visitId ?? null,
          dentistId: actorUserId,
          rxNumber,
          diagnosis: input.diagnosis ?? null,
          items: input.items,
          allergyWarnings,
          notes: input.notes ?? null,
          createdBy: actorUserId,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to create prescription.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'prescription',
        entityId: created.id,
        action: 'create',
        after: {
          patientId,
          rxNumber,
          itemCount: input.items.length,
          allergyWarningsCount: allergyWarnings.length,
        },
        meta,
      });

      const [actor] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, actorUserId))
        .limit(1);

      return mapPrescription(created, actor?.name ?? null);
    });
  }

  async deletePrescription(
    clinicId: string,
    actorUserId: string,
    id: string,
    meta: RequestMetadata,
  ): Promise<void> {
    await this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select({ id: prescriptions.id, rxNumber: prescriptions.rxNumber })
        .from(prescriptions)
        .where(
          and(
            eq(prescriptions.clinicId, clinicId),
            eq(prescriptions.id, id),
            isNull(prescriptions.deletedAt),
          ),
        )
        .limit(1);

      if (!existing) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Prescription not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      await tx
        .update(prescriptions)
        .set({ deletedAt: new Date(), updatedAt: new Date() })
        .where(and(eq(prescriptions.clinicId, clinicId), eq(prescriptions.id, id)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'prescription',
        entityId: id,
        action: 'delete',
        before: { rxNumber: existing.rxNumber },
        meta,
      });
    });
  }
}
