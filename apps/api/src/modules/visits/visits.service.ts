import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ALL_FDI_TEETH,
  ERROR_CODES,
  assertMinorUnits,
  type CreateVisitAddendumInput,
  type CreateVisitInput,
  type FdiToothCode,
  type ToothSurface,
  type UpdateVisitInput,
  type VisitProcedureItemInput,
  type VisitProcedureRecord,
  type VisitRecord,
} from '@dental-crm/shared';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  appointments,
  chartEntries,
  patients,
  users,
  visitAddendums,
  visitProcedures,
  visits,
  type VisitRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { TreatmentPlansService } from '../treatment-plans/treatment-plans.service';

const VALID_TOOTH_SET = new Set<string>(ALL_FDI_TEETH);

function computeVisitProcedureAmounts(item: VisitProcedureItemInput): {
  qty: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
} {
  const qty = assertMinorUnits(item.qty, 'qty');
  const unitPrice = assertMinorUnits(item.unitPrice, 'unitPrice');
  const gross = assertMinorUnits(qty * unitPrice, 'gross');
  const discount = Math.min(gross, assertMinorUnits(item.discount ?? 0, 'discount'));
  const lineTotal = assertMinorUnits(gross - discount, 'lineTotal');
  return { qty, unitPrice, discount, lineTotal };
}

