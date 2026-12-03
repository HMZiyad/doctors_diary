import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  type ChartEntryRecord,
  type ChartQueryInput,
  type CreateChartEntryInput,
  type FdiToothCode,
  type PatientChartResponse,
  type ToothStateSummary,
  type ToothVisualCategory,
  type VoidChartEntryInput,
} from '@dental-crm/shared';
import { and, asc, eq, lte, type SQL } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService } from '../../db/db.service';
import { chartEntries, patients, users } from '../../db/schema';
import { AuditService } from '../audit/audit.service';

function determineVisualCategory(state: {
  isMissing: boolean;
  hasPlanned: boolean;
  hasExistingCondition: boolean;
  hasCompleted: boolean;
  hasExistingRestoration: boolean;
}): ToothVisualCategory {
  if (state.isMissing) return 'missing';
  if (state.hasPlanned) return 'planned';
  if (state.hasExistingCondition) return 'condition_existing';
  if (state.hasCompleted) return 'completed';
  if (state.hasExistingRestoration) return 'restoration_existing';
  return 'healthy';
}

@Injectable()
export class ChartService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
  ) {}

  async getPatientChart(
    clinicId: string,
    patientId: string,
    query: ChartQueryInput = {},
  ): Promise<PatientChartResponse> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [patient] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const conditions: SQL[] = [
        eq(chartEntries.clinicId, clinicId),
        eq(chartEntries.patientId, patientId),
      ];
      if (query.asOf) {
        conditions.push(lte(chartEntries.recordedAt, new Date(query.asOf)));
      }

      const rows = await tx
        .select({
          entry: chartEntries,
          dentistName: users.name,
        })
        .from(chartEntries)
        .leftJoin(users, eq(users.id, chartEntries.dentistId))
        .where(and(...conditions))
        .orderBy(asc(chartEntries.recordedAt), asc(chartEntries.createdAt));

      const voidedEntryIds = new Set<string>();
      for (const row of rows) {
        if (row.entry.voidedEntryId) {
          voidedEntryIds.add(row.entry.voidedEntryId);
        }
      }

      const entries: ChartEntryRecord[] = rows.map((row) => ({
        id: row.entry.id,
        clinicId: row.entry.clinicId,
        patientId: row.entry.patientId,
        toothCode: row.entry.toothCode,
        surface: row.entry.surface,
        entryType: row.entry.entryType,
        code: row.entry.code,
        label: row.entry.label,
        status: row.entry.status,
        note: row.entry.note,
        voidedEntryId: row.entry.voidedEntryId,
        voidReason: row.entry.voidReason,
        isVoided: voidedEntryIds.has(row.entry.id),
        dentistId: row.entry.dentistId,
        dentistName: row.dentistName ?? null,
        recordedAt: row.entry.recordedAt.toISOString(),
        createdAt: row.entry.createdAt.toISOString(),
      }));

      const teeth: Record<string, ToothStateSummary> = {};
      for (const entry of entries) {
        if (entry.voidedEntryId || entry.isVoided) {
          continue;
        }
        const key = entry.toothCode;
        const summary =
          teeth[key] ??
          ({
            toothCode: key as FdiToothCode,
            visualCategory: 'healthy',
            isMissing: false,
            hasPlanned: false,
            hasCompleted: false,
            hasExistingCondition: false,
            hasExistingRestoration: false,
            surfaces: {},
            activeEntries: [],
          } satisfies ToothStateSummary);

        summary.activeEntries.push(entry);
        const surfaceList = summary.surfaces[entry.surface] ?? [];
        surfaceList.push(entry);
        summary.surfaces[entry.surface] = surfaceList;

        if (
          entry.code === 'missing' ||
          (entry.code === 'extraction' && entry.status === 'completed')
        ) {
          summary.isMissing = true;
        }
        if (entry.status === 'planned') summary.hasPlanned = true;
        if (entry.status === 'completed') summary.hasCompleted = true;
        if (entry.entryType === 'condition' && entry.status === 'existing') {
          summary.hasExistingCondition = true;
        }
        if (entry.entryType === 'treatment' && entry.status === 'existing') {
          summary.hasExistingRestoration = true;
        }
        summary.visualCategory = determineVisualCategory(summary);
        teeth[key] = summary;
      }

      return {
        patientId,
        asOf: query.asOf ?? null,
        entries: [...entries].reverse(),
        teeth,
      };
    });
  }

  async createEntries(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    input: CreateChartEntryInput,
    meta: RequestMetadata,
  ): Promise<ChartEntryRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [patient] = await tx
        .select({ id: patients.id })
        .from(patients)
        .where(and(eq(patients.id, patientId), eq(patients.clinicId, clinicId)))
        .limit(1);

      if (!patient) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Patient not found.', HttpStatus.NOT_FOUND);
      }

      const recordedAt = input.recordedAt ? new Date(input.recordedAt) : new Date();
      const rowsToInsert = input.toothCodes.flatMap((toothCode) =>
        input.surfaces.map((surface) => ({
          clinicId,
          patientId,
          toothCode,
          surface,
          entryType: input.entryType,
          code: input.code,
          label: input.label,
          status: input.status,
          note: input.note ?? null,
          dentistId: actorUserId,
          recordedAt,
        })),
      );

      const inserted = await tx.insert(chartEntries).values(rowsToInsert).returning();

      const [actor] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, actorUserId))
        .limit(1);

      for (const row of inserted) {
        await this.auditService.writeInTx(tx, {
          clinicId,
          userId: actorUserId,
          entity: 'chart_entry',
          entityId: row.id,
          action: 'create',
          after: {
            patientId,
            toothCode: row.toothCode,
            surface: row.surface,
            code: row.code,
            status: row.status,
          },
          meta,
        });
      }

      return inserted.map((row) => ({
        id: row.id,
        clinicId: row.clinicId,
        patientId: row.patientId,
        toothCode: row.toothCode,
        surface: row.surface,
        entryType: row.entryType,
        code: row.code,
        label: row.label,
        status: row.status,
        note: row.note,
        voidedEntryId: row.voidedEntryId,
        voidReason: row.voidReason,
        isVoided: false,
        dentistId: row.dentistId,
        dentistName: actor?.name ?? null,
        recordedAt: row.recordedAt.toISOString(),
        createdAt: row.createdAt.toISOString(),
      }));
    });
  }

  async voidEntry(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    entryId: string,
    input: VoidChartEntryInput,
    meta: RequestMetadata,
  ): Promise<ChartEntryRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [target] = await tx
        .select()
        .from(chartEntries)
        .where(
          and(
            eq(chartEntries.id, entryId),
            eq(chartEntries.patientId, patientId),
            eq(chartEntries.clinicId, clinicId),
          ),
        )
        .limit(1);

      if (!target || target.voidedEntryId) {
        throw new AppException(
          ERROR_CODES.NOT_FOUND,
          'Chart entry not found.',
          HttpStatus.NOT_FOUND,
        );
      }

      const [alreadyVoided] = await tx
        .select({ id: chartEntries.id })
        .from(chartEntries)
        .where(
          and(
            eq(chartEntries.clinicId, clinicId),
            eq(chartEntries.patientId, patientId),
            eq(chartEntries.voidedEntryId, entryId),
          ),
        )
        .limit(1);

      if (alreadyVoided) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'This chart entry has already been voided.',
          HttpStatus.CONFLICT,
        );
      }

      // Append-only correction event; never overwrite or delete clinical history.
      const [voidEvent] = await tx
        .insert(chartEntries)
        .values({
          clinicId,
          patientId,
          toothCode: target.toothCode,
          surface: target.surface,
          entryType: 'note',
          code: 'correction_void',
          label: `Correction: voided ${target.label}`,
          status: target.status,
          note: input.reason,
          voidedEntryId: target.id,
          voidReason: input.reason,
          dentistId: actorUserId,
          recordedAt: new Date(),
        })
        .returning();

      if (!voidEvent) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Unable to record chart correction.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'chart_entry',
        entityId: target.id,
        action: 'create',
        after: {
          voidEventId: voidEvent.id,
          voidedEntryId: target.id,
          reason: input.reason,
        },
        meta,
      });

      const [actor] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, actorUserId))
        .limit(1);

      return {
        id: voidEvent.id,
        clinicId: voidEvent.clinicId,
        patientId: voidEvent.patientId,
        toothCode: voidEvent.toothCode,
        surface: voidEvent.surface,
        entryType: voidEvent.entryType,
        code: voidEvent.code,
        label: voidEvent.label,
        status: voidEvent.status,
        note: voidEvent.note,
        voidedEntryId: voidEvent.voidedEntryId,
        voidReason: voidEvent.voidReason,
        isVoided: false,
        dentistId: voidEvent.dentistId,
        dentistName: actor?.name ?? null,
        recordedAt: voidEvent.recordedAt.toISOString(),
        createdAt: voidEvent.createdAt.toISOString(),
      };
    });
  }
}
