import { HttpStatus, Injectable } from '@nestjs/common';
import {
  CHART_PALETTE_OPTIONS,
  ERROR_CODES,
  addMoney,
  assertMinorUnits,
  type AcceptTreatmentPlanInput,
  type CreateTreatmentPlanInput,
  type SuggestedPlanItem,
  type TreatmentPlanItemInput,
  type TreatmentPlanItemRecord,
  type TreatmentPlanItemStatus,
  type TreatmentPlanRecord,
  type TreatmentPlanStatus,
  type UpdateTreatmentPlanInput,
} from '@dental-crm/shared';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  patients,
  proceduresCatalog,
  treatmentPlanItems,
  treatmentPlans,
  users,
  type TreatmentPlanItemRow,
  type TreatmentPlanRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { ChartService } from '../chart/chart.service';
import { FilesService } from '../files/files.service';

function computePlanItemAmounts(item: TreatmentPlanItemInput): {
  qty: number;
  unitPrice: number;
  discount: number;
  lineTotal: number;
} {
  const qty = assertMinorUnits(item.qty, 'qty');
  const unitPrice = assertMinorUnits(item.unitPrice, 'unitPrice');
  const rawGross = assertMinorUnits(qty * unitPrice, 'gross');
  const discount = Math.min(rawGross, assertMinorUnits(item.discount ?? 0, 'discount'));
  const lineTotal = assertMinorUnits(rawGross - discount, 'lineTotal');
  return { qty, unitPrice, discount, lineTotal };
}

function mapPlanItem(row: TreatmentPlanItemRow): TreatmentPlanItemRecord {
  return {
    id: row.id,
    planId: row.planId,
    procedureId: row.procedureId,
    procedureCode: row.procedureCode,
    procedureName: row.procedureName,
    toothCode: row.toothCode,
    surface: row.surface,
    phaseNo: row.phaseNo,
    phaseTitle: row.phaseTitle,
    sortOrder: row.sortOrder,
    qty: row.qty,
    unitPrice: row.unitPrice,
    discount: row.discount,
    lineTotal: row.lineTotal,
    status: row.status,
    notes: row.notes,
  };
}

function mapPlan(
  row: TreatmentPlanRow,
  dentistName: string | null,
  items: TreatmentPlanItemRow[],
): TreatmentPlanRecord {
  return {
    id: row.id,
    clinicId: row.clinicId,
    patientId: row.patientId,
    dentistId: row.dentistId,
    dentistName,
    title: row.title,
    optionLabel: row.optionLabel,
    status: row.status,
    totalEstimate: row.totalEstimate,
    discountTotal: row.discountTotal,
    notes: row.notes,
    presentedAt: row.presentedAt ? row.presentedAt.toISOString() : null,
    acceptedAt: row.acceptedAt ? row.acceptedAt.toISOString() : null,
    acceptedByName: row.acceptedByName,
    signatureFileId: row.signatureFileId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    items: items.map(mapPlanItem),
  };
}

