import { HttpStatus, Injectable } from '@nestjs/common';
import {
  ERROR_CODES,
  addMoney,
  allocateInstallments,
  applyBasisPoints,
  assertMinorUnits,
  hasPermission,
  subtractMoney,
  type BillingSummaryStats,
  type CloseCashRegisterInput,
  type CreateInstallmentPlanInput,
  type CreateInvoiceInput,
  type DailyCashClosingRecord,
  type DailyCashSummaryResponse,
  type InstallmentItemRecord,
  type InstallmentPlanRecord,
  type InstallmentStatus,
  type InvoiceItemInput,
  type InvoiceItemRecord,
  type InvoiceListResponse,
  type InvoiceQueryInput,
  type InvoiceRecord,
  type InvoiceStatus,
  type PaymentRecord,
  type RecordPaymentInput,
  type ReversePaymentInput,
  type UpdateInvoiceInput,
  type UserRole,
  type VoidInvoiceInput,
} from '@dental-crm/shared';
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { AppException } from '../../common/filters/http-exception.filter';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  clinics,
  dailyCashClosings,
  installmentItems,
  installmentPlans,
  invoiceItems,
  invoices,
  patients,
  payments,
  proceduresCatalog,
  treatmentPlanItems,
  users,
  visitProcedures,
  visits,
  type DailyCashClosingRow,
  type InstallmentItemRow,
  type InstallmentPlanRow,
  type InvoiceItemRow,
  type InvoiceRow,
  type PaymentRow,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';

interface ComputedLineItem {
  procedureId: string | null;
  procedureCode: string | null;
  description: string;
  toothCode: string | null;
  surface: string | null;
  qty: number;
  unitPrice: number;
  discount: number;
  taxRateBp: number;
  taxAmount: number;
  lineTotal: number;
  visitProcedureId: string | null;
  treatmentPlanItemId: string | null;
  sortOrder: number;
}