@Injectable()
export class VisitsService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
    private readonly treatmentPlansService: TreatmentPlansService,
  ) {}

  async listPatientVisits(clinicId: string, patientId: string): Promise<VisitRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);
      const rows = await tx
        .select()
        .from(visits)
        .where(and(eq(visits.clinicId, clinicId), eq(visits.patientId, patientId)))
        .orderBy(desc(visits.visitDate), desc(visits.createdAt));

      return this.hydrateVisitsInTx(tx, clinicId, rows);
    });
  }

  async getVisit(
    clinicId: string,
    actorUserId: string,
    id: string,
    meta: RequestMetadata,
  ): Promise<VisitRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const record = await this.loadSingleVisitInTx(tx, clinicId, id);
      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'visit',
        entityId: id,
        action: 'read_sensitive',
        meta,
      });
      return record;
    });
  }

  async createVisit(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    input: CreateVisitInput,
    meta: RequestMetadata,
  ): Promise<VisitRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);

      const dentistId = input.dentistId ?? actorUserId;
      await this.ensureUserExists(tx, clinicId, dentistId, 'Dentist not found.');
      if (input.assistantId) {
        await this.ensureUserExists(tx, clinicId, input.assistantId, 'Assistant not found.');
      }

      if (input.appointmentId) {
        const [appt] = await tx
          .select({
            id: appointments.id,
            patientId: appointments.patientId,
            status: appointments.status,
          })
          .from(appointments)
          .where(and(eq(appointments.id, input.appointmentId), eq(appointments.clinicId, clinicId)))
          .limit(1);

        if (!appt || appt.patientId !== patientId) {
          throw new AppException(
            ERROR_CODES.NOT_FOUND,
            'Linked appointment not found for this patient.',
            HttpStatus.NOT_FOUND,
          );
        }

        const [existingForAppt] = await tx
          .select({ id: visits.id })
          .from(visits)
          .where(and(eq(visits.clinicId, clinicId), eq(visits.appointmentId, input.appointmentId)))
          .limit(1);

        if (existingForAppt) {
          throw new AppException(
            ERROR_CODES.CONFLICT,
            'A clinical visit already exists for this appointment.',
            HttpStatus.CONFLICT,
          );
        }
      }

      const visitDate = input.visitDate ? new Date(input.visitDate) : new Date();
      const [created] = await tx
        .insert(visits)
        .values({
          clinicId,
          patientId,
          appointmentId: input.appointmentId ?? null,
          dentistId,
          assistantId: input.assistantId ?? null,
          visitDate,
          chiefComplaint: input.chiefComplaint ?? null,
          examFindings: input.examFindings ?? null,
          diagnosis: input.diagnosis ?? null,
          treatmentSummary: input.treatmentSummary ?? null,
          clinicalNotes: input.clinicalNotes ?? null,
          vitals: input.vitals ?? null,
          anesthesia: input.anesthesia ?? null,
          postOpInstructions: input.postOpInstructions ?? null,
          followUpDate: input.followUpDate ?? null,
          followUpNotes: input.followUpNotes ?? null,
          createdBy: actorUserId,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create clinical visit.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.syncProceduresInTx(tx, {
        clinicId,
        actorUserId,
        patientId,
        visitId: created.id,
        dentistId,
        visitDate,
        procedures: input.procedures ?? [],
        meta,
      });

      if (input.appointmentId) {
        const now = new Date();
        await tx
          .update(appointments)
          .set({
            status: 'in_treatment',
            arrivedAt: now,
            seatedAt: now,
            updatedAt: now,
          })
          .where(
            and(
              eq(appointments.id, input.appointmentId),
              eq(appointments.clinicId, clinicId),
              inArray(appointments.status, ['booked', 'confirmed', 'arrived']),
            ),
          );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'visit',
        entityId: created.id,
        action: 'create',
        after: {
          patientId,
          appointmentId: input.appointmentId ?? null,
          procedureCount: input.procedures?.length ?? 0,
        },
        meta,
      });

      return this.loadSingleVisitInTx(tx, clinicId, created.id);
    });
  }

  async updateVisit(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: UpdateVisitInput,
    meta: RequestMetadata,
  ): Promise<VisitRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSingleVisitInTx(tx, clinicId, id);
      if (existing.finalizedAt) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'This visit note is finalized and locked. Add an addendum instead.',
          HttpStatus.CONFLICT,
        );
      }

      const dentistId = input.dentistId !== undefined ? input.dentistId : existing.dentistId;
      if (dentistId) {
        await this.ensureUserExists(tx, clinicId, dentistId, 'Dentist not found.');
      }
      const assistantId =
        input.assistantId !== undefined ? input.assistantId : existing.assistantId;
      if (assistantId) {
        await this.ensureUserExists(tx, clinicId, assistantId, 'Assistant not found.');
      }

      const now = new Date();
      const visitDate = input.visitDate ? new Date(input.visitDate) : new Date(existing.visitDate);

      await tx
        .update(visits)
        .set({
          dentistId,
          assistantId,
          visitDate,
          chiefComplaint:
            input.chiefComplaint !== undefined ? input.chiefComplaint : existing.chiefComplaint,
          examFindings:
            input.examFindings !== undefined ? input.examFindings : existing.examFindings,
          diagnosis: input.diagnosis !== undefined ? input.diagnosis : existing.diagnosis,
          treatmentSummary:
            input.treatmentSummary !== undefined
              ? input.treatmentSummary
              : existing.treatmentSummary,
          clinicalNotes:
            input.clinicalNotes !== undefined ? input.clinicalNotes : existing.clinicalNotes,
          vitals: input.vitals !== undefined ? input.vitals : existing.vitals,
          anesthesia: input.anesthesia !== undefined ? input.anesthesia : existing.anesthesia,
          postOpInstructions:
            input.postOpInstructions !== undefined
              ? input.postOpInstructions
              : existing.postOpInstructions,
          followUpDate:
            input.followUpDate !== undefined ? input.followUpDate : existing.followUpDate,
          followUpNotes:
            input.followUpNotes !== undefined ? input.followUpNotes : existing.followUpNotes,
          updatedAt: now,
        })
        .where(and(eq(visits.id, id), eq(visits.clinicId, clinicId)));

      if (input.procedures !== undefined) {
        await tx
          .delete(visitProcedures)
          .where(and(eq(visitProcedures.clinicId, clinicId), eq(visitProcedures.visitId, id)));

        await this.syncProceduresInTx(tx, {
          clinicId,
          actorUserId,
          patientId: existing.patientId,
          visitId: id,
          dentistId: dentistId ?? actorUserId,
          visitDate,
          procedures: input.procedures,
          meta,
        });
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'visit',
        entityId: id,
        action: 'update',
        after: { diagnosis: input.diagnosis ?? existing.diagnosis },
        meta,
      });

      return this.loadSingleVisitInTx(tx, clinicId, id);
    });
  }

  async finalizeVisit(
    clinicId: string,
    actorUserId: string,
    id: string,
    meta: RequestMetadata,
  ): Promise<VisitRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSingleVisitInTx(tx, clinicId, id);
      if (existing.finalizedAt) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'This visit is already finalized and locked.',
          HttpStatus.CONFLICT,
        );
      }

      const now = new Date();
      await tx
        .update(visits)
        .set({
          finalizedAt: now,
          finalizedBy: actorUserId,
          updatedAt: now,
        })
        .where(and(eq(visits.id, id), eq(visits.clinicId, clinicId)));

      if (existing.appointmentId) {
        await tx
          .update(appointments)
          .set({
            status: 'completed',
            completedAt: now,
            updatedAt: now,
          })
          .where(
            and(
              eq(appointments.id, existing.appointmentId),
              eq(appointments.clinicId, clinicId),
              inArray(appointments.status, ['booked', 'confirmed', 'arrived', 'in_treatment']),
            ),
          );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'visit',
        entityId: id,
        action: 'update',
        before: { finalizedAt: null },
        after: { finalizedAt: now.toISOString(), finalizedBy: actorUserId },
        meta,
      });

      return this.loadSingleVisitInTx(tx, clinicId, id);
    });
  }

  async addAddendum(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: CreateVisitAddendumInput,
    meta: RequestMetadata,
  ): Promise<VisitRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.loadSingleVisitInTx(tx, clinicId, id);

      const [created] = await tx
        .insert(visitAddendums)
        .values({
          clinicId,
          visitId: id,
          authorId: actorUserId,
          content: input.content,
        })
        .returning({ id: visitAddendums.id });

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'visit_addendum',
        entityId: created?.id ?? id,
        action: 'create',
        after: { visitId: id },
        meta,
      });

      return this.loadSingleVisitInTx(tx, clinicId, id);
    });
  }

  private async syncProceduresInTx(
    tx: AppDatabase,
    params: {
      clinicId: string;
      actorUserId: string;
      patientId: string;
      visitId: string;
      dentistId: string;
      visitDate: Date;
      procedures: VisitProcedureItemInput[];
      meta: RequestMetadata;
    },
  ): Promise<void> {
    if (params.procedures.length === 0) return;

    for (const item of params.procedures) {
      const amounts = computeVisitProcedureAmounts(item);
      let chartEntryId: string | null = null;

      if (item.recordInChart !== false && item.toothCode && VALID_TOOTH_SET.has(item.toothCode)) {
        const [chartRow] = await tx
          .insert(chartEntries)
          .values({
            clinicId: params.clinicId,
            patientId: params.patientId,
            toothCode: item.toothCode as FdiToothCode,
            surface: (item.surface ?? 'ALL') as ToothSurface,
            entryType: 'treatment',
            code: item.procedureCode ?? 'treatment',
            label: item.procedureName,
            status: 'completed',
            visitId: params.visitId,
            dentistId: params.dentistId,
            recordedAt: params.visitDate,
          })
          .returning({ id: chartEntries.id });
        chartEntryId = chartRow?.id ?? null;
      }

      if (item.treatmentPlanItemId) {
        await this.treatmentPlansService.syncItemByIdInTx(
          tx,
          params.clinicId,
          item.treatmentPlanItemId,
          'completed',
          params.actorUserId,
          params.meta,
        );
      }

      await tx.insert(visitProcedures).values({
        clinicId: params.clinicId,
        visitId: params.visitId,
        procedureId: item.procedureId ?? null,
        procedureCode: item.procedureCode ?? null,
        procedureName: item.procedureName,
        toothCode: item.toothCode ?? null,
        surface: item.surface ?? null,
        qty: amounts.qty,
        unitPrice: amounts.unitPrice,
        discount: amounts.discount,
        lineTotal: amounts.lineTotal,
        treatmentPlanItemId: item.treatmentPlanItemId ?? null,
        chartEntryId,
      });
    }
  }

  private async loadSingleVisitInTx(
    tx: AppDatabase,
    clinicId: string,
    id: string,
  ): Promise<VisitRecord> {
    const [row] = await tx
      .select()
      .from(visits)
      .where(and(eq(visits.id, id), eq(visits.clinicId, clinicId)))
      .limit(1);

    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Visit not found.', HttpStatus.NOT_FOUND);
    }

    const hydrated = await this.hydrateVisitsInTx(tx, clinicId, [row]);
    const visitRecord = hydrated[0];
    if (!visitRecord) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Visit not found.', HttpStatus.NOT_FOUND);
    }
    return visitRecord;
  }

  private async hydrateVisitsInTx(
    tx: AppDatabase,
    clinicId: string,
    rows: VisitRow[],
  ): Promise<VisitRecord[]> {
    if (rows.length === 0) return [];
    const visitIds = rows.map((r) => r.id);

    const [procRows, addendumRows] = await Promise.all([
      tx
        .select()
        .from(visitProcedures)
        .where(
          and(eq(visitProcedures.clinicId, clinicId), inArray(visitProcedures.visitId, visitIds)),
        )
        .orderBy(asc(visitProcedures.createdAt)),
      tx
        .select()
        .from(visitAddendums)
        .where(
          and(eq(visitAddendums.clinicId, clinicId), inArray(visitAddendums.visitId, visitIds)),
        )
        .orderBy(asc(visitAddendums.createdAt)),
    ]);

    const userIds = new Set<string>();
    for (const r of rows) {
      if (r.dentistId) userIds.add(r.dentistId);
      if (r.assistantId) userIds.add(r.assistantId);
      if (r.finalizedBy) userIds.add(r.finalizedBy);
    }
    for (const a of addendumRows) {
      if (a.authorId) userIds.add(a.authorId);
    }

    const userMap = new Map<string, string>();
    if (userIds.size > 0) {
      const userRows = await tx
        .select({ id: users.id, name: users.name })
        .from(users)
        .where(and(eq(users.clinicId, clinicId), inArray(users.id, [...userIds])));
      for (const u of userRows) {
        userMap.set(u.id, u.name);
      }
    }

    const procByVisit = new Map<string, VisitProcedureRecord[]>();
    for (const p of procRows) {
      const list = procByVisit.get(p.visitId) ?? [];
      list.push({
        id: p.id,
        procedureId: p.procedureId,
        procedureCode: p.procedureCode,
        procedureName: p.procedureName,
        toothCode: p.toothCode,
        surface: p.surface,
        qty: p.qty,
        unitPrice: p.unitPrice,
        discount: p.discount,
        lineTotal: p.lineTotal,
        treatmentPlanItemId: p.treatmentPlanItemId,
        chartEntryId: p.chartEntryId,
      });
      procByVisit.set(p.visitId, list);
    }

    const addByVisit = new Map<string, VisitRecord['addendums']>();
    for (const a of addendumRows) {
      const list = addByVisit.get(a.visitId) ?? [];
      list.push({
        id: a.id,
        visitId: a.visitId,
        authorId: a.authorId,
        authorName: a.authorId ? (userMap.get(a.authorId) ?? null) : null,
        content: a.content,
        createdAt: a.createdAt.toISOString(),
      });
      addByVisit.set(a.visitId, list);
    }

    return rows.map((row) => ({
      id: row.id,
      clinicId: row.clinicId,
      patientId: row.patientId,
      appointmentId: row.appointmentId,
      dentistId: row.dentistId,
      dentistName: row.dentistId ? (userMap.get(row.dentistId) ?? null) : null,
      assistantId: row.assistantId,
      assistantName: row.assistantId ? (userMap.get(row.assistantId) ?? null) : null,
      visitDate: row.visitDate.toISOString(),
      chiefComplaint: row.chiefComplaint,
      examFindings: row.examFindings,
      diagnosis: row.diagnosis,
      treatmentSummary: row.treatmentSummary,
      clinicalNotes: row.clinicalNotes,
      vitals: row.vitals,
      anesthesia: row.anesthesia,
      postOpInstructions: row.postOpInstructions,
      followUpDate: row.followUpDate,
      followUpNotes: row.followUpNotes,
      finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
      finalizedBy: row.finalizedBy,
      finalizedByName: row.finalizedBy ? (userMap.get(row.finalizedBy) ?? null) : null,
      procedures: procByVisit.get(row.id) ?? [],
      addendums: addByVisit.get(row.id) ?? [],
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  private async ensurePatientExists(
    tx: AppDatabase,
    clinicId: string,
    patientId: string,
  ): Promise<void> {
    const [row] = await tx
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
      .limit(1);
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
    }
  }

  private async ensureUserExists(
    tx: AppDatabase,
    clinicId: string,
    userId: string,
    message: string,
  ): Promise<void> {
    const [row] = await tx
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.id, userId), eq(users.clinicId, clinicId)))
      .limit(1);
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, message, HttpStatus.NOT_FOUND);
    }
  }
}
