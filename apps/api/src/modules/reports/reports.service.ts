import { Injectable } from '@nestjs/common';
import {
  addMoney,
  EXPENSE_CATEGORY_LABELS,
  hasPermission,
  PAYMENT_METHOD_LABELS,
  subtractMoney,
  type AppointmentStatusCountRow,
  type CashFlowPoint,
  type ClinicNotificationItem,
  type ClinicNotificationsDto,
  type ClinicalReportDto,
  type ClinicSettings,
  type CommonProcedureRow,
  type DashboardSnapshotDto,
  type DentistAppointmentStatsRow,
  type DentistRevenueRow,
  type ExpenseCategory,
  type ExpenseCategorySummaryRow,
  type ExpenseVendorSummaryRow,
  type FinancialReportDto,
  type PatientSourceRow,
  type PaymentMethod,
  type PaymentMethodSummaryRow,
  type ProcedureRevenueRow,
  type ReceivablesAgingBucket,
  type ReceivablesAgingBucketKey,
  type ReceivablesDebtorRow,
  type ReportDatePreset,
  type ReportExportQueryInput,
  type ReportPeriodSummary,
  type ReportsFilterInput,
  type UserRole,
  type Weekday,
} from '@dental-crm/shared';
import { and, desc, eq, gt, gte, inArray, isNull, lte, ne, type SQL } from 'drizzle-orm';
import type { RequestMetadata } from '../../common/auth/types';
import { DbService, type AppDatabase } from '../../db/db.service';
import {
  appointments,
  clinics,
  expenses,
  invoiceItems,
  invoices,
  patients,
  payments,
  treatmentPlans,
  users,
  visitProcedures,
  visits,
} from '../../db/schema';
import { AuditService } from '../audit/audit.service';
import { OperationsService } from '../operations/operations.service';

