import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type AppointmentConflictDetail,
  type AppointmentQueryInput,
  type AppointmentRecord,
  type CreateAppointmentInput,
  type DayQueueResponse,
  type TransitionAppointmentStatusInput,
  type UpdateAppointmentInput,
} from '@dental-crm/shared';
import { randomUUID } from 'node:crypto';
import { and, asc, eq, gte, inArray, lte, ne, or, type SQL } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  appointments,
  medicalHistory,
  patients,
  proceduresCatalog,
  treatmentPlanItems,
  users,
  visits,
  type AppointmentRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';

interface EnrichedAppointmentRow {
  appointment: AppointmentRow;
  patientName: string | null;
  patientChartNumber: string | null;
  patientPhone: string | null;
  patientAllergies: string[] | null;
  patientPhysicianConsultRequired: boolean | null;
  dentistName: string | null;
  procedureName: string | null;
  visitId: string | null;
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000);
}

function mapAppointment(row: EnrichedAppointmentRow): AppointmentRecord {
  const a = row.appointment;
  return {
    id: a.id,
    clinicId: a.clinicId,
    patientId: a.patientId,
    patientName: row.patientName,
    patientChartNumber: row.patientChartNumber,
    patientPhone: row.patientPhone,
    patientAllergies: row.patientAllergies ?? [],
    patientPhysicianConsultRequired: Boolean(row.patientPhysicianConsultRequired),
    dentistId: a.dentistId,
    dentistName: row.dentistName,
    chairId: a.chairId,
    appointmentType: a.appointmentType,
    title: a.title,
    procedureId: a.procedureId,
    procedureName: row.procedureName,
    treatmentPlanItemId: a.treatmentPlanItemId,
    startsAt: a.startsAt.toISOString(),
    endsAt: a.endsAt.toISOString(),
    durationMin: a.durationMin,
    bufferAfterMin: a.bufferAfterMin,
    status: a.status,
    arrivedAt: a.arrivedAt ? a.arrivedAt.toISOString() : null,
    seatedAt: a.seatedAt ? a.seatedAt.toISOString() : null,
    completedAt: a.completedAt ? a.completedAt.toISOString() : null,
    cancelledAt: a.cancelledAt ? a.cancelledAt.toISOString() : null,
    cancelReason: a.cancelReason,
    notes: a.notes,
    recurrenceGroupId: a.recurrenceGroupId,
    visitId: row.visitId,
    createdAt: a.createdAt.toISOString(),
    updatedAt: a.updatedAt.toISOString(),
  };
}