function addDaysToYmd(baseYmd: string, days: number): string {
  const d = new Date(`${baseYmd}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function computeInvoiceLines(
  rawItems: InvoiceItemInput[],
  invoiceDiscountRaw: number,
): {
  lines: ComputedLineItem[];
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
} {
  const lines: ComputedLineItem[] = rawItems.map((item, idx) => {
    const qty = assertMinorUnits(item.qty, 'qty');
    const unitPrice = assertMinorUnits(item.unitPrice, 'unitPrice');
    const gross = assertMinorUnits(qty * unitPrice, 'gross');
    const discount = Math.min(gross, assertMinorUnits(item.discount ?? 0, 'discount'));
    const netBeforeTax = subtractMoney(gross, discount);
    const taxRateBp = item.taxRateBp ?? 0;
    const taxAmount = taxRateBp > 0 ? applyBasisPoints(netBeforeTax, taxRateBp) : 0;
    const lineTotal = addMoney(netBeforeTax, taxAmount);

    return {
      procedureId: item.procedureId ?? null,
      procedureCode: item.procedureCode ?? null,
      description: item.description,
      toothCode: item.toothCode ?? null,
      surface: item.surface ?? null,
      qty,
      unitPrice,
      discount,
      taxRateBp,
      taxAmount,
      lineTotal,
      visitProcedureId: item.visitProcedureId ?? null,
      treatmentPlanItemId: item.treatmentPlanItemId ?? null,
      sortOrder: idx,
    };
  });

  const subtotal = addMoney(
    ...lines.map((l) => assertMinorUnits(l.qty * l.unitPrice, 'lineSubtotal')),
  );
  const lineDiscountSum = addMoney(...lines.map((l) => l.discount));
  const netLinesBeforeInvDiscount = subtractMoney(subtotal, lineDiscountSum);
  const invoiceDiscount = Math.min(
    netLinesBeforeInvDiscount,
    assertMinorUnits(invoiceDiscountRaw ?? 0, 'invoiceDiscount'),
  );
  const discountTotal = addMoney(lineDiscountSum, invoiceDiscount);
  const taxTotal = addMoney(...lines.map((l) => l.taxAmount));
  const total = subtractMoney(addMoney(subtotal, taxTotal), discountTotal);

  return {
    lines,
    subtotal,
    discountTotal,
    taxTotal,
    total,
  };
}

function mapInvoiceItem(row: InvoiceItemRow): InvoiceItemRecord {
  return {
    id: row.id,
    invoiceId: row.invoiceId,
    procedureId: row.procedureId,
    procedureCode: row.procedureCode,
    description: row.description,
    toothCode: row.toothCode,
    surface: row.surface,
    qty: row.qty,
    unitPrice: row.unitPrice,
    discount: row.discount,
    taxRateBp: row.taxRateBp,
    taxAmount: row.taxAmount,
    lineTotal: row.lineTotal,
    visitProcedureId: row.visitProcedureId,
    treatmentPlanItemId: row.treatmentPlanItemId,
    sortOrder: row.sortOrder,
  };
}

function mapPayment(
  row: PaymentRow,
  userMap: Map<string, string>,
  reversedIds: Set<string>,
): PaymentRecord {
  return {
    id: row.id,
    clinicId: row.clinicId,
    invoiceId: row.invoiceId,
    patientId: row.patientId,
    receiptNumber: row.receiptNumber,
    kind: row.kind,
    reversedPaymentId: row.reversedPaymentId,
    amount: row.amount,
    method: row.method,
    reference: row.reference,
    notes: row.notes,
    idempotencyKey: row.idempotencyKey,
    paidAt: row.paidAt.toISOString(),
    recordedBy: row.recordedBy,
    recordedByName: row.recordedBy ? (userMap.get(row.recordedBy) ?? null) : null,
    isReversed: reversedIds.has(row.id),
    createdAt: row.createdAt.toISOString(),
  };
}

function computeInstallmentItemStatus(
  amountDue: number,
  amountPaid: number,
  dueDate: string,
  currentToday: string,
): InstallmentStatus {
  if (amountPaid >= amountDue && amountDue > 0) return 'paid';
  if (dueDate < currentToday && amountPaid < amountDue) return 'overdue';
  if (amountPaid > 0) return 'partial';
  return 'pending';
}

function mapInstallmentPlan(
  plan: InstallmentPlanRow,
  items: InstallmentItemRow[],
  currentToday: string,
): InstallmentPlanRecord {
  return {
    id: plan.id,
    clinicId: plan.clinicId,
    invoiceId: plan.invoiceId,
    patientId: plan.patientId,
    totalAmount: plan.totalAmount,
    installmentCount: plan.installmentCount,
    notes: plan.notes,
    items: items.map((item): InstallmentItemRecord => ({
      id: item.id,
      planId: item.planId,
      sequenceNo: item.sequenceNo,
      dueDate: item.dueDate,
      amountDue: item.amountDue,
      amountPaid: item.amountPaid,
      status: computeInstallmentItemStatus(
        item.amountDue,
        item.amountPaid,
        item.dueDate,
        currentToday,
      ),
      paidAt: item.paidAt ? item.paidAt.toISOString() : null,
    })),
    createdAt: plan.createdAt.toISOString(),
    updatedAt: plan.updatedAt.toISOString(),
  };
}

function mapDailyClosing(
  row: DailyCashClosingRow,
  closedByName: string | null,
): DailyCashClosingRecord {
  return {
    id: row.id,
    clinicId: row.clinicId,
    closingDate: row.closingDate,
    expectedCash: row.expectedCash,
    countedCash: row.countedCash,
    variance: row.variance,
    cashReceived: row.cashReceived,
    cashReversed: row.cashReversed,
    cardTotal: row.cardTotal,
    bankTransferTotal: row.bankTransferTotal,
    mobileWalletTotal: row.mobileWalletTotal,
    notes: row.notes,
    closedBy: row.closedBy,
    closedByName,
    closedAt: row.closedAt.toISOString(),
  };
}

@Injectable()
export class BillingService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
  ) {}

  async getSummary(clinicId: string): Promise<BillingSummaryStats> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [clinicRow] = await tx
        .select({ currency: clinics.currency })
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);

      const now = new Date();
      const todayStr = now.toISOString().slice(0, 10);
      const todayStart = new Date(`${todayStr}T00:00:00.000Z`);
      const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0));

      const [openRows, todayPayRows, monthPayRows] = await Promise.all([
        tx
          .select({
            status: invoices.status,
            balanceDue: invoices.balanceDue,
            dueDate: invoices.dueDate,
          })
          .from(invoices)
          .where(
            and(
              eq(invoices.clinicId, clinicId),
              inArray(invoices.status, ['issued', 'partially_paid']),
            ),
          ),
        tx
          .select({ net: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
          .from(payments)
          .where(and(eq(payments.clinicId, clinicId), gte(payments.paidAt, todayStart))),
        tx
          .select({ net: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
          .from(payments)
          .where(and(eq(payments.clinicId, clinicId), gte(payments.paidAt, monthStart))),
      ]);

      const totalOutstanding = addMoney(...openRows.map((r) => Math.max(0, r.balanceDue)));
      const overdueCount = openRows.filter(
        (r) => r.balanceDue > 0 && r.dueDate !== null && r.dueDate < todayStr,
      ).length;

      return {
        currency: clinicRow?.currency ?? 'USD',
        todayCollected: todayPayRows[0]?.net ?? 0,
        monthCollected: monthPayRows[0]?.net ?? 0,
        totalOutstanding,
        overdueCount,
        openInvoicesCount: openRows.length,
      };
    });
  }

  async listInvoices(clinicId: string, query: InvoiceQueryInput): Promise<InvoiceListResponse> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const conditions: SQL[] = [eq(invoices.clinicId, clinicId)];

      if (query.patientId) {
        conditions.push(eq(invoices.patientId, query.patientId));
      }
      if (query.status) {
        conditions.push(eq(invoices.status, query.status));
      }
      if (query.overdueOnly) {
        const today = todayYmd();
        conditions.push(inArray(invoices.status, ['issued', 'partially_paid']));
        conditions.push(sql`${invoices.balanceDue} > 0`);
        conditions.push(sql`${invoices.dueDate} IS NOT NULL AND ${invoices.dueDate} < ${today}`);
      }
      if (query.from) {
        conditions.push(gte(invoices.createdAt, new Date(query.from)));
      }
      if (query.to) {
        conditions.push(lte(invoices.createdAt, new Date(query.to)));
      }
      if (query.query?.trim()) {
        const pattern = `%${query.query.trim()}%`;
        const searchCond = or(
          ilike(invoices.invoiceNumber, pattern),
          ilike(patients.name, pattern),
          ilike(patients.chartNumber, pattern),
        );
        if (searchCond) conditions.push(searchCond);
      }

      const whereClause = and(...conditions);

      const [rows, countRows] = await Promise.all([
        tx
          .select({ invoice: invoices })
          .from(invoices)
          .innerJoin(patients, eq(patients.id, invoices.patientId))
          .where(whereClause)
          .orderBy(desc(invoices.createdAt))
          .limit(query.limit)
          .offset(query.offset),
        tx
          .select({ count: sql<number>`count(*)::int` })
          .from(invoices)
          .innerJoin(patients, eq(patients.id, invoices.patientId))
          .where(whereClause),
      ]);

      const hydrated = await this.hydrateInvoicesInTx(
        tx,
        clinicId,
        rows.map((r) => r.invoice),
      );

      return {
        items: hydrated,
        total: countRows[0]?.count ?? 0,
        limit: query.limit,
        offset: query.offset,
      };
    });
  }

  async listPatientInvoices(clinicId: string, patientId: string): Promise<InvoiceRecord[]> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, patientId);
      const rows = await tx
        .select()
        .from(invoices)
        .where(and(eq(invoices.clinicId, clinicId), eq(invoices.patientId, patientId)))
        .orderBy(desc(invoices.createdAt));

      return this.hydrateInvoicesInTx(tx, clinicId, rows);
    });
  }

  async getInvoice(clinicId: string, id: string): Promise<InvoiceRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      return this.loadSingleInvoiceInTx(tx, clinicId, id);
    });
  }

  async createInvoice(
    clinicId: string,
    actorUserId: string,
    actorRole: UserRole,
    input: CreateInvoiceInput,
    meta: RequestMetadata,
  ): Promise<InvoiceRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      await this.ensurePatientExists(tx, clinicId, input.patientId);

      if (input.visitId) {
        const [visitRow] = await tx
          .select({ id: visits.id, patientId: visits.patientId })
          .from(visits)
          .where(and(eq(visits.id, input.visitId), eq(visits.clinicId, clinicId)))
          .limit(1);
        if (!visitRow || visitRow.patientId !== input.patientId) {
          throw new AppException(
            ERROR_CODES.NOT_FOUND,
            'Linked clinical visit not found for this patient.',
            HttpStatus.NOT_FOUND,
          );
        }
      }

      await this.enforcePriceEditPermissionInTx(
        tx,
        clinicId,
        actorRole,
        input.items,
        input.invoiceDiscount,
      );

      const [clinicRow] = await tx
        .select({ currency: clinics.currency })
        .from(clinics)
        .where(eq(clinics.id, clinicId))
        .limit(1);

      const computed = computeInvoiceLines(input.items, input.invoiceDiscount);
      const invoiceNumber = await this.nextInvoiceNumberInTx(tx, clinicId);
      const now = new Date();
      const status: InvoiceStatus = input.issueNow ? 'issued' : 'draft';

      const [created] = await tx
        .insert(invoices)
        .values({
          clinicId,
          patientId: input.patientId,
          visitId: input.visitId ?? null,
          treatmentPlanId: input.treatmentPlanId ?? null,
          invoiceNumber,
          status,
          currency: clinicRow?.currency ?? 'USD',
          subtotal: computed.subtotal,
          discountTotal: computed.discountTotal,
          taxTotal: computed.taxTotal,
          total: computed.total,
          amountPaid: 0,
          balanceDue: computed.total,
          dueDate: input.dueDate ?? null,
          issuedAt: input.issueNow ? now : null,
          notes: input.notes ?? null,
          createdBy: actorUserId,
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create invoice.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await tx.insert(invoiceItems).values(
        computed.lines.map((line) => ({
          clinicId,
          invoiceId: created.id,
          procedureId: line.procedureId,
          procedureCode: line.procedureCode,
          description: line.description,
          toothCode: line.toothCode,
          surface: line.surface,
          qty: line.qty,
          unitPrice: line.unitPrice,
          discount: line.discount,
          taxRateBp: line.taxRateBp,
          taxAmount: line.taxAmount,
          lineTotal: line.lineTotal,
          visitProcedureId: line.visitProcedureId,
          treatmentPlanItemId: line.treatmentPlanItemId,
          sortOrder: line.sortOrder,
        })),
      );

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'invoice',
        entityId: created.id,
        action: 'create',
        after: {
          invoiceNumber,
          status,
          total: computed.total,
          patientId: input.patientId,
        },
        meta,
      });

      return this.loadSingleInvoiceInTx(tx, clinicId, created.id);
    });
  }

  async updateDraftInvoice(
    clinicId: string,
    actorUserId: string,
    actorRole: UserRole,
    id: string,
    input: UpdateInvoiceInput,
    meta: RequestMetadata,
  ): Promise<InvoiceRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSingleInvoiceInTx(tx, clinicId, id);
      if (existing.status !== 'draft') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'Only draft invoices can be edited. Void and recreate or adjust via credit/reversal.',
          HttpStatus.CONFLICT,
        );
      }

      const nextItems: InvoiceItemInput[] =
        input.items ??
        existing.items.map((item) => ({
          procedureId: item.procedureId,
          procedureCode: item.procedureCode,
          description: item.description,
          toothCode: item.toothCode,
          surface: (item.surface as InvoiceItemInput['surface']) ?? null,
          qty: item.qty,
          unitPrice: item.unitPrice,
          discount: item.discount,
          taxRateBp: item.taxRateBp,
          visitProcedureId: item.visitProcedureId,
          treatmentPlanItemId: item.treatmentPlanItemId,
        }));

      const nextInvoiceDiscount = input.invoiceDiscount !== undefined ? input.invoiceDiscount : 0;

      await this.enforcePriceEditPermissionInTx(
        tx,
        clinicId,
        actorRole,
        nextItems,
        nextInvoiceDiscount,
      );

      const computed = computeInvoiceLines(nextItems, nextInvoiceDiscount);
      const now = new Date();

      await tx
        .update(invoices)
        .set({
          subtotal: computed.subtotal,
          discountTotal: computed.discountTotal,
          taxTotal: computed.taxTotal,
          total: computed.total,
          balanceDue: computed.total,
          dueDate: input.dueDate !== undefined ? input.dueDate : existing.dueDate,
          notes: input.notes !== undefined ? input.notes : existing.notes,
          updatedAt: now,
        })
        .where(and(eq(invoices.id, id), eq(invoices.clinicId, clinicId)));

      if (input.items) {
        await tx
          .delete(invoiceItems)
          .where(and(eq(invoiceItems.clinicId, clinicId), eq(invoiceItems.invoiceId, id)));

        await tx.insert(invoiceItems).values(
          computed.lines.map((line) => ({
            clinicId,
            invoiceId: id,
            procedureId: line.procedureId,
            procedureCode: line.procedureCode,
            description: line.description,
            toothCode: line.toothCode,
            surface: line.surface,
            qty: line.qty,
            unitPrice: line.unitPrice,
            discount: line.discount,
            taxRateBp: line.taxRateBp,
            taxAmount: line.taxAmount,
            lineTotal: line.lineTotal,
            visitProcedureId: line.visitProcedureId,
            treatmentPlanItemId: line.treatmentPlanItemId,
            sortOrder: line.sortOrder,
          })),
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'invoice',
        entityId: id,
        action: 'update',
        before: { total: existing.total },
        after: { total: computed.total },
        meta,
      });

      return this.loadSingleInvoiceInTx(tx, clinicId, id);
    });
  }

  async issueInvoice(
    clinicId: string,
    actorUserId: string,
    id: string,
    meta: RequestMetadata,
  ): Promise<InvoiceRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSingleInvoiceInTx(tx, clinicId, id);
      if (existing.status !== 'draft') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'Only draft invoices can be issued.',
          HttpStatus.CONFLICT,
        );
      }

      const now = new Date();
      await tx
        .update(invoices)
        .set({ status: 'issued', issuedAt: now, updatedAt: now })
        .where(and(eq(invoices.id, id), eq(invoices.clinicId, clinicId)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'invoice',
        entityId: id,
        action: 'update',
        before: { status: 'draft' },
        after: { status: 'issued' },
        meta,
      });

      return this.loadSingleInvoiceInTx(tx, clinicId, id);
    });
  }

  async voidInvoice(
    clinicId: string,
    actorUserId: string,
    id: string,
    input: VoidInvoiceInput,
    meta: RequestMetadata,
  ): Promise<InvoiceRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const existing = await this.loadSingleInvoiceInTx(tx, clinicId, id);
      if (existing.status === 'void') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'This invoice is already voided.',
          HttpStatus.CONFLICT,
        );
      }
      if (existing.amountPaid > 0) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'Reverse all recorded payments before voiding this invoice.',
          HttpStatus.CONFLICT,
        );
      }

      const now = new Date();
      await tx
        .update(invoices)
        .set({
          status: 'void',
          balanceDue: 0,
          voidedAt: now,
          voidReason: input.reason,
          voidedBy: actorUserId,
          updatedAt: now,
        })
        .where(and(eq(invoices.id, id), eq(invoices.clinicId, clinicId)));

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'invoice',
        entityId: id,
        action: 'update',
        before: { status: existing.status, total: existing.total },
        after: { status: 'void', voidReason: input.reason },
        meta,
      });

      return this.loadSingleInvoiceInTx(tx, clinicId, id);
    });
  }

  async recordPayment(
    clinicId: string,
    actorUserId: string,
    invoiceId: string,
    input: RecordPaymentInput,
    meta: RequestMetadata,
  ): Promise<{ payment: PaymentRecord; invoice: InvoiceRecord }> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      // Idempotency check first inside clinic-scoped transaction
      const [existingByKey] = await tx
        .select()
        .from(payments)
        .where(
          and(eq(payments.clinicId, clinicId), eq(payments.idempotencyKey, input.idempotencyKey)),
        )
        .limit(1);

      if (existingByKey) {
        if (
          existingByKey.invoiceId !== invoiceId ||
          existingByKey.kind !== 'payment' ||
          existingByKey.amount !== input.amount ||
          existingByKey.method !== input.method
        ) {
          throw new AppException(
            ERROR_CODES.IDEMPOTENCY_CONFLICT,
            'This idempotency key was already used for a different payment.',
            HttpStatus.CONFLICT,
          );
        }
        const hydratedInv = await this.loadSingleInvoiceInTx(tx, clinicId, invoiceId);
        const matched = hydratedInv.payments.find((p) => p.id === existingByKey.id);
        if (!matched) {
          throw new AppException(
            ERROR_CODES.INTERNAL_ERROR,
            'Unable to resolve idempotent payment.',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        return { payment: matched, invoice: hydratedInv };
      }

      const invoice = await this.loadSingleInvoiceInTx(tx, clinicId, invoiceId);
      if (invoice.status === 'void') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'Cannot record a payment on a voided invoice.',
          HttpStatus.CONFLICT,
        );
      }
      if (invoice.status === 'draft') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'Issue the draft invoice before recording a payment.',
          HttpStatus.CONFLICT,
        );
      }
      if (invoice.balanceDue <= 0) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'This invoice has already been paid in full.',
          HttpStatus.CONFLICT,
        );
      }

      const paymentAmount = assertMinorUnits(input.amount, 'paymentAmount');
      if (paymentAmount > invoice.balanceDue) {
        throw new AppException(
          ERROR_CODES.VALIDATION_ERROR,
          `Payment exceeds remaining balance due (${invoice.balanceDue}).`,
          HttpStatus.BAD_REQUEST,
        );
      }

      const receiptNumber = await this.nextReceiptNumberInTx(tx, clinicId);
      const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();

      const [insertedPayment] = await tx
        .insert(payments)
        .values({
          clinicId,
          invoiceId,
          patientId: invoice.patientId,
          receiptNumber,
          kind: 'payment',
          amount: paymentAmount,
          method: input.method,
          reference: input.reference ?? null,
          notes: input.notes ?? null,
          idempotencyKey: input.idempotencyKey,
          paidAt,
          recordedBy: actorUserId,
        })
        .returning();

      if (!insertedPayment) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not record payment.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.recomputeInvoiceBalancesInTx(tx, clinicId, invoiceId);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'payment',
        entityId: insertedPayment.id,
        action: 'create',
        after: {
          receiptNumber,
          invoiceId,
          amount: paymentAmount,
          method: input.method,
        },
        meta,
      });

      const updatedInvoice = await this.loadSingleInvoiceInTx(tx, clinicId, invoiceId);
      const recordedPayment = updatedInvoice.payments.find((p) => p.id === insertedPayment.id);
      if (!recordedPayment) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Failed to load recorded payment.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      return {
        payment: recordedPayment,
        invoice: updatedInvoice,
      };
    });
  }

  async reversePayment(
    clinicId: string,
    actorUserId: string,
    paymentId: string,
    input: ReversePaymentInput,
    meta: RequestMetadata,
  ): Promise<{ reversal: PaymentRecord; invoice: InvoiceRecord }> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existingByKey] = await tx
        .select()
        .from(payments)
        .where(
          and(eq(payments.clinicId, clinicId), eq(payments.idempotencyKey, input.idempotencyKey)),
        )
        .limit(1);

      if (existingByKey) {
        if (existingByKey.kind !== 'reversal' || existingByKey.reversedPaymentId !== paymentId) {
          throw new AppException(
            ERROR_CODES.IDEMPOTENCY_CONFLICT,
            'This idempotency key was already used for another operation.',
            HttpStatus.CONFLICT,
          );
        }
        const hydratedInv = await this.loadSingleInvoiceInTx(tx, clinicId, existingByKey.invoiceId);
        const matched = hydratedInv.payments.find((p) => p.id === existingByKey.id);
        if (!matched) {
          throw new AppException(
            ERROR_CODES.INTERNAL_ERROR,
            'Unable to resolve idempotent reversal.',
            HttpStatus.INTERNAL_SERVER_ERROR,
          );
        }
        return { reversal: matched, invoice: hydratedInv };
      }

      const [original] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.id, paymentId), eq(payments.clinicId, clinicId)))
        .limit(1);

      if (!original) {
        throw new AppException(ERROR_CODES.NOT_FOUND, 'Payment not found.', HttpStatus.NOT_FOUND);
      }
      if (original.kind !== 'payment') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'Cannot reverse a reversal entry.',
          HttpStatus.CONFLICT,
        );
      }

      const [alreadyReversed] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.clinicId, clinicId), eq(payments.reversedPaymentId, paymentId)))
        .limit(1);

      if (alreadyReversed) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'This payment has already been reversed.',
          HttpStatus.CONFLICT,
        );
      }

      const receiptNumber = await this.nextReceiptNumberInTx(tx, clinicId);
      const now = new Date();

      const [reversalRow] = await tx
        .insert(payments)
        .values({
          clinicId,
          invoiceId: original.invoiceId,
          patientId: original.patientId,
          receiptNumber,
          kind: 'reversal',
          reversedPaymentId: original.id,
          amount: -original.amount,
          method: original.method,
          reference: `Reversal of ${original.receiptNumber}`,
          notes: input.reason,
          idempotencyKey: input.idempotencyKey,
          paidAt: now,
          recordedBy: actorUserId,
        })
        .returning();

      if (!reversalRow) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not create reversal entry.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await this.recomputeInvoiceBalancesInTx(tx, clinicId, original.invoiceId);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'payment',
        entityId: reversalRow.id,
        action: 'create',
        before: { originalPaymentId: original.id, amount: original.amount },
        after: {
          receiptNumber,
          kind: 'reversal',
          amount: reversalRow.amount,
          reason: input.reason,
        },
        meta,
      });

      const updatedInvoice = await this.loadSingleInvoiceInTx(tx, clinicId, original.invoiceId);
      const mappedReversal = updatedInvoice.payments.find((p) => p.id === reversalRow.id);
      if (!mappedReversal) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Failed to load reversal receipt.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      return { reversal: mappedReversal, invoice: updatedInvoice };
    });
  }

  async createInstallmentPlan(
    clinicId: string,
    actorUserId: string,
    invoiceId: string,
    input: CreateInstallmentPlanInput,
    meta: RequestMetadata,
  ): Promise<InvoiceRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const invoice = await this.loadSingleInvoiceInTx(tx, clinicId, invoiceId);
      if (invoice.status === 'void') {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'Cannot add an installment schedule to a voided invoice.',
          HttpStatus.CONFLICT,
        );
      }
      if (invoice.installmentPlan) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          'An installment schedule already exists for this invoice.',
          HttpStatus.CONFLICT,
        );
      }
      if (invoice.total <= 0) {
        throw new AppException(
          ERROR_CODES.VALIDATION_ERROR,
          'Installment plan requires a positive invoice total.',
          HttpStatus.BAD_REQUEST,
        );
      }

      const amounts = allocateInstallments(invoice.total, input.count);
      const [planRow] = await tx
        .insert(installmentPlans)
        .values({
          clinicId,
          invoiceId,
          patientId: invoice.patientId,
          totalAmount: invoice.total,
          installmentCount: input.count,
          notes: input.notes ?? null,
          createdBy: actorUserId,
        })
        .returning();

      if (!planRow) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Failed to create installment plan.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      await tx.insert(installmentItems).values(
        amounts.map((amountDue, idx) => ({
          clinicId,
          planId: planRow.id,
          sequenceNo: idx + 1,
          dueDate: addDaysToYmd(input.firstDueDate, idx * input.intervalDays),
          amountDue,
          amountPaid: 0,
          status: 'pending' as const,
        })),
      );

      await this.reallocateInstallmentsInTx(tx, clinicId, invoiceId, invoice.amountPaid);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'installment_plan',
        entityId: planRow.id,
        action: 'create',
        after: { invoiceId, count: input.count, totalAmount: invoice.total },
        meta,
      });

      return this.loadSingleInvoiceInTx(tx, clinicId, invoiceId);
    });
  }

  async getDailyCashSummary(
    clinicId: string,
    dateParam?: string,
  ): Promise<DailyCashSummaryResponse> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const targetDate =
        dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : todayYmd();

      const dayStart = new Date(`${targetDate}T00:00:00.000Z`);
      const dayEnd = new Date(`${targetDate}T23:59:59.999Z`);

      const [clinicRow, dayPayments, closingRow] = await Promise.all([
        tx
          .select({ currency: clinics.currency })
          .from(clinics)
          .where(eq(clinics.id, clinicId))
          .limit(1),
        tx
          .select()
          .from(payments)
          .where(
            and(
              eq(payments.clinicId, clinicId),
              gte(payments.paidAt, dayStart),
              lte(payments.paidAt, dayEnd),
            ),
          ),
        tx
          .select({
            closing: dailyCashClosings,
            closedByName: users.name,
          })
          .from(dailyCashClosings)
          .leftJoin(users, eq(users.id, dailyCashClosings.closedBy))
          .where(
            and(
              eq(dailyCashClosings.clinicId, clinicId),
              eq(dailyCashClosings.closingDate, targetDate),
            ),
          )
          .limit(1),
      ]);

      let cashReceived = 0;
      let cashReversed = 0;
      let cardTotal = 0;
      let bankTransferTotal = 0;
      let mobileWalletTotal = 0;

      for (const p of dayPayments) {
        if (p.method === 'cash') {
          if (p.amount >= 0) cashReceived = addMoney(cashReceived, p.amount);
          else cashReversed = addMoney(cashReversed, Math.abs(p.amount));
        } else if (p.method === 'card') {
          cardTotal = addMoney(cardTotal, p.amount);
        } else if (p.method === 'bank_transfer') {
          bankTransferTotal = addMoney(bankTransferTotal, p.amount);
        } else if (p.method === 'mobile_wallet') {
          mobileWalletTotal = addMoney(mobileWalletTotal, p.amount);
        }
      }

      const expectedCash = subtractMoney(cashReceived, cashReversed);
      const netTotal = addMoney(expectedCash, cardTotal, bankTransferTotal, mobileWalletTotal);
      const matchedClosing = closingRow[0];

      return {
        date: targetDate,
        currency: clinicRow[0]?.currency ?? 'USD',
        cashReceived,
        cashReversed,
        expectedCash,
        cardTotal,
        bankTransferTotal,
        mobileWalletTotal,
        netTotal,
        paymentCount: dayPayments.length,
        closing: matchedClosing
          ? mapDailyClosing(matchedClosing.closing, matchedClosing.closedByName ?? null)
          : null,
      };
    });
  }

  async closeDailyCashRegister(
    clinicId: string,
    actorUserId: string,
    input: CloseCashRegisterInput,
    meta: RequestMetadata,
  ): Promise<DailyCashClosingRecord> {
    return this.dbService.withClinic(clinicId, async (tx) => {
      const [existing] = await tx
        .select({ id: dailyCashClosings.id })
        .from(dailyCashClosings)
        .where(
          and(
            eq(dailyCashClosings.clinicId, clinicId),
            eq(dailyCashClosings.closingDate, input.date),
          ),
        )
        .limit(1);

      if (existing) {
        throw new AppException(
          ERROR_CODES.CONFLICT,
          `Cash register for ${input.date} has already been closed.`,
          HttpStatus.CONFLICT,
        );
      }

      const dayStart = new Date(`${input.date}T00:00:00.000Z`);
      const dayEnd = new Date(`${input.date}T23:59:59.999Z`);
      const dayPayments = await tx
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.clinicId, clinicId),
            gte(payments.paidAt, dayStart),
            lte(payments.paidAt, dayEnd),
          ),
        );

      let cashReceived = 0;
      let cashReversed = 0;
      let cardTotal = 0;
      let bankTransferTotal = 0;
      let mobileWalletTotal = 0;

      for (const p of dayPayments) {
        if (p.method === 'cash') {
          if (p.amount >= 0) cashReceived = addMoney(cashReceived, p.amount);
          else cashReversed = addMoney(cashReversed, Math.abs(p.amount));
        } else if (p.method === 'card') {
          cardTotal = addMoney(cardTotal, p.amount);
        } else if (p.method === 'bank_transfer') {
          bankTransferTotal = addMoney(bankTransferTotal, p.amount);
        } else if (p.method === 'mobile_wallet') {
          mobileWalletTotal = addMoney(mobileWalletTotal, p.amount);
        }
      }

      const expectedCash = subtractMoney(cashReceived, cashReversed);
      const countedCash = assertMinorUnits(input.countedCash, 'countedCash');
      const variance = subtractMoney(countedCash, expectedCash);

      const [created] = await tx
        .insert(dailyCashClosings)
        .values({
          clinicId,
          closingDate: input.date,
          expectedCash,
          countedCash,
          variance,
          cashReceived,
          cashReversed,
          cardTotal,
          bankTransferTotal,
          mobileWalletTotal,
          notes: input.notes ?? null,
          closedBy: actorUserId,
          closedAt: new Date(),
        })
        .returning();

      if (!created) {
        throw new AppException(
          ERROR_CODES.INTERNAL_ERROR,
          'Could not save daily cash closing.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const [actor] = await tx
        .select({ name: users.name })
        .from(users)
        .where(eq(users.id, actorUserId))
        .limit(1);

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'daily_cash_closing',
        entityId: created.id,
        action: 'create',
        after: {
          closingDate: input.date,
          expectedCash,
          countedCash,
          variance,
        },
        meta,
      });

      return mapDailyClosing(created, actor?.name ?? null);
    });
  }

  private async enforcePriceEditPermissionInTx(
    tx: AppDatabase,
    clinicId: string,
    role: UserRole,
    items: InvoiceItemInput[],
    invoiceDiscount: number,
  ): Promise<void> {
    if (hasPermission(role, 'billing:edit_prices')) return;

    if (invoiceDiscount > 0) {
      throw new AppException(
        ERROR_CODES.FORBIDDEN,
        'Only clinic owners or dentists may apply custom discounts or edit procedure fees.',
        HttpStatus.FORBIDDEN,
      );
    }

    for (const item of items) {
      if ((item.discount ?? 0) > 0) {
        throw new AppException(
          ERROR_CODES.FORBIDDEN,
          'Only clinic owners or dentists may apply line-item discounts.',
          HttpStatus.FORBIDDEN,
        );
      }

      if (item.visitProcedureId) {
        const [vp] = await tx
          .select({ unitPrice: visitProcedures.unitPrice })
          .from(visitProcedures)
          .where(
            and(
              eq(visitProcedures.id, item.visitProcedureId),
              eq(visitProcedures.clinicId, clinicId),
            ),
          )
          .limit(1);
        if (vp && vp.unitPrice !== item.unitPrice) {
          throw new AppException(
            ERROR_CODES.FORBIDDEN,
            'Editing procedure prices requires the billing:edit_prices permission.',
            HttpStatus.FORBIDDEN,
          );
        }
      } else if (item.treatmentPlanItemId) {
        const [tpi] = await tx
          .select({ unitPrice: treatmentPlanItems.unitPrice })
          .from(treatmentPlanItems)
          .where(
            and(
              eq(treatmentPlanItems.id, item.treatmentPlanItemId),
              eq(treatmentPlanItems.clinicId, clinicId),
            ),
          )
          .limit(1);
        if (tpi && tpi.unitPrice !== item.unitPrice) {
          throw new AppException(
            ERROR_CODES.FORBIDDEN,
            'Editing treatment plan prices requires the billing:edit_prices permission.',
            HttpStatus.FORBIDDEN,
          );
        }
      } else if (item.procedureId) {
        const [proc] = await tx
          .select({ defaultPrice: proceduresCatalog.defaultPrice })
          .from(proceduresCatalog)
          .where(
            and(
              eq(proceduresCatalog.id, item.procedureId),
              eq(proceduresCatalog.clinicId, clinicId),
            ),
          )
          .limit(1);
        if (proc && proc.defaultPrice !== item.unitPrice) {
          throw new AppException(
            ERROR_CODES.FORBIDDEN,
            'Overriding standard catalog fees requires the billing:edit_prices permission.',
            HttpStatus.FORBIDDEN,
          );
        }
      } else {
        throw new AppException(
          ERROR_CODES.FORBIDDEN,
          'Creating custom ad-hoc fee items requires the billing:edit_prices permission.',
          HttpStatus.FORBIDDEN,
        );
      }
    }
  }

  private async recomputeInvoiceBalancesInTx(
    tx: AppDatabase,
    clinicId: string,
    invoiceId: string,
  ): Promise<void> {
    const [inv] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, invoiceId), eq(invoices.clinicId, clinicId)))
      .limit(1);

    if (!inv || inv.status === 'void' || inv.status === 'draft') return;

    const [payAgg] = await tx
      .select({ netPaid: sql<number>`coalesce(sum(${payments.amount}), 0)::int` })
      .from(payments)
      .where(and(eq(payments.clinicId, clinicId), eq(payments.invoiceId, invoiceId)));

    const amountPaid = Math.max(0, payAgg?.netPaid ?? 0);
    const balanceDue = Math.max(0, subtractMoney(inv.total, amountPaid));
    let nextStatus: InvoiceStatus = 'issued';
    if (balanceDue === 0 && inv.total > 0) {
      nextStatus = 'paid';
    } else if (amountPaid > 0) {
      nextStatus = 'partially_paid';
    }

    await tx
      .update(invoices)
      .set({
        amountPaid,
        balanceDue,
        status: nextStatus,
        updatedAt: new Date(),
      })
      .where(and(eq(invoices.id, invoiceId), eq(invoices.clinicId, clinicId)));

    await this.reallocateInstallmentsInTx(tx, clinicId, invoiceId, amountPaid);
  }

  private async reallocateInstallmentsInTx(
    tx: AppDatabase,
    clinicId: string,
    invoiceId: string,
    totalPaid: number,
  ): Promise<void> {
    const [plan] = await tx
      .select()
      .from(installmentPlans)
      .where(
        and(eq(installmentPlans.clinicId, clinicId), eq(installmentPlans.invoiceId, invoiceId)),
      )
      .limit(1);

    if (!plan) return;

    const items = await tx
      .select()
      .from(installmentItems)
      .where(and(eq(installmentItems.clinicId, clinicId), eq(installmentItems.planId, plan.id)))
      .orderBy(asc(installmentItems.sequenceNo));

    let remaining = Math.max(0, totalPaid);
    const today = todayYmd();
    const now = new Date();

    for (const item of items) {
      const allocated = Math.min(item.amountDue, remaining);
      remaining = subtractMoney(remaining, allocated);
      const nextStatus = computeInstallmentItemStatus(
        item.amountDue,
        allocated,
        item.dueDate,
        today,
      );

      await tx
        .update(installmentItems)
        .set({
          amountPaid: allocated,
          status: nextStatus,
          paidAt: nextStatus === 'paid' ? (item.paidAt ?? now) : null,
          updatedAt: now,
        })
        .where(and(eq(installmentItems.id, item.id), eq(installmentItems.clinicId, clinicId)));
    }
  }

  private async nextInvoiceNumberInTx(tx: AppDatabase, clinicId: string): Promise<string> {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`inv:${clinicId}`}))`);
    const [row] = await tx
      .select({
        maxSeq: sql<number>`coalesce(max(NULLIF(regexp_replace(${invoices.invoiceNumber}, '[^0-9]', '', 'g'), '')::int), 1000)::int`,
      })
      .from(invoices)
      .where(eq(invoices.clinicId, clinicId));

    const next = (row?.maxSeq ?? 1000) + 1;
    return `INV-${next}`;
  }

  private async nextReceiptNumberInTx(tx: AppDatabase, clinicId: string): Promise<string> {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`rcp:${clinicId}`}))`);
    const [row] = await tx
      .select({
        maxSeq: sql<number>`coalesce(max(NULLIF(regexp_replace(${payments.receiptNumber}, '[^0-9]', '', 'g'), '')::int), 1000)::int`,
      })
      .from(payments)
      .where(eq(payments.clinicId, clinicId));

    const next = (row?.maxSeq ?? 1000) + 1;
    return `RCP-${next}`;
  }

  private async loadSingleInvoiceInTx(
    tx: AppDatabase,
    clinicId: string,
    id: string,
  ): Promise<InvoiceRecord> {
    const [row] = await tx
      .select()
      .from(invoices)
      .where(and(eq(invoices.id, id), eq(invoices.clinicId, clinicId)))
      .limit(1);

    if (!row) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Invoice not found.', HttpStatus.NOT_FOUND);
    }

    const hydrated = await this.hydrateInvoicesInTx(tx, clinicId, [row]);
    const record = hydrated[0];
    if (!record) {
      throw new AppException(ERROR_CODES.NOT_FOUND, 'Invoice not found.', HttpStatus.NOT_FOUND);
    }
    return record;
  }

  private async hydrateInvoicesInTx(
    tx: AppDatabase,
    clinicId: string,
    rows: InvoiceRow[],
  ): Promise<InvoiceRecord[]> {
    if (rows.length === 0) return [];

    const invoiceIds = rows.map((r) => r.id);
    const patientIds = [...new Set(rows.map((r) => r.patientId))];

    const [patientRows, itemRows, paymentRows, planRows] = await Promise.all([
      tx
        .select({
          id: patients.id,
          name: patients.name,
          chartNumber: patients.chartNumber,
          phone: patients.phone,
        })
        .from(patients)
        .where(and(eq(patients.clinicId, clinicId), inArray(patients.id, patientIds))),
      tx
        .select()
        .from(invoiceItems)
        .where(
          and(eq(invoiceItems.clinicId, clinicId), inArray(invoiceItems.invoiceId, invoiceIds)),
        )
        .orderBy(asc(invoiceItems.sortOrder)),
      tx
        .select()
        .from(payments)
        .where(and(eq(payments.clinicId, clinicId), inArray(payments.invoiceId, invoiceIds)))
        .orderBy(asc(payments.paidAt), asc(payments.createdAt)),
      tx
        .select()
        .from(installmentPlans)
        .where(
          and(
            eq(installmentPlans.clinicId, clinicId),
            inArray(installmentPlans.invoiceId, invoiceIds),
          ),
        ),
    ]);

    const planIds = planRows.map((p) => p.id);
    const planItemRows =
      planIds.length > 0
        ? await tx
            .select()
            .from(installmentItems)
            .where(
              and(
                eq(installmentItems.clinicId, clinicId),
                inArray(installmentItems.planId, planIds),
              ),
            )
            .orderBy(asc(installmentItems.sequenceNo))
        : [];

    const userIds = new Set<string>();
    for (const p of paymentRows) {
      if (p.recordedBy) userIds.add(p.recordedBy);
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

    const patientMap = new Map(patientRows.map((p) => [p.id, p]));
    const itemsByInv = new Map<string, InvoiceItemRow[]>();
    for (const item of itemRows) {
      const list = itemsByInv.get(item.invoiceId) ?? [];
      list.push(item);
      itemsByInv.set(item.invoiceId, list);
    }

    const reversedPaymentIds = new Set<string>();
    for (const p of paymentRows) {
      if (p.reversedPaymentId) reversedPaymentIds.add(p.reversedPaymentId);
    }
    const paymentsByInv = new Map<string, PaymentRecord[]>();
    for (const p of paymentRows) {
      const list = paymentsByInv.get(p.invoiceId) ?? [];
      list.push(mapPayment(p, userMap, reversedPaymentIds));
      paymentsByInv.set(p.invoiceId, list);
    }

    const planItemsByPlan = new Map<string, InstallmentItemRow[]>();
    for (const pi of planItemRows) {
      const list = planItemsByPlan.get(pi.planId) ?? [];
      list.push(pi);
      planItemsByPlan.set(pi.planId, list);
    }

    const currentToday = todayYmd();
    const planByInv = new Map<string, InstallmentPlanRecord>();
    for (const plan of planRows) {
      planByInv.set(
        plan.invoiceId,
        mapInstallmentPlan(plan, planItemsByPlan.get(plan.id) ?? [], currentToday),
      );
    }

    return rows.map((inv): InvoiceRecord => {
      const patient = patientMap.get(inv.patientId);
      const isOverdue =
        (inv.status === 'issued' || inv.status === 'partially_paid') &&
        inv.balanceDue > 0 &&
        inv.dueDate !== null &&
        inv.dueDate < currentToday;

      return {
        id: inv.id,
        clinicId: inv.clinicId,
        patientId: inv.patientId,
        patientName: patient?.name ?? null,
        patientChartNumber: patient?.chartNumber ?? null,
        patientPhone: patient?.phone ?? null,
        visitId: inv.visitId,
        treatmentPlanId: inv.treatmentPlanId,
        invoiceNumber: inv.invoiceNumber,
        status: inv.status,
        currency: inv.currency,
        subtotal: inv.subtotal,
        discountTotal: inv.discountTotal,
        taxTotal: inv.taxTotal,
        total: inv.total,
        amountPaid: inv.amountPaid,
        balanceDue: inv.balanceDue,
        isOverdue,
        dueDate: inv.dueDate,
        issuedAt: inv.issuedAt ? inv.issuedAt.toISOString() : null,
        voidedAt: inv.voidedAt ? inv.voidedAt.toISOString() : null,
        voidReason: inv.voidReason,
        notes: inv.notes,
        items: (itemsByInv.get(inv.id) ?? []).map(mapInvoiceItem),
        payments: paymentsByInv.get(inv.id) ?? [],
        installmentPlan: planByInv.get(inv.id) ?? null,
        createdAt: inv.createdAt.toISOString(),
        updatedAt: inv.updatedAt.toISOString(),
      };
    });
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
}
