import { z } from 'zod';
import type { AppointmentStatus } from './appointments';
import type { PaymentMethod } from './billing';
import type { ExpenseCategory } from './operations';
import type { ReferralSource } from './patients';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const REPORT_DATE_PRESETS = ['today', 'week', 'month', 'quarter', 'year', 'custom'] as const;
export type ReportDatePreset = (typeof REPORT_DATE_PRESETS)[number];

export const REPORT_PRESET_LABELS: Record<ReportDatePreset, string> = {
  today: 'Today',
  week: 'This week',
  month: 'This month',
  quarter: 'This quarter',
  year: 'This year',
  custom: 'Custom',
};

export const REPORT_EXPORT_DATASETS = [
  'revenue',
  'expenses',
  'receivables',
  'procedures',
  'dentists',
] as const;
export type ReportExportDataset = (typeof REPORT_EXPORT_DATASETS)[number];

export const reportsFilterSchema = z
  .object({
    preset: z.enum(REPORT_DATE_PRESETS).default('month'),
    dateFrom: z.string().regex(ISO_DATE_REGEX, 'Use YYYY-MM-DD').optional(),
    dateTo: z.string().regex(ISO_DATE_REGEX, 'Use YYYY-MM-DD').optional(),
    dentistId: z.string().uuid().optional(),
    groupBy: z.enum(['day', 'month']).optional(),
  })
  .refine(
    (val) => {
      if (val.dateFrom && val.dateTo) {
        return val.dateFrom <= val.dateTo;
      }
      return true;
    },
    { message: 'Start date must be on or before end date', path: ['dateTo'] },
  );

export type ReportsFilterInput = z.infer<typeof reportsFilterSchema>;

export const reportExportQuerySchema = reportsFilterSchema.and(
  z.object({
    dataset: z.enum(REPORT_EXPORT_DATASETS).default('revenue'),
  }),
);

export type ReportExportQueryInput = z.infer<typeof reportExportQuerySchema>;

export interface ReportPeriodSummary {
  preset: ReportDatePreset;
  dateFrom: string;
  dateTo: string;
  previousDateFrom: string;
  previousDateTo: string;
  groupBy: 'day' | 'month';
  currency: string;
  dentistId: string | null;
}

export interface FinancialReportKpis {
  billedTotal: number;
  collectedTotal: number;
  previousCollectedTotal: number;
  collectedChangePct: number | null;
  expensesTotal: number;
  previousExpensesTotal: number;
  netProfit: number;
  collectionRatePct: number;
  outstandingTotal: number;
  overdueTotal: number;
  invoiceCount: number;
  avgInvoiceValue: number;
}

export interface CashFlowPoint {
  bucket: string;
  label: string;
  billed: number;
  collected: number;
  expenses: number;
  net: number;
}

export interface DentistRevenueRow {
  dentistId: string | null;
  dentistName: string;
  visitCount: number;
  invoiceCount: number;
  billed: number;
  collected: number;
}

export interface ProcedureRevenueRow {
  procedureCode: string;
  procedureName: string;
  count: number;
  billed: number;
}

export interface PaymentMethodSummaryRow {
  method: PaymentMethod;
  netAmount: number;
  transactionCount: number;
}

export interface ExpenseCategorySummaryRow {
  category: ExpenseCategory;
  amount: number;
  count: number;
}

export interface ExpenseVendorSummaryRow {
  vendorName: string;
  amount: number;
  count: number;
}

export type ReceivablesAgingBucketKey = 'current' | 'days31_60' | 'days61_90' | 'days90Plus';

export interface ReceivablesAgingBucket {
  bucket: ReceivablesAgingBucketKey;
  label: string;
  count: number;
  amount: number;
}

export interface ReceivablesDebtorRow {
  invoiceId: string;
  invoiceNumber: string;
  patientId: string;
  patientName: string;
  chartNumber: string;
  dueDate: string | null;
  daysPastDue: number;
  bucket: ReceivablesAgingBucketKey;
  balanceDue: number;
}

export interface FinancialReportDto {
  period: ReportPeriodSummary;
  kpis: FinancialReportKpis;
  cashFlowSeries: CashFlowPoint[];
  revenueByDentist: DentistRevenueRow[];
  revenueByProcedure: ProcedureRevenueRow[];
  paymentMethodBreakdown: PaymentMethodSummaryRow[];
  expenseByCategory: ExpenseCategorySummaryRow[];
  expenseByVendor: ExpenseVendorSummaryRow[];
  receivablesAging: {
    totalOutstanding: number;
    buckets: ReceivablesAgingBucket[];
    topDebtors: ReceivablesDebtorRow[];
  };
}

export interface ClinicalReportKpis {
  newPatientsCount: number;
  previousNewPatientsCount: number;
  totalActivePatients: number;
  totalAppointments: number;
  completedAppointments: number;
  cancelledAppointments: number;
  noShowAppointments: number;
  noShowRatePct: number;
  cancellationRatePct: number;
  scheduledMinutes: number;
  availableMinutes: number;
  utilizationRatePct: number;
  treatmentPlansProposed: number;
  treatmentPlansAccepted: number;
  acceptanceRatePct: number;
}

export interface PatientSourceRow {
  source: ReferralSource | 'unspecified';
  count: number;
}

export interface CommonProcedureRow {
  procedureCode: string;
  procedureName: string;
  count: number;
  totalValue: number;
}

export interface DentistAppointmentStatsRow {
  dentistId: string | null;
  dentistName: string;
  total: number;
  completed: number;
  cancelled: number;
  noShow: number;
}

export interface AppointmentStatusCountRow {
  status: AppointmentStatus;
  count: number;
}

export interface ClinicalReportDto {
  period: ReportPeriodSummary;
  kpis: ClinicalReportKpis;
  newPatientsBySource: PatientSourceRow[];
  commonProcedures: CommonProcedureRow[];
  appointmentsByDentist: DentistAppointmentStatsRow[];
  appointmentsByStatus: AppointmentStatusCountRow[];
}

export interface DashboardSnapshotDto {
  currency: string;
  monthRange: { dateFrom: string; dateTo: string };
  financial: {
    monthBilled: number;
    monthCollected: number;
    monthExpenses: number;
    monthNetProfit: number;
    totalOutstanding: number;
  } | null;
  clinical: {
    monthNewPatients: number;
    treatmentPlanAcceptancePct: number;
    monthUtilizationPct: number;
    noShowRatePct: number;
  } | null;
}

export type NotificationSeverity = 'danger' | 'warning' | 'info';

export interface ClinicNotificationItem {
  id: string;
  category: 'inventory' | 'equipment' | 'lab' | 'billing' | 'appointments';
  severity: NotificationSeverity;
  title: string;
  description: string;
  href: string;
  count: number;
}

export interface ClinicNotificationsDto {
  totalCount: number;
  items: ClinicNotificationItem[];
}