const WEEKDAY_INDEX_MAP: readonly Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function todayYmd(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseYmdUtc(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function formatYmdUtc(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function addDaysYmd(ymd: string, days: number): string {
  const d = new Date(`${ymd}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return formatYmdUtc(d);
}

function diffDaysInclusive(fromYmd: string, toYmd: string): number {
  const ms = parseYmdUtc(toYmd).getTime() - parseYmdUtc(fromYmd).getTime();
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

function startOfRangeTs(ymd: string): Date {
  return new Date(`${ymd}T00:00:00.000Z`);
}

function endOfRangeTs(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999Z`);
}

function roundPct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return '';
  let str = String(value);
  // Mitigate spreadsheet formula injection when exporting user-supplied text.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(
  headers: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null | undefined>>,
): string {
  const lines = [headers.map((h) => escapeCsvCell(h)).join(',')];
  for (const row of rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell)).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

function parseHhMmToMin(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  return Number(hStr) * 60 + Number(mStr);
}

function resolvePeriodDates(filter: ReportsFilterInput, currency: string): ReportPeriodSummary {
  const today = todayYmd();
  const base = parseYmdUtc(today);
  const preset: ReportDatePreset = filter.preset ?? 'month';

  let dateFrom: string;
  let dateTo: string;

  if (filter.dateFrom && filter.dateTo) {
    dateFrom = filter.dateFrom;
    dateTo = filter.dateTo;
  } else if (preset === 'today') {
    dateFrom = today;
    dateTo = today;
  } else if (preset === 'week') {
    const dow = base.getUTCDay(); // 0=Sun..6=Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    dateFrom = addDaysYmd(today, mondayOffset);
    dateTo = addDaysYmd(dateFrom, 6);
  } else if (preset === 'quarter') {
    const month = base.getUTCMonth();
    const qStartMonth = Math.floor(month / 3) * 3;
    const qStart = new Date(Date.UTC(base.getUTCFullYear(), qStartMonth, 1));
    const qEnd = new Date(Date.UTC(base.getUTCFullYear(), qStartMonth + 3, 0));
    dateFrom = formatYmdUtc(qStart);
    dateTo = formatYmdUtc(qEnd);
  } else if (preset === 'year') {
    const year = base.getUTCFullYear();
    dateFrom = `${year}-01-01`;
    dateTo = `${year}-12-31`;
  } else if (preset === 'custom') {
    dateFrom = filter.dateFrom ?? addDaysYmd(today, -29);
    dateTo = filter.dateTo ?? today;
  } else {
    // 'month'
    const year = base.getUTCFullYear();
    const month = base.getUTCMonth();
    dateFrom = formatYmdUtc(new Date(Date.UTC(year, month, 1)));
    dateTo = formatYmdUtc(new Date(Date.UTC(year, month + 1, 0)));
  }

  let previousDateFrom: string;
  let previousDateTo: string;
  if (preset === 'month' && !filter.dateFrom && !filter.dateTo) {
    const year = base.getUTCFullYear();
    const month = base.getUTCMonth();
    previousDateFrom = formatYmdUtc(new Date(Date.UTC(year, month - 1, 1)));
    previousDateTo = formatYmdUtc(new Date(Date.UTC(year, month, 0)));
  } else {
    const span = diffDaysInclusive(dateFrom, dateTo);
    previousDateTo = addDaysYmd(dateFrom, -1);
    previousDateFrom = addDaysYmd(previousDateTo, -(span - 1));
  }

  const spanDays = diffDaysInclusive(dateFrom, dateTo);
  const groupBy = filter.groupBy ?? (spanDays > 45 ? 'month' : 'day');

  return {
    preset,
    dateFrom,
    dateTo,
    previousDateFrom,
    previousDateTo,
    groupBy,
    currency,
    dentistId: filter.dentistId ?? null,
  };
}

function generateTimeBuckets(
  dateFrom: string,
  dateTo: string,
  groupBy: 'day' | 'month',
): Array<{ bucket: string; label: string }> {
  const result: Array<{ bucket: string; label: string }> = [];
  if (groupBy === 'month') {
    const start = parseYmdUtc(`${dateFrom.slice(0, 7)}-01`);
    const end = parseYmdUtc(`${dateTo.slice(0, 7)}-01`);
    const cursor = new Date(start.getTime());
    while (cursor <= end && result.length < 36) {
      const ym = formatYmdUtc(cursor).slice(0, 7);
      const label = cursor.toLocaleDateString('en-US', {
        month: 'short',
        year: '2-digit',
        timeZone: 'UTC',
      });
      result.push({ bucket: ym, label });
      cursor.setUTCMonth(cursor.getUTCMonth() + 1);
    }
    return result;
  }

  let cursor = dateFrom;
  while (cursor <= dateTo && result.length < 90) {
    const d = parseYmdUtc(cursor);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    result.push({ bucket: cursor, label });
    cursor = addDaysYmd(cursor, 1);
  }
  return result;
}

function computeAvailableMinutes(
  settings: ClinicSettings,
  dateFrom: string,
  dateTo: string,
  dentistFiltered: boolean,
): number {
  const chairsCount = dentistFiltered ? 1 : Math.max(1, settings.chairs?.length ?? 1);
  const workingHours = settings.workingHours;
  let totalMinutes = 0;
  let cursor = dateFrom;
  let guard = 0;

  while (cursor <= dateTo && guard < 370) {
    guard += 1;
    const dow = WEEKDAY_INDEX_MAP[parseYmdUtc(cursor).getUTCDay()] ?? 'mon';
    if (workingHours && workingHours[dow]) {
      const dayCfg = workingHours[dow];
      if (!dayCfg.closed) {
        const diff = parseHhMmToMin(dayCfg.close) - parseHhMmToMin(dayCfg.open);
        if (diff > 0) totalMinutes += diff;
      }
    } else if (dow !== 'sun') {
      // Standard 8h clinic day when clinic has not customized workingHours
      totalMinutes += 480;
    }
    cursor = addDaysYmd(cursor, 1);
  }

  return totalMinutes * chairsCount;
}

function agingBucketForDays(daysPastDue: number): ReceivablesAgingBucketKey {
  if (daysPastDue <= 30) return 'current';
  if (daysPastDue <= 60) return 'days31_60';
  if (daysPastDue <= 90) return 'days61_90';
  return 'days90Plus';
}

const AGING_BUCKET_LABELS: Record<ReceivablesAgingBucketKey, string> = {
  current: '0–30 days',
  days31_60: '31–60 days',
  days61_90: '61–90 days',
  days90Plus: '90+ days',
};

@Injectable()
export class ReportsService {
  constructor(
    private readonly dbService: DbService,
    private readonly auditService: AuditService,
    private readonly operationsService: OperationsService,
  ) {}

  private async getClinicMeta(
    tx: AppDatabase,
    clinicId: string,
  ): Promise<{ currency: string; settings: ClinicSettings }> {
    const [clinic] = await tx
      .select({ currency: clinics.currency, settings: clinics.settings })
      .from(clinics)
      .where(eq(clinics.id, clinicId))
      .limit(1);

    return {
      currency: clinic?.currency ?? 'USD',
      settings: (clinic?.settings ?? {}) as ClinicSettings,
    };
  }

  private async computeFinancialReportInTx(
    tx: AppDatabase,
    clinicId: string,
    filter: ReportsFilterInput,
  ): Promise<FinancialReportDto> {
    const meta = await this.getClinicMeta(tx, clinicId);
    const period = resolvePeriodDates(filter, meta.currency);
    const rangeStart = startOfRangeTs(period.dateFrom);
    const rangeEnd = endOfRangeTs(period.dateTo);
    const prevStart = startOfRangeTs(period.previousDateFrom);
    const prevEnd = endOfRangeTs(period.previousDateTo);
    const today = todayYmd();

    // Load active non-draft, non-void invoices for billing metrics, optionally filtered by dentist
    const invoiceRows = await tx
      .select({
        id: invoices.id,
        patientId: invoices.patientId,
        invoiceNumber: invoices.invoiceNumber,
        status: invoices.status,
        total: invoices.total,
        amountPaid: invoices.amountPaid,
        balanceDue: invoices.balanceDue,
        dueDate: invoices.dueDate,
        issuedAt: invoices.issuedAt,
        createdAt: invoices.createdAt,
        visitId: invoices.visitId,
        treatmentPlanId: invoices.treatmentPlanId,
        visitDentistId: visits.dentistId,
        planDentistId: treatmentPlans.dentistId,
        patientName: patients.name,
        chartNumber: patients.chartNumber,
      })
      .from(invoices)
      .leftJoin(visits, and(eq(visits.id, invoices.visitId), eq(visits.clinicId, clinicId)))
      .leftJoin(
        treatmentPlans,
        and(eq(treatmentPlans.id, invoices.treatmentPlanId), eq(treatmentPlans.clinicId, clinicId)),
      )
      .innerJoin(
        patients,
        and(eq(patients.id, invoices.patientId), eq(patients.clinicId, clinicId)),
      )
      .where(
        and(
          eq(invoices.clinicId, clinicId),
          ne(invoices.status, 'draft'),
          ne(invoices.status, 'void'),
        ),
      );

    const dentistUsers = await tx
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(eq(users.clinicId, clinicId));
    const userNameMap = new Map<string, string>(dentistUsers.map((u) => [u.id, u.name]));

    const resolveInvoiceDentistId = (row: (typeof invoiceRows)[number]): string | null =>
      row.visitDentistId ?? row.planDentistId ?? null;

    const scopedInvoices = period.dentistId
      ? invoiceRows.filter((inv) => resolveInvoiceDentistId(inv) === period.dentistId)
      : invoiceRows;
    const scopedInvoiceIds = new Set(scopedInvoices.map((i) => i.id));
    const invoiceDentistMap = new Map<string, string | null>(
      scopedInvoices.map((i) => [i.id, resolveInvoiceDentistId(i)]),
    );

    // Filter invoices created/issued in selected period
    const periodInvoices = scopedInvoices.filter((inv) => {
      const effectiveAt = inv.issuedAt ?? inv.createdAt;
      return effectiveAt >= rangeStart && effectiveAt <= rangeEnd;
    });

    let billedTotal = 0;
    for (const inv of periodInvoices) {
      billedTotal = addMoney(billedTotal, inv.total);
    }

    // Payments within current & previous periods
    const paymentRows = await tx
      .select({
        id: payments.id,
        invoiceId: payments.invoiceId,
        amount: payments.amount,
        method: payments.method,
        paidAt: payments.paidAt,
      })
      .from(payments)
      .where(
        and(
          eq(payments.clinicId, clinicId),
          gte(payments.paidAt, prevStart),
          lte(payments.paidAt, rangeEnd),
        ),
      );

    const filteredPayments = period.dentistId
      ? paymentRows.filter((p) => scopedInvoiceIds.has(p.invoiceId))
      : paymentRows;

    let collectedTotal = 0;
    let previousCollectedTotal = 0;
    const methodAgg = new Map<PaymentMethod, { netAmount: number; transactionCount: number }>();

    const periodPayments = filteredPayments.filter(
      (p) => p.paidAt >= rangeStart && p.paidAt <= rangeEnd,
    );
    const prevPayments = filteredPayments.filter(
      (p) => p.paidAt >= prevStart && p.paidAt <= prevEnd,
    );

    for (const p of periodPayments) {
      collectedTotal += p.amount;
      const prev = methodAgg.get(p.method) ?? {
        netAmount: 0,
        transactionCount: 0,
      };
      prev.netAmount += p.amount;
      prev.transactionCount += 1;
      methodAgg.set(p.method, prev);
    }
    for (const p of prevPayments) {
      previousCollectedTotal += p.amount;
    }

    // Expenses are clinic-wide; when filtered by single dentist, omit clinic overhead to avoid distortion
    let expensesTotal = 0;
    let previousExpensesTotal = 0;
    const expenseByCategoryMap = new Map<ExpenseCategory, { amount: number; count: number }>();
    const expenseByVendorMap = new Map<string, { amount: number; count: number }>();
    let currentPeriodExpenses: Array<{ expenseDate: string; amount: number }> = [];

    if (!period.dentistId) {
      const expRows = await tx
        .select({
          category: expenses.category,
          amount: expenses.amount,
          expenseDate: expenses.expenseDate,
          vendorName: expenses.vendorName,
        })
        .from(expenses)
        .where(
          and(
            eq(expenses.clinicId, clinicId),
            isNull(expenses.deletedAt),
            gte(expenses.expenseDate, period.previousDateFrom),
            lte(expenses.expenseDate, period.dateTo),
          ),
        );

      currentPeriodExpenses = expRows
        .filter((e) => e.expenseDate >= period.dateFrom && e.expenseDate <= period.dateTo)
        .map((e) => ({ expenseDate: e.expenseDate, amount: e.amount }));

      for (const e of expRows) {
        if (e.expenseDate >= period.dateFrom && e.expenseDate <= period.dateTo) {
          expensesTotal = addMoney(expensesTotal, e.amount);
          const catAgg = expenseByCategoryMap.get(e.category) ?? {
            amount: 0,
            count: 0,
          };
          catAgg.amount = addMoney(catAgg.amount, e.amount);
          catAgg.count += 1;
          expenseByCategoryMap.set(e.category, catAgg);

          const vendorKey = e.vendorName?.trim() || 'Unspecified vendor';
          const vAgg = expenseByVendorMap.get(vendorKey) ?? {
            amount: 0,
            count: 0,
          };
          vAgg.amount = addMoney(vAgg.amount, e.amount);
          vAgg.count += 1;
          expenseByVendorMap.set(vendorKey, vAgg);
        } else if (
          e.expenseDate >= period.previousDateFrom &&
          e.expenseDate <= period.previousDateTo
        ) {
          previousExpensesTotal = addMoney(previousExpensesTotal, e.amount);
        }
      }
    }

    // Cash flow time series
    const buckets = generateTimeBuckets(period.dateFrom, period.dateTo, period.groupBy);
    const bucketMap = new Map<string, CashFlowPoint>(
      buckets.map((b) => [
        b.bucket,
        {
          bucket: b.bucket,
          label: b.label,
          billed: 0,
          collected: 0,
          expenses: 0,
          net: 0,
        },
      ]),
    );

    const bucketKeyForDate = (ymd: string): string =>
      period.groupBy === 'month' ? ymd.slice(0, 7) : ymd;

    for (const inv of periodInvoices) {
      const ymd = (inv.issuedAt ?? inv.createdAt).toISOString().slice(0, 10);
      const entry = bucketMap.get(bucketKeyForDate(ymd));
      if (entry) entry.billed = addMoney(entry.billed, inv.total);
    }
    for (const p of periodPayments) {
      const ymd = p.paidAt.toISOString().slice(0, 10);
      const entry = bucketMap.get(bucketKeyForDate(ymd));
      if (entry) entry.collected += p.amount;
    }
    for (const e of currentPeriodExpenses) {
      const entry = bucketMap.get(bucketKeyForDate(e.expenseDate));
      if (entry) entry.expenses = addMoney(entry.expenses, e.amount);
    }

    const cashFlowSeries = buckets.map((b) => {
      const point = bucketMap.get(b.bucket) ?? {
        bucket: b.bucket,
        label: b.label,
        billed: 0,
        collected: 0,
        expenses: 0,
        net: 0,
      };
      point.net = subtractMoney(point.collected, point.expenses);
      return point;
    });

    // Revenue by dentist
    const dentistAgg = new Map<
      string,
      {
        dentistId: string | null;
        dentistName: string;
        visitIds: Set<string>;
        invoiceCount: number;
        billed: number;
        collected: number;
      }
    >();

    const ensureDentistAgg = (dId: string | null) => {
      const key = dId ?? '__unassigned__';
      let item = dentistAgg.get(key);
      if (!item) {
        item = {
          dentistId: dId,
          dentistName: dId ? (userNameMap.get(dId) ?? 'Dentist') : 'Unassigned / Clinic',
          visitIds: new Set<string>(),
          invoiceCount: 0,
          billed: 0,
          collected: 0,
        };
        dentistAgg.set(key, item);
      }
      return item;
    };

    for (const inv of periodInvoices) {
      const agg = ensureDentistAgg(resolveInvoiceDentistId(inv));
      agg.invoiceCount += 1;
      agg.billed = addMoney(agg.billed, inv.total);
      if (inv.visitId) agg.visitIds.add(inv.visitId);
    }
    for (const p of periodPayments) {
      const dId = invoiceDentistMap.get(p.invoiceId) ?? null;
      const agg = ensureDentistAgg(dId);
      agg.collected += p.amount;
    }

    const revenueByDentist: DentistRevenueRow[] = Array.from(dentistAgg.values())
      .map((d) => ({
        dentistId: d.dentistId,
        dentistName: d.dentistName,
        visitCount: d.visitIds.size,
        invoiceCount: d.invoiceCount,
        billed: d.billed,
        collected: d.collected,
      }))
      .sort((a, b) => b.billed - a.billed || b.collected - a.collected);

    // Revenue by procedure (from invoice_items of period invoices)
    const periodInvoiceIds = periodInvoices.map((i) => i.id);
    const procAgg = new Map<string, ProcedureRevenueRow>();
    if (periodInvoiceIds.length > 0) {
      const itemRows = await tx
        .select({
          procedureCode: invoiceItems.procedureCode,
          description: invoiceItems.description,
          qty: invoiceItems.qty,
          lineTotal: invoiceItems.lineTotal,
        })
        .from(invoiceItems)
        .where(
          and(
            eq(invoiceItems.clinicId, clinicId),
            inArray(invoiceItems.invoiceId, periodInvoiceIds),
          ),
        );

      for (const item of itemRows) {
        const code = item.procedureCode?.trim() || 'CUSTOM';
        const key = `${code}::${item.description}`;
        const existing = procAgg.get(key) ?? {
          procedureCode: code,
          procedureName: item.description,
          count: 0,
          billed: 0,
        };
        existing.count += item.qty;
        existing.billed = addMoney(existing.billed, item.lineTotal);
        procAgg.set(key, existing);
      }
    }

    const revenueByProcedure = Array.from(procAgg.values())
      .sort((a, b) => b.billed - a.billed)
      .slice(0, 12);

    // Current receivables aging across all open invoices
    const openInvoices = scopedInvoices.filter((inv) => inv.balanceDue > 0);
    const agingCounts: Record<ReceivablesAgingBucketKey, { count: number; amount: number }> = {
      current: { count: 0, amount: 0 },
      days31_60: { count: 0, amount: 0 },
      days61_90: { count: 0, amount: 0 },
      days90Plus: { count: 0, amount: 0 },
    };

    let outstandingTotal = 0;
    let overdueTotal = 0;
    const debtors: ReceivablesDebtorRow[] = [];

    for (const inv of openInvoices) {
      const refYmd = inv.dueDate ?? (inv.issuedAt ?? inv.createdAt).toISOString().slice(0, 10);
      const rawDaysPastDue = Math.round(
        (parseYmdUtc(today).getTime() - parseYmdUtc(refYmd).getTime()) / 86_400_000,
      );
      const daysPastDue = Math.max(0, rawDaysPastDue);
      const bucket = agingBucketForDays(daysPastDue);

      agingCounts[bucket].count += 1;
      agingCounts[bucket].amount = addMoney(agingCounts[bucket].amount, inv.balanceDue);
      outstandingTotal = addMoney(outstandingTotal, inv.balanceDue);
      if (inv.dueDate && inv.dueDate < today) {
        overdueTotal = addMoney(overdueTotal, inv.balanceDue);
      }

      debtors.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        patientId: inv.patientId,
        patientName: inv.patientName,
        chartNumber: inv.chartNumber,
        dueDate: inv.dueDate,
        daysPastDue,
        bucket,
        balanceDue: inv.balanceDue,
      });
    }

    debtors.sort((a, b) => b.daysPastDue - a.daysPastDue || b.balanceDue - a.balanceDue);

    const agingBuckets: ReceivablesAgingBucket[] = (
      ['current', 'days31_60', 'days61_90', 'days90Plus'] as const
    ).map((key) => ({
      bucket: key,
      label: AGING_BUCKET_LABELS[key],
      count: agingCounts[key].count,
      amount: agingCounts[key].amount,
    }));

    const collectedChangePct =
      previousCollectedTotal > 0
        ? Math.round(((collectedTotal - previousCollectedTotal) / previousCollectedTotal) * 1000) /
          10
        : null;

    const paymentMethodBreakdown: PaymentMethodSummaryRow[] = (
      Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]
    )
      .map((method) => ({
        method,
        netAmount: methodAgg.get(method)?.netAmount ?? 0,
        transactionCount: methodAgg.get(method)?.transactionCount ?? 0,
      }))
      .filter((row) => row.transactionCount > 0 || row.netAmount !== 0);

    const expenseByCategory: ExpenseCategorySummaryRow[] = Array.from(
      expenseByCategoryMap.entries(),
    )
      .map(([category, v]) => ({ category, amount: v.amount, count: v.count }))
      .sort((a, b) => b.amount - a.amount);

    const expenseByVendor: ExpenseVendorSummaryRow[] = Array.from(expenseByVendorMap.entries())
      .map(([vendorName, v]) => ({
        vendorName,
        amount: v.amount,
        count: v.count,
      }))
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 10);

    return {
      period,
      kpis: {
        billedTotal,
        collectedTotal,
        previousCollectedTotal,
        collectedChangePct,
        expensesTotal,
        previousExpensesTotal,
        netProfit: collectedTotal - expensesTotal,
        collectionRatePct: billedTotal > 0 ? roundPct(collectedTotal, billedTotal) : 0,
        outstandingTotal,
        overdueTotal,
        invoiceCount: periodInvoices.length,
        avgInvoiceValue:
          periodInvoices.length > 0 ? Math.round(billedTotal / periodInvoices.length) : 0,
      },
      cashFlowSeries,
      revenueByDentist,
      revenueByProcedure,
      paymentMethodBreakdown,
      expenseByCategory,
      expenseByVendor,
      receivablesAging: {
        totalOutstanding: outstandingTotal,
        buckets: agingBuckets,
        topDebtors: debtors.slice(0, 15),
      },
    };
  }

  private async computeClinicalReportInTx(
    tx: AppDatabase,
    clinicId: string,
    filter: ReportsFilterInput,
  ): Promise<ClinicalReportDto> {
    const meta = await this.getClinicMeta(tx, clinicId);
    const period = resolvePeriodDates(filter, meta.currency);
    const rangeStart = startOfRangeTs(period.dateFrom);
    const rangeEnd = endOfRangeTs(period.dateTo);
    const prevStart = startOfRangeTs(period.previousDateFrom);
    const prevEnd = endOfRangeTs(period.previousDateTo);

    // Patients metrics
    const patientRows = await tx
      .select({
        id: patients.id,
        referralSource: patients.referralSource,
        createdAt: patients.createdAt,
        deletedAt: patients.deletedAt,
      })
      .from(patients)
      .where(and(eq(patients.clinicId, clinicId), isNull(patients.deletedAt)));

    let newPatientsCount = 0;
    let previousNewPatientsCount = 0;
    const sourceMap = new Map<string, number>();

    for (const p of patientRows) {
      if (p.createdAt >= rangeStart && p.createdAt <= rangeEnd) {
        newPatientsCount += 1;
        const src = p.referralSource ?? 'unspecified';
        sourceMap.set(src, (sourceMap.get(src) ?? 0) + 1);
      } else if (p.createdAt >= prevStart && p.createdAt <= prevEnd) {
        previousNewPatientsCount += 1;
      }
    }

    const newPatientsBySource: PatientSourceRow[] = Array.from(sourceMap.entries())
      .map(([source, count]) => ({
        source: source as PatientSourceRow['source'],
        count,
      }))
      .sort((a, b) => b.count - a.count);

    // Appointments metrics
    const apptConditions: SQL[] = [
      eq(appointments.clinicId, clinicId),
      ne(appointments.appointmentType, 'blocked'),
      gte(appointments.startsAt, rangeStart),
      lte(appointments.startsAt, rangeEnd),
    ];
    if (period.dentistId) {
      apptConditions.push(eq(appointments.dentistId, period.dentistId));
    }

    const apptRows = await tx
      .select({
        id: appointments.id,
        dentistId: appointments.dentistId,
        status: appointments.status,
        durationMin: appointments.durationMin,
      })
      .from(appointments)
      .where(and(...apptConditions));

    const dentistUsers = await tx
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(eq(users.clinicId, clinicId));
    const userNameMap = new Map<string, string>(dentistUsers.map((u) => [u.id, u.name]));

    let completedAppointments = 0;
    let cancelledAppointments = 0;
    let noShowAppointments = 0;
    let scheduledMinutes = 0;

    const statusCounts = new Map<AppointmentStatusCountRow['status'], number>();
    const dentistStats = new Map<string, DentistAppointmentStatsRow>();

    for (const a of apptRows) {
      statusCounts.set(a.status, (statusCounts.get(a.status) ?? 0) + 1);
      if (a.status === 'completed') completedAppointments += 1;
      if (a.status === 'cancelled') cancelledAppointments += 1;
      if (a.status === 'no_show') noShowAppointments += 1;
      if (a.status !== 'cancelled' && a.status !== 'no_show') {
        scheduledMinutes += a.durationMin;
      }

      const key = a.dentistId ?? '__unassigned__';
      const entry = dentistStats.get(key) ?? {
        dentistId: a.dentistId,
        dentistName: a.dentistId ? (userNameMap.get(a.dentistId) ?? 'Dentist') : 'Unassigned',
        total: 0,
        completed: 0,
        cancelled: 0,
        noShow: 0,
      };
      entry.total += 1;
      if (a.status === 'completed') entry.completed += 1;
      if (a.status === 'cancelled') entry.cancelled += 1;
      if (a.status === 'no_show') entry.noShow += 1;
      dentistStats.set(key, entry);
    }

    const availableMinutes = computeAvailableMinutes(
      meta.settings,
      period.dateFrom,
      period.dateTo,
      Boolean(period.dentistId),
    );

    // Treatment plans acceptance metrics
    const planConditions: SQL[] = [
      eq(treatmentPlans.clinicId, clinicId),
      isNull(treatmentPlans.deletedAt),
      gte(treatmentPlans.createdAt, rangeStart),
      lte(treatmentPlans.createdAt, rangeEnd),
      ne(treatmentPlans.status, 'draft'),
    ];
    if (period.dentistId) {
      planConditions.push(eq(treatmentPlans.dentistId, period.dentistId));
    }

    const planRows = await tx
      .select({ status: treatmentPlans.status })
      .from(treatmentPlans)
      .where(and(...planConditions));

    const treatmentPlansProposed = planRows.length;
    const treatmentPlansAccepted = planRows.filter(
      (p) => p.status === 'accepted' || p.status === 'in_progress' || p.status === 'completed',
    ).length;

    // Common procedures from visit_procedures within period
    const visitConditions: SQL[] = [
      eq(visits.clinicId, clinicId),
      gte(visits.visitDate, rangeStart),
      lte(visits.visitDate, rangeEnd),
    ];
    if (period.dentistId) {
      visitConditions.push(eq(visits.dentistId, period.dentistId));
    }

    const vpRows = await tx
      .select({
        procedureCode: visitProcedures.procedureCode,
        procedureName: visitProcedures.procedureName,
        qty: visitProcedures.qty,
        lineTotal: visitProcedures.lineTotal,
      })
      .from(visitProcedures)
      .innerJoin(visits, and(eq(visits.id, visitProcedures.visitId), eq(visits.clinicId, clinicId)))
      .where(and(...visitConditions));

    const procMap = new Map<string, CommonProcedureRow>();
    for (const vp of vpRows) {
      const code = vp.procedureCode?.trim() || 'PROC';
      const key = `${code}::${vp.procedureName}`;
      const existing = procMap.get(key) ?? {
        procedureCode: code,
        procedureName: vp.procedureName,
        count: 0,
        totalValue: 0,
      };
      existing.count += vp.qty;
      existing.totalValue = addMoney(existing.totalValue, vp.lineTotal);
      procMap.set(key, existing);
    }

    return {
      period,
      kpis: {
        newPatientsCount,
        previousNewPatientsCount,
        totalActivePatients: patientRows.length,
        totalAppointments: apptRows.length,
        completedAppointments,
        cancelledAppointments,
        noShowAppointments,
        noShowRatePct: roundPct(noShowAppointments, apptRows.length),
        cancellationRatePct: roundPct(cancelledAppointments, apptRows.length),
        scheduledMinutes,
        availableMinutes,
        utilizationRatePct: Math.min(100, roundPct(scheduledMinutes, availableMinutes)),
        treatmentPlansProposed,
        treatmentPlansAccepted,
        acceptanceRatePct: roundPct(treatmentPlansAccepted, treatmentPlansProposed),
      },
      newPatientsBySource,
      commonProcedures: Array.from(procMap.values())
        .sort((a, b) => b.count - a.count || b.totalValue - a.totalValue)
        .slice(0, 12),
      appointmentsByDentist: Array.from(dentistStats.values()).sort((a, b) => b.total - a.total),
      appointmentsByStatus: Array.from(statusCounts.entries()).map(([status, count]) => ({
        status,
        count,
      })),
    };
  }

  async getFinancialReport(
    clinicId: string,
    filter: ReportsFilterInput,
  ): Promise<FinancialReportDto> {
    return this.dbService.withClinic(clinicId, (tx) =>
      this.computeFinancialReportInTx(tx, clinicId, filter),
    );
  }

  async getClinicalReport(
    clinicId: string,
    filter: ReportsFilterInput,
  ): Promise<ClinicalReportDto> {
    return this.dbService.withClinic(clinicId, (tx) =>
      this.computeClinicalReportInTx(tx, clinicId, filter),
    );
  }

  async exportCsv(
    clinicId: string,
    actorUserId: string,
    query: ReportExportQueryInput,
    meta: RequestMetadata,
  ): Promise<{ filename: string; csv: string }> {
    const { csv, period } = await this.dbService.withClinic(clinicId, async (tx) => {
      const fin = await this.computeFinancialReportInTx(tx, clinicId, query);
      let generatedCsv = '';
      let rowsCount = 0;

      if (query.dataset === 'expenses') {
        const expRows = await tx
          .select({
            expenseDate: expenses.expenseDate,
            category: expenses.category,
            vendorName: expenses.vendorName,
            description: expenses.description,
            paymentMethod: expenses.paymentMethod,
            amount: expenses.amount,
          })
          .from(expenses)
          .where(
            and(
              eq(expenses.clinicId, clinicId),
              isNull(expenses.deletedAt),
              gte(expenses.expenseDate, fin.period.dateFrom),
              lte(expenses.expenseDate, fin.period.dateTo),
            ),
          )
          .orderBy(desc(expenses.expenseDate));

        rowsCount = expRows.length;
        generatedCsv = toCsv(
          [
            'Date',
            'Category',
            'Vendor',
            'Description',
            'Method',
            'Amount (Minor Units)',
            'Currency',
          ],
          expRows.map((e) => [
            e.expenseDate,
            EXPENSE_CATEGORY_LABELS[e.category],
            e.vendorName ?? '',
            e.description ?? '',
            e.paymentMethod,
            e.amount,
            fin.period.currency,
          ]),
        );
      } else if (query.dataset === 'receivables') {
        rowsCount = fin.receivablesAging.topDebtors.length;
        generatedCsv = toCsv(
          [
            'Invoice Number',
            'Patient',
            'Chart #',
            'Due Date',
            'Days Past Due',
            'Bucket',
            'Balance Due (Minor Units)',
            'Currency',
          ],
          fin.receivablesAging.topDebtors.map((d) => [
            d.invoiceNumber,
            d.patientName,
            d.chartNumber,
            d.dueDate ?? '',
            d.daysPastDue,
            AGING_BUCKET_LABELS[d.bucket],
            d.balanceDue,
            fin.period.currency,
          ]),
        );
      } else if (query.dataset === 'procedures') {
        rowsCount = fin.revenueByProcedure.length;
        generatedCsv = toCsv(
          ['Procedure Code', 'Description', 'Count', 'Billed Total (Minor Units)', 'Currency'],
          fin.revenueByProcedure.map((p) => [
            p.procedureCode,
            p.procedureName,
            p.count,
            p.billed,
            fin.period.currency,
          ]),
        );
      } else if (query.dataset === 'dentists') {
        rowsCount = fin.revenueByDentist.length;
        generatedCsv = toCsv(
          [
            'Dentist',
            'Visits',
            'Invoices',
            'Billed (Minor Units)',
            'Collected (Minor Units)',
            'Currency',
          ],
          fin.revenueByDentist.map((d) => [
            d.dentistName,
            d.visitCount,
            d.invoiceCount,
            d.billed,
            d.collected,
            fin.period.currency,
          ]),
        );
      } else {
        // 'revenue' cash-flow series
        rowsCount = fin.cashFlowSeries.length;
        generatedCsv = toCsv(
          [
            'Period',
            'Billed (Minor Units)',
            'Collected (Minor Units)',
            'Expenses (Minor Units)',
            'Net Cash Flow (Minor Units)',
            'Currency',
          ],
          fin.cashFlowSeries.map((c) => [
            c.bucket,
            c.billed,
            c.collected,
            c.expenses,
            c.net,
            fin.period.currency,
          ]),
        );
      }

      await this.auditService.writeInTx(tx, {
        clinicId,
        userId: actorUserId,
        entity: 'report_export',
        entityId: clinicId,
        action: 'export',
        after: {
          dataset: query.dataset,
          dateFrom: fin.period.dateFrom,
          dateTo: fin.period.dateTo,
          rowCount: rowsCount,
        },
        meta,
      });

      return { csv: generatedCsv, period: fin.period, rowCount: rowsCount };
    });

    return {
      filename: `dental-crm-${query.dataset}-${period.dateFrom}-to-${period.dateTo}.csv`,
      csv,
    };
  }

  async getDashboardSnapshot(clinicId: string, role: UserRole): Promise<DashboardSnapshotDto> {
    const canFinancial = hasPermission(role, 'reports:financial');
    const canClinical =
      hasPermission(role, 'reports:clinical') || hasPermission(role, 'patients:read');

    return this.dbService.withClinic(clinicId, async (tx) => {
      const meta = await this.getClinicMeta(tx, clinicId);
      const period = resolvePeriodDates({ preset: 'month' }, meta.currency);

      let financial: DashboardSnapshotDto['financial'] = null;
      let clinical: DashboardSnapshotDto['clinical'] = null;

      if (canFinancial) {
        const fin = await this.computeFinancialReportInTx(tx, clinicId, {
          preset: 'month',
        });
        financial = {
          monthBilled: fin.kpis.billedTotal,
          monthCollected: fin.kpis.collectedTotal,
          monthExpenses: fin.kpis.expensesTotal,
          monthNetProfit: fin.kpis.netProfit,
          totalOutstanding: fin.kpis.outstandingTotal,
        };
      }

      if (canClinical) {
        const clin = await this.computeClinicalReportInTx(tx, clinicId, {
          preset: 'month',
        });
        clinical = {
          monthNewPatients: clin.kpis.newPatientsCount,
          treatmentPlanAcceptancePct: clin.kpis.acceptanceRatePct,
          monthUtilizationPct: clin.kpis.utilizationRatePct,
          noShowRatePct: clin.kpis.noShowRatePct,
        };
      }

      return {
        currency: meta.currency,
        monthRange: { dateFrom: period.dateFrom, dateTo: period.dateTo },
        financial,
        clinical,
      };
    });
  }

  async getNotifications(clinicId: string, role: UserRole): Promise<ClinicNotificationsDto> {
    const today = todayYmd();
    const items: ClinicNotificationItem[] = [];

    if (hasPermission(role, 'inventory:read')) {
      const alerts = await this.operationsService.getAlertsSummary(clinicId);

      if (alerts.lowStockCount > 0) {
        items.push({
          id: 'ops-low-stock',
          category: 'inventory',
          severity: 'danger',
          title: `${alerts.lowStockCount} low-stock consumable${alerts.lowStockCount === 1 ? '' : 's'}`,
          description: 'Stock at or below reorder threshold in Clinic Inventory.',
          href: '/clinic?tab=inventory',
          count: alerts.lowStockCount,
        });
      }

      if (alerts.expiringInventoryCount > 0) {
        items.push({
          id: 'ops-expiring',
          category: 'inventory',
          severity: 'warning',
          title: `${alerts.expiringInventoryCount} batch${alerts.expiringInventoryCount === 1 ? '' : 'es'} expiring within 30 days`,
          description: 'Inspect batch expiry dates to avoid wasted chairside stock.',
          href: '/clinic?tab=inventory',
          count: alerts.expiringInventoryCount,
        });
      }

      if (alerts.overdueMaintenanceCount > 0) {
        items.push({
          id: 'ops-maintenance',
          category: 'equipment',
          severity: 'warning',
          title: `${alerts.overdueMaintenanceCount} equipment maintenance due`,
          description: 'Scheduled sterilization or service check needs logging.',
          href: '/clinic?tab=equipment',
          count: alerts.overdueMaintenanceCount,
        });
      }

      if (alerts.overdueLabCasesCount > 0) {
        items.push({
          id: 'ops-lab',
          category: 'lab',
          severity: 'warning',
          title: `${alerts.overdueLabCasesCount} overdue dental lab case${alerts.overdueLabCasesCount === 1 ? '' : 's'}`,
          description: 'Lab work passed its expected return date.',
          href: '/clinic?tab=lab',
          count: alerts.overdueLabCasesCount,
        });
      }
    }

    await this.dbService.withClinic(clinicId, async (tx) => {
      if (hasPermission(role, 'billing:read')) {
        const overdueInvoices = await tx
          .select({ id: invoices.id })
          .from(invoices)
          .where(
            and(
              eq(invoices.clinicId, clinicId),
              inArray(invoices.status, ['issued', 'partially_paid']),
              gt(invoices.balanceDue, 0),
              lte(invoices.dueDate, addDaysYmd(today, -1)),
            ),
          );
        if (overdueInvoices.length > 0) {
          items.push({
            id: 'billing-overdue',
            category: 'billing',
            severity: 'danger',
            title: `${overdueInvoices.length} overdue invoice${overdueInvoices.length === 1 ? '' : 's'}`,
            description: 'Follow up on overdue balances in Billing.',
            href: '/billing',
            count: overdueInvoices.length,
          });
        }
      }

      if (hasPermission(role, 'appointments:read')) {
        const waitingToday = await tx
          .select({ id: appointments.id })
          .from(appointments)
          .where(
            and(
              eq(appointments.clinicId, clinicId),
              eq(appointments.status, 'arrived'),
              gte(appointments.startsAt, startOfRangeTs(today)),
              lte(appointments.startsAt, endOfRangeTs(today)),
            ),
          );
        if (waitingToday.length > 0) {
          items.push({
            id: 'appts-waiting',
            category: 'appointments',
            severity: 'info',
            title: `${waitingToday.length} patient${waitingToday.length === 1 ? '' : 's'} waiting in reception`,
            description: 'Ready to be seated in the treatment chair.',
            href: '/calendar',
            count: waitingToday.length,
          });
        }
      }
    });

    const totalCount = items.reduce((sum, item) => sum + item.count, 0);
    return { totalCount, items };
  }
}