@Injectable()
export class TreatmentPlansService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
    private readonly chartService: ChartService,
    private readonly filesService: FilesService,
  ) {}

  async listPatientPlans(clinicId: string, patientId: string): Promise<TreatmentPlanRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);

      const planRows = await tx
        .select({ plan: treatmentPlans, dentistName: users.name })
        .from(treatmentPlans)
        .leftJoin(users, eq(users.id, treatmentPlans.dentistId))
        .where(
          and(
            eq(treatmentPlans.clinicId, clinicId),
            eq(treatmentPlans.patientId, patientId),
            isNull(treatmentPlans.deletedAt),
          ),
        )
        .orderBy(desc(treatmentPlans.createdAt));

      if (planRows.length === 0) {
        return [];
      }

      const planIds = planRows.map((p) => p.plan.id);
      const itemRows = await tx
        .select()
        .from(treatmentPlanItems)
        .where(
          and(
            eq(treatmentPlanItems.clinicId, clinicId),
            inArray(treatmentPlanItems.planId, planIds),
          ),
        )
        .orderBy(asc(treatmentPlanItems.phaseNo), asc(treatmentPlanItems.sortOrder));

      const itemsByPlan = new Map<string, TreatmentPlanItemRow[]>();
      for (const item of itemRows) {
        const list = itemsByPlan.get(item.planId) ?? [];
        list.push(item);
        itemsByPlan.set(item.planId, list);
      }

      return planRows.map((p) =>
        mapPlan(p.plan, p.dentistName ?? null, itemsByPlan.get(p.plan.id) ?? []),
      );
    });
  }

  async getSuggestionsFromChart(clinicId: string, patientId: string): Promise<SuggestedPlanItem[]> {
    const chart = await this.chartService.getPatientChart(clinicId, patientId);
    const catalog = await this.dbService.withClinic(clinicId, async (tx) =>
      tx
        .select()
        .from(proceduresCatalog)
        .where(and(eq(proceduresCatalog.clinicId, clinicId), eq(proceduresCatalog.isActive, true))),
    );

    const procByCode = new Map(catalog.map((c) => [c.code.toUpperCase(), c]));
    const paletteByCode = new Map(CHART_PALETTE_OPTIONS.map((p) => [p.code, p]));

    const suggestions: SuggestedPlanItem[] = [];
    for (const entry of chart.entries) {
      if (entry.voidedEntryId || entry.isVoided) continue;
      const shouldSuggest =
        entry.status === 'planned' ||
        (entry.entryType === 'condition' && entry.status === 'existing');
      if (!shouldSuggest) continue;

      const palette = paletteByCode.get(entry.code);
      const suggestedCode = palette?.suggestedProcedureCode;
      if (!suggestedCode) continue;

      const proc = procByCode.get(suggestedCode.toUpperCase());
      suggestions.push({
        chartEntryId: entry.id,
        toothCode: entry.toothCode,
        surface: entry.surface,
        sourceLabel: entry.label,
        procedureId: proc?.id ?? null,
        procedureCode: proc?.code ?? suggestedCode,
        procedureName: proc?.name ?? entry.label,
        unitPrice: proc?.defaultPrice ?? 0,
      });
    }

    return suggestions;
  }

  async createPlan(
    clinicId: string,
    actorUserId: string,
    patientId: string,
    input: CreateTreatmentPlanInput,
    meta: RequestMetadata,
  ): Promise<TreatmentPlanRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);

      const computedItems = input.items.map((item, idx) => {
        const amounts = computePlanItemAmounts(item);
        return {
          ...item,
          sortOrder: idx,
          ...amounts,
        };
      });

      const totalEstimate = addMoney(...computedItems.map((i) => i.lineTotal));
      const discountTotal = addMoney(...computedItems.map((i) => i.discount));

      const [plan] = await tx
        .insert(treatmentPlans)
        .values({
          clinicId,
          patientId,
          dentistId: input.dentistId ?? actorUserId,
          title: input.title,
          optionLabel: input.optionLabel,
          status: 'draft',
          totalEstimate,
          discountTotal,
          notes: input.notes ?? null,
          createdBy: actorUserId,
        })
        .returning();

      if (!plan) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create treatment plan.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const insertedItems = await tx
        .insert(treatmentPlanItems)
        .values(
          computedItems.map((item) => ({
            clinicId,
            planId: plan.id,
            procedureId: item.procedureId ?? null,
            procedureCode: item.procedureCode ?? null,
            procedureName: item.procedureName,
            toothCode: item.toothCode ?? null,
            surface: item.surface ?? null,
            phaseNo: item.phaseNo,
            phaseTitle: item.phaseTitle,
            sortOrder: item.sortOrder,
            qty: item.qty,
            unitPrice: item.unitPrice,
            discount: item.discount,
            lineTotal: item.lineTotal,
            status: item.status ?? 'planned',
            notes: item.notes ?? null,
          })),
        )
        .returning();

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'treatment_plan',
        entityId: plan.id,
        action: 'create',
        after: {
          patientId,
          title: plan.title,
          optionLabel: plan.optionLabel,
          totalEstimate,
          itemCount: insertedItems.length,
        },
        meta,
      });

      return this.loadSinglePlanInTx(tx, clinicId, plan.id);
    });
  }

  async getPlan(clinicId: string, planId: string): Promise<TreatmentPlanRecord> {
    return this.dbService.withClinic(clinicId, async (tx) =>
      this.loadSinglePlanInTx(tx, clinicId, planId),
    );
  }

  async updatePlan(
    clinicId: string,
    actorUserId: string,
    planId: string,
    input: UpdateTreatmentPlanInput,
    meta: RequestMetadata,
  ): Promise<TreatmentPlanRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSinglePlanInTx(tx, clinicId, planId);

      let totalEstimate = existing.totalEstimate;
      let discountTotal = existing.discountTotal;

      if (input.items) {
        const computedItems = input.items.map((item, idx) => {
          const amounts = computePlanItemAmounts(item);
          return {
            ...item,
            sortOrder: idx,
            ...amounts,
          };
        });

        totalEstimate = addMoney(...computedItems.map((i) => i.lineTotal));
        discountTotal = addMoney(...computedItems.map((i) => i.discount));

        await tx
          .delete(treatmentPlanItems)
          .where(
            and(eq(treatmentPlanItems.planId, planId), eq(treatmentPlanItems.clinicId, clinicId)),
          );

        await tx.insert(treatmentPlanItems).values(
          computedItems.map((item) => ({
            clinicId,
            planId,
            procedureId: item.procedureId ?? null,
            procedureCode: item.procedureCode ?? null,
            procedureName: item.procedureName,
            toothCode: item.toothCode ?? null,
            surface: item.surface ?? null,
            phaseNo: item.phaseNo,
            phaseTitle: item.phaseTitle,
            sortOrder: item.sortOrder,
            qty: item.qty,
            unitPrice: item.unitPrice,
            discount: item.discount,
            lineTotal: item.lineTotal,
            status: item.status ?? 'planned',
            notes: item.notes ?? null,
          })),
        );
      }

      const now = new Date();
      await tx
        .update(treatmentPlans)
        .set({
          ...(input.title !== undefined ? { title: input.title } : {}),
          ...(input.optionLabel !== undefined ? { optionLabel: input.optionLabel } : {}),
          ...(input.dentistId !== undefined ? { dentistId: input.dentistId } : {}),
          ...(input.status !== undefined ? { status: input.status } : {}),
          ...(input.status === 'presented' && !existing.presentedAt ? { presentedAt: now } : {}),
          ...(input.notes !== undefined ? { notes: input.notes } : {}),
          totalEstimate,
          discountTotal,
          updatedAt: now,
        })
        .where(and(eq(treatmentPlans.id, planId), eq(treatmentPlans.clinicId, clinicId)));

      const updated = await this.loadSinglePlanInTx(tx, clinicId, planId);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'treatment_plan',
        entityId: planId,
        action: 'update',
        before: { status: existing.status, totalEstimate: existing.totalEstimate },
        after: { status: updated.status, totalEstimate: updated.totalEstimate },
        meta,
      });

      return updated;
    });
  }

  async acceptPlan(
    clinicId: string,
    actorUserId: string | null,
    planId: string,
    input: AcceptTreatmentPlanInput,
    meta: RequestMetadata,
  ): Promise<TreatmentPlanRecord> {
    const match = /^data:(image\/(?:png|svg\+xml));base64,([A-Za-z0-9+/=]+)$/.exec(
      input.signatureDataUrl,
    );
    if (!match || !match[1] || !match[2]) {
      throw new AppException(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid signature image format.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const mime = match[1];
    const ext = mime === 'image/png' ? 'png' : 'svg';
    const buffer = Buffer.from(match[2], 'base64');

    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSinglePlanInTx(tx, clinicId, planId);

      const signatureFile = await this.filesService.uploadSignatureBufferInTx(tx, {
        clinicId,
        patientId: existing.patientId,
        actorUserId,
        filename: `plan-acceptance-${planId.slice(0, 8)}-${Date.now()}.${ext}`,
        mime,
        buffer,
        meta,
      });

      const now = new Date();
      await tx
        .update(treatmentPlans)
        .set({
          status: 'accepted',
          acceptedAt: now,
          acceptedByName: input.signedByName,
          signatureFileId: signatureFile.id,
          presentedAt: existing.presentedAt ? new Date(existing.presentedAt) : now,
          updatedAt: now,
        })
        .where(and(eq(treatmentPlans.id, planId), eq(treatmentPlans.clinicId, clinicId)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'treatment_plan',
        entityId: planId,
        action: 'update',
        before: { status: existing.status },
        after: { status: 'accepted', acceptedByName: input.signedByName },
        meta,
      });

      return this.loadSinglePlanInTx(tx, clinicId, planId);
    });
  }

  async updateItemStatus(
    clinicId: string,
    actorUserId: string,
    planId: string,
    itemId: string,
    status: TreatmentPlanItemStatus,
    meta: RequestMetadata,
  ): Promise<TreatmentPlanRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      return this.syncItemStatusInTx(tx, clinicId, planId, itemId, status, actorUserId, meta);
    });
  }

  async syncItemByIdInTx(
    tx: AppDatabase,
    clinicId: string,
    itemId: string,
    status: TreatmentPlanItemStatus,
    actorUserId: string,
    meta: RequestMetadata,
  ): Promise<TreatmentPlanRecord | null> {
    const [row] = await tx
      .select({ planId: treatmentPlanItems.planId })
      .from(treatmentPlanItems)
      .where(and(eq(treatmentPlanItems.id, itemId), eq(treatmentPlanItems.clinicId, clinicId)))
      .limit(1);

    if (!row) return null;
    return this.syncItemStatusInTx(tx, clinicId, row.planId, itemId, status, actorUserId, meta);
  }

  async syncItemStatusInTx(
    tx: AppDatabase,
    clinicId: string,
    planId: string,
    itemId: string,
    status: TreatmentPlanItemStatus,
    actorUserId: string,
    meta: RequestMetadata,
  ): Promise<TreatmentPlanRecord> {
    const existing = await this.loadSinglePlanInTx(tx, clinicId, planId);
    const targetItem = existing.items.find((i) => i.id === itemId);
    if (!targetItem) {
      throw new AppException(
        ERROR_CODES.NOT_FOUND,
        'Treatment plan item not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const now = new Date();
    await tx
      .update(treatmentPlanItems)
      .set({ status, updatedAt: now })
      .where(
        and(
          eq(treatmentPlanItems.id, itemId),
          eq(treatmentPlanItems.planId, planId),
          eq(treatmentPlanItems.clinicId, clinicId),
        ),
      );

    const updatedItems = existing.items.map((item) =>
      item.id === itemId ? { ...item, status } : item,
    );
    const nonCancelled = updatedItems.filter((i) => i.status !== 'cancelled');
    let nextPlanStatus: TreatmentPlanStatus = existing.status;

    if (nonCancelled.length > 0 && nonCancelled.every((i) => i.status === 'completed')) {
      nextPlanStatus = 'completed';
    } else if (
      nonCancelled.some((i) => i.status === 'in_progress' || i.status === 'completed') &&
      existing.status !== 'completed'
    ) {
      nextPlanStatus = 'in_progress';
    }

    if (nextPlanStatus !== existing.status) {
      await tx
        .update(treatmentPlans)
        .set({ status: nextPlanStatus, updatedAt: now })
        .where(and(eq(treatmentPlans.id, planId), eq(treatmentPlans.clinicId, clinicId)));
    }

    await this.auditService.writeInTx(tx, {
      clinicId,
      userId: actorUserId,
      entity: 'treatment_plan_item',
      entityId: itemId,
      action: 'update',
      before: { status: targetItem.status },
      after: { status, planStatus: nextPlanStatus },
      meta,
    });

    return this.loadSinglePlanInTx(tx, clinicId, planId);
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

  private async loadSinglePlanInTx(
    tx: AppDatabase,
    clinicId: string,
    planId: string,
  ): Promise<TreatmentPlanRecord> {
    const [row] = await tx
      .select({ plan: treatmentPlans, dentistName: users.name })
      .from(treatmentPlans)
      .leftJoin(users, eq(users.id, treatmentPlans.dentistId))
      .where(
        and(
          eq(treatmentPlans.id, planId),
          eq(treatmentPlans.clinicId, clinicId),
          isNull(treatmentPlans.deletedAt),
        ),
      )
      .limit(1);

    if (!row) {
      throw new AppException(
        ERROR_CODES.NOT_FOUND,
        'Treatment plan not found.',
        HttpStatus.NOT_FOUND,
      );
    }

    const itemRows = await tx
      .select()
      .from(treatmentPlanItems)
      .where(and(eq(treatmentPlanItems.clinicId, clinicId), eq(treatmentPlanItems.planId, planId)))
      .orderBy(asc(treatmentPlanItems.phaseNo), asc(treatmentPlanItems.sortOrder));

    return mapPlan(row.plan, row.dentistName ?? null, itemRows);
  }
}