@Injectable()
export class AppointmentsService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
  ) {}

  async listAppointments(
    clinicId: string,
    query: AppointmentQueryInput,
  ): Promise<AppointmentRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const conditions: SQL[] = [eq(appointments.clinicId, clinicId)];

      if (query.from) {
        conditions.push(gte(appointments.endsAt, new Date(query.from)));
      }
      if (query.to) {
        conditions.push(lte(appointments.startsAt, new Date(query.to)));
      }
      if (query.dentistId) {
        conditions.push(eq(appointments.dentistId, query.dentistId));
      }
      if (query.chairId) {
        conditions.push(eq(appointments.chairId, query.chairId));
      }
      if (query.status) {
        conditions.push(eq(appointments.status, query.status));
      }
      if (query.patientId) {
        conditions.push(eq(appointments.patientId, query.patientId));
      }

      const rows = await this.queryEnriched(tx, conditions);
      return rows.map(mapAppointment);
    });
  }

  async getDayQueue(clinicId: string, dateStr?: string): Promise<DayQueueResponse> {
    const base = dateStr ? new Date(`${dateStr}T00:00:00.000Z`) : new Date();
    const yyyy = base.getUTCFullYear();
    const mm = String(base.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(base.getUTCDate()).padStart(2, '0');
    const normalizedDate =
      dateStr && /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? dateStr : `${yyyy}-${mm}-${dd}`;

    const dayStart = new Date(`${normalizedDate}T00:00:00.000Z`);
    const dayEnd = new Date(`${normalizedDate}T23:59:59.999Z`);

    const items = await this.listAppointments(clinicId, {
      from: dayStart.toISOString(),
      to: dayEnd.toISOString(),
    });

    const patientAppts = items.filter((a) => a.appointmentType !== 'blocked');
    return {
      date: normalizedDate,
      counts: {
        total: patientAppts.length,
        waiting: patientAppts.filter((a) => a.status === 'arrived').length,
        inTreatment: patientAppts.filter((a) => a.status === 'in_treatment').length,
        upcoming: patientAppts.filter((a) => a.status === 'booked' || a.status === 'confirmed')
          .length,
        completed: patientAppts.filter((a) => a.status === 'completed').length,
        noShowOrCancelled: patientAppts.filter(
          (a) => a.status === 'no_show' || a.status === 'cancelled',
        ).length,
      },
      appointments: items,
    };
  }

  async getAppointment(clinicId: string, id: string): Promise<AppointmentRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      return this.loadSingleInTx(tx, clinicId, id);
    });
  }

  async createAppointment(
    clinicId: string,
    actorUserId: string | null,
    input: CreateAppointmentInput,
    meta: RequestMetadata,
  ): Promise<{ appointment: AppointmentRecord; items: AppointmentRecord[] }> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      if (input.patientId) {
        await this.ensurePatientExists(tx, clinicId, input.patientId);
      }
      if (input.dentistId) {
        await this.ensureUserExists(tx, clinicId, input.dentistId, 'Dentist not found.');
      }
      let resolvedProcedureTitle = input.title ?? null;
      if (input.procedureId) {
        const [proc] = await tx
          .select({ id: proceduresCatalog.id, name: proceduresCatalog.name })
          .from(proceduresCatalog)
          .where(
            and(
              eq(proceduresCatalog.id, input.procedureId),
              eq(proceduresCatalog.clinicId, clinicId),
            ),
          )
          .limit(1);
        if (!proc) {
          throw new AppException(
            ERROR_CODES.NOT_FOUND,
            'Procedure not found in clinic catalog.',
            HttpStatus.NOT_FOUND,
          );
        }
        if (!resolvedProcedureTitle) {
          resolvedProcedureTitle = proc.name;
        }
      }

      if (input.treatmentPlanItemId) {
        const [planItem] = await tx
          .select({ id: treatmentPlanItems.id, procedureName: treatmentPlanItems.procedureName })
          .from(treatmentPlanItems)
          .where(
            and(
              eq(treatmentPlanItems.id, input.treatmentPlanItemId),
              eq(treatmentPlanItems.clinicId, clinicId),
            ),
          )
          .limit(1);
        if (!planItem) {
          throw new AppException(
            ERROR_CODES.NOT_FOUND,
            'Treatment plan item not found.',
            HttpStatus.NOT_FOUND,
          );
        }
        if (!resolvedProcedureTitle) {
          resolvedProcedureTitle = planItem.procedureName;
        }
      }

      const firstStart = new Date(input.startsAt);
      const count = input.recurrenceCount ?? 1;
      const recurrenceGroupId = count > 1 ? randomUUID() : null;

      const slots = Array.from({ length: count }, (_, idx) => {
        const startsAt = addDays(firstStart, idx * (input.recurrenceIntervalDays ?? 7));
        const endsAt = addMinutes(startsAt, input.durationMin);
        return { startsAt, endsAt };
      });

      if (!input.allowConflict) {
        const allConflicts: AppointmentConflictDetail[] = [];
        for (const slot of slots) {
          const slotConflicts = await this.findConflictsInTx(tx, {
            clinicId,
            startsAt: slot.startsAt,
            effectiveEnd: addMinutes(slot.endsAt, input.bufferAfterMin),
            chairId: input.chairId ?? null,
            dentistId: input.dentistId ?? null,
          });
          allConflicts.push(...slotConflicts);
        }
        if (allConflicts.length > 0) {
          throw new AppException(
            ERROR_CODES.CONFLICT,
            'This time overlaps with an existing booking on the selected chair or dentist.',
            HttpStatus.CONFLICT,
            allConflicts,
          );
        }
      }

      const insertedIds: string[] = [];
      for (const slot of slots) {
        const [created] = await tx
          .insert(appointments)
          .values({
            clinicId,
            patientId: input.appointmentType === 'blocked' ? null : (input.patientId ?? null),
            dentistId: input.dentistId ?? null,
            chairId: input.chairId ?? null,
            appointmentType: input.appointmentType,
            title: resolvedProcedureTitle,
            procedureId: input.procedureId ?? null,
            treatmentPlanItemId: input.treatmentPlanItemId ?? null,
            startsAt: slot.startsAt,
            endsAt: slot.endsAt,
            durationMin: input.durationMin,
            bufferAfterMin: input.bufferAfterMin,
            status: 'booked',
            notes: input.notes ?? null,
            recurrenceGroupId,
            createdBy: actorUserId,
          })
          .returning({ id: appointments.id });

        if (!created) {
          throw new AppException(
            ERROR_CODES.INTERNAL_ERROR,
            'Failed to create appointment.',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        insertedIds.push(created.id);
      }

      const firstInsertedId = insertedIds[0];
      if (!firstInsertedId) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Failed to create appointment.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'appointment',
        entityId: firstInsertedId,
        action: 'create',
        after: {
          count: insertedIds.length,
          appointmentType: input.appointmentType,
          chairId: input.chairId ?? null,
          dentistId: input.dentistId ?? null,
          startsAt: firstStart.toISOString(),
        },
        meta,
      });

      const records = await this.loadManyByIdsInTx(tx, clinicId, insertedIds);
      const primary = records[0];
      if (!primary) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Failed to load created appointment.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
      return {
        appointment: primary,
        items: records,
      };
    });
  }

  async updateAppointment(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: UpdateAppointmentInput,
    meta: RequestMetadata,
  ): Promise<AppointmentRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSingleInTx(tx, clinicId, id);

      if (input.dentistId) {
        await this.ensureUserExists(tx, clinicId, input.dentistId, 'Dentist not found.');
      }

      const nextStartsAt = input.startsAt ? new Date(input.startsAt) : new Date(existing.startsAt);
      const nextDuration = input.durationMin ?? existing.durationMin;
      const nextBuffer = input.bufferAfterMin ?? existing.bufferAfterMin;
      const nextEndsAt = addMinutes(nextStartsAt, nextDuration);
      const nextChairId = input.chairId !== undefined ? input.chairId : existing.chairId;
      const nextDentistId = input.dentistId !== undefined ? input.dentistId : existing.dentistId;

      if (
        !input.allowConflict &&
        existing.status !== 'cancelled' &&
        existing.status !== 'no_show'
      ) {
        const conflicts = await this.findConflictsInTx(tx, {
          clinicId,
          startsAt: nextStartsAt,
          effectiveEnd: addMinutes(nextEndsAt, nextBuffer),
          chairId: nextChairId,
          dentistId: nextDentistId,
          excludeId: id,
        });
        if (conflicts.length > 0) {
          throw new AppException(
            ERROR_CODES.CONFLICT,
            'Rescheduling to this slot overlaps with another appointment.',
            HttpStatus.CONFLICT,
            conflicts,
          );
        }
      }

      const now = new Date();
      await tx
        .update(appointments)
        .set({
          dentistId: nextDentistId,
          chairId: nextChairId,
          appointmentType: input.appointmentType ?? existing.appointmentType,
          title: input.title !== undefined ? input.title : existing.title,
          procedureId: input.procedureId !== undefined ? input.procedureId : existing.procedureId,
          treatmentPlanItemId:
            input.treatmentPlanItemId !== undefined
              ? input.treatmentPlanItemId
              : existing.treatmentPlanItemId,
          startsAt: nextStartsAt,
          endsAt: nextEndsAt,
          durationMin: nextDuration,
          bufferAfterMin: nextBuffer,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          updatedAt: now,
        })
        .where(and(eq(appointments.id, id), eq(appointments.clinicId, clinicId)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'appointment',
        entityId: id,
        action: 'update',
        before: {
          startsAt: existing.startsAt,
          chairId: existing.chairId,
          dentistId: existing.dentistId,
        },
        after: {
          startsAt: nextStartsAt.toISOString(),
          chairId: nextChairId,
          dentistId: nextDentistId,
        },
        meta,
      });

      return this.loadSingleInTx(tx, clinicId, id);
    });
  }

  async transitionStatus(
    clinicId: string,
    actorUserId: string | null,
    id: string,
    input: TransitionAppointmentStatusInput,
    meta: RequestMetadata,
  ): Promise<AppointmentRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSingleInTx(tx, clinicId, id);
      const now = new Date();

      const updateFields: Partial<typeof appointments.$inferInsert> = {
        status: input.status,
        updatedAt: now,
      };

      if (input.status === 'arrived' && !existing.arrivedAt) {
        updateFields.arrivedAt = now;
      } else if (input.status === 'in_treatment') {
        if (!existing.arrivedAt) updateFields.arrivedAt = now;
        if (!existing.seatedAt) updateFields.seatedAt = now;
      } else if (input.status === 'completed') {
        updateFields.completedAt = now;
      } else if (input.status === 'cancelled') {
        updateFields.cancelledAt = now;
        updateFields.cancelReason = input.cancelReason ?? existing.cancelReason;
      }

      await tx
        .update(appointments)
        .set(updateFields)
        .where(and(eq(appointments.id, id), eq(appointments.clinicId, clinicId)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'appointment',
        entityId: id,
        action: 'update',
        before: { status: existing.status },
        after: { status: input.status, cancelReason: input.cancelReason ?? null },
        meta,
      });

      return this.loadSingleInTx(tx, clinicId, id);
    });
  }

  private async findConflictsInTx(
    tx: AppDatabase,
    params: {
      clinicId: string;
      startsAt: Date;
      effectiveEnd: Date;
      chairId: string | null;
      dentistId: string | null;
      excludeId?: string;
    },
  ): Promise<AppointmentConflictDetail[]> {
    const resourceFilters: SQL[] = [];
    if (params.chairId) resourceFilters.push(eq(appointments.chairId, params.chairId));
    if (params.dentistId) resourceFilters.push(eq(appointments.dentistId, params.dentistId));
    if (resourceFilters.length === 0) return [];

    const resourceClause =
      resourceFilters.length === 1 ? resourceFilters[0] : or(...resourceFilters);

    const conditions: SQL[] = [
      eq(appointments.clinicId, params.clinicId),
      ne(appointments.status, 'cancelled'),
      ne(appointments.status, 'no_show'),
      ...(resourceClause ? [resourceClause] : []),
      // Pre-filter candidates ending near or after startsAt (factoring up to 120m buffer)
      lte(appointments.startsAt, params.effectiveEnd),
    ];
    if (params.excludeId) {
      conditions.push(ne(appointments.id, params.excludeId));
    }

    const candidates = await tx
      .select({
        appointment: appointments,
        patientName: patients.name,
      })
      .from(appointments)
      .leftJoin(patients, eq(patients.id, appointments.patientId))
      .where(and(...conditions));

    const conflicts: AppointmentConflictDetail[] = [];
    for (const row of candidates) {
      const candidateStart = row.appointment.startsAt;
      const candidateEffectiveEnd = addMinutes(
        row.appointment.endsAt,
        row.appointment.bufferAfterMin,
      );
      if (candidateStart < params.effectiveEnd && candidateEffectiveEnd > params.startsAt) {
        const reason: 'chair_busy' | 'dentist_busy' =
          params.chairId && row.appointment.chairId === params.chairId
            ? 'chair_busy'
            : 'dentist_busy';
        conflicts.push({
          id: row.appointment.id,
          title: row.appointment.title,
          patientName: row.patientName ?? null,
          chairId: row.appointment.chairId,
          dentistId: row.appointment.dentistId,
          startsAt: row.appointment.startsAt.toISOString(),
          endsAt: row.appointment.endsAt.toISOString(),
          reason,
        });
      }
    }

    return conflicts;
  }

  private async queryEnriched(
    tx: AppDatabase,
    conditions: SQL[],
  ): Promise<EnrichedAppointmentRow[]> {
    return tx
      .select({
        appointment: appointments,
        patientName: patients.name,
        patientChartNumber: patients.chartNumber,
        patientPhone: patients.phone,
        patientAllergies: medicalHistory.allergies,
        patientPhysicianConsultRequired: medicalHistory.physicianConsultRequired,
        dentistName: users.name,
        procedureName: proceduresCatalog.name,
        visitId: visits.id,
      })
      .from(appointments)
      .leftJoin(patients, eq(patients.id, appointments.patientId))
      .leftJoin(
        medicalHistory,
        and(
          eq(medicalHistory.clinicId, appointments.clinicId),
          eq(medicalHistory.patientId, appointments.patientId),
        ),
      )
      .leftJoin(users, eq(users.id, appointments.dentistId))
      .leftJoin(proceduresCatalog, eq(proceduresCatalog.id, appointments.procedureId))
      .leftJoin(visits, eq(visits.appointmentId, appointments.id))
      .where(and(...conditions))
      .orderBy(asc(appointments.startsAt), asc(appointments.createdAt));
  }

  private async loadSingleInTx(
    tx: AppDatabase,
    clinicId: string,
    id: string,
  ): Promise<AppointmentRecord> {
    const rows = await this.queryEnriched(tx, [
      eq(appointments.clinicId, clinicId),
      eq(appointments.id, id),
    ]);
    const row = rows[0];
    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Appointment not found.', HttpStatus.NOT_FOUND);
    }
    return mapAppointment(row);
  }

  private async loadManyByIdsInTx(
    tx: AppDatabase,
    clinicId: string,
    ids: string[],
  ): Promise<AppointmentRecord[]> {
    if (ids.length === 0) return [];
    const rows = await this.queryEnriched(tx, [
      eq(appointments.clinicId, clinicId),
      inArray(appointments.id, ids),
    ]);
    return rows.map(mapAppointment);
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
