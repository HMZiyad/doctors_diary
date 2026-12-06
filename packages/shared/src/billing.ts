import { z } from 'zod';
import { TOOTH_SURFACES } from './teeth';

export const INVOICE_STATUSES = ['draft', 'issued', 'partially_paid', 'paid', 'void'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

export const PAYMENT_METHODS = ['cash', 'card', 'bank_transfer', 'mobile_wallet'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_KINDS = ['payment', 'reversal'] as const;
export type PaymentKind = (typeof PAYMENT_KINDS)[number];

export const INSTALLMENT_STATUSES = ['pending', 'partial', 'paid', 'overdue'] as const;
export type InstallmentStatus = (typeof INSTALLMENT_STATUSES)[number];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank transfer',
  mobile_wallet: 'Mobile wallet',
};

export const INVOICE_STATUS_LABELS: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  issued: 'Issued',
  partially_paid: 'Partially paid',
  paid: 'Paid',
  void: 'Void',
};

export const invoiceItemInputSchema = z.object({
  procedureId: z.string().uuid().nullable().optional(),
  procedureCode: z.string().trim().max(32).nullable().optional(),
  description: z.string().trim().min(1, 'Description is required').max(220),
  toothCode: z.string().trim().max(4).nullable().optional(),
  surface: z.enum(TOOTH_SURFACES).nullable().optional(),
  qty: z.number().int().min(1).max(100).default(1),
  unitPrice: z.number().int().min(0),
  discount: z.number().int().min(0).default(0),
  taxRateBp: z.number().int().min(0).max(10000).default(0),
  visitProcedureId: z.string().uuid().nullable().optional(),
  treatmentPlanItemId: z.string().uuid().nullable().optional(),
});

export type InvoiceItemInput = z.infer<typeof invoiceItemInputSchema>;

export const createInvoiceSchema = z.object({
  patientId: z.string().uuid(),
  visitId: z.string().uuid().nullable().optional(),
  treatmentPlanId: z.string().uuid().nullable().optional(),
  items: z.array(invoiceItemInputSchema).min(1, 'Add at least one line item').max(100),
  invoiceDiscount: z.number().int().min(0).default(0),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format')
    .nullable()
    .optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  issueNow: z.boolean().default(true),
});

export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;

export const updateInvoiceSchema = z.object({
  items: z.array(invoiceItemInputSchema).min(1).max(100).optional(),
  invoiceDiscount: z.number().int().min(0).optional(),
  dueDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format')
    .nullable()
    .optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export type UpdateInvoiceInput = z.infer<typeof updateInvoiceSchema>;

export const voidInvoiceSchema = z.object({
  reason: z.string().trim().min(3, 'Provide a clear reason for voiding this invoice').max(500),
});

export type VoidInvoiceInput = z.infer<typeof voidInvoiceSchema>;

export const recordPaymentSchema = z.object({
  amount: z.number().int().positive('Payment amount must be greater than zero'),
  method: z.enum(PAYMENT_METHODS),
  reference: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(500).nullable().optional(),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, 'Idempotency key must be at least 8 characters')
    .max(128),
  paidAt: z.string().datetime().optional(),
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;

export const reversePaymentSchema = z.object({
  reason: z.string().trim().min(3, 'Provide a reason for reversing this payment').max(500),
  idempotencyKey: z
    .string()
    .trim()
    .min(8, 'Idempotency key must be at least 8 characters')
    .max(128),
});

export type ReversePaymentInput = z.infer<typeof reversePaymentSchema>;

export const createInstallmentPlanSchema = z.object({
  count: z.number().int().min(2, 'Need at least 2 installments').max(24),
  firstDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  intervalDays: z.number().int().min(7).max(90).default(30),
  notes: z.string().trim().max(500).nullable().optional(),
});

export type CreateInstallmentPlanInput = z.infer<typeof createInstallmentPlanSchema>;

export const invoiceQuerySchema = z.object({
  patientId: z.string().uuid().optional(),
  status: z.enum(INVOICE_STATUSES).optional(),
  overdueOnly: z.coerce.boolean().optional(),
  query: z.string().trim().max(120).optional(),
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  offset: z.coerce.number().int().min(0).default(0),
});

export type InvoiceQueryInput = z.infer<typeof invoiceQuerySchema>;

export const closeCashRegisterSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format'),
  countedCash: z.number().int().min(0, 'Counted cash cannot be negative'),
  notes: z.string().trim().max(1000).nullable().optional(),
});

export type CloseCashRegisterInput = z.infer<typeof closeCashRegisterSchema>;

export interface InvoiceItemRecord {
  id: string;
  invoiceId: string;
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

export interface PaymentRecord {
  id: string;
  clinicId: string;
  invoiceId: string;
  patientId: string;
  receiptNumber: string;
  kind: PaymentKind;
  reversedPaymentId: string | null;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
  idempotencyKey: string;
  paidAt: string;
  recordedBy: string | null;
  recordedByName: string | null;
  isReversed: boolean;
  createdAt: string;
}

export interface InstallmentItemRecord {
  id: string;
  planId: string;
  sequenceNo: number;
  dueDate: string;
  amountDue: number;
  amountPaid: number;
  status: InstallmentStatus;
  paidAt: string | null;
}

export interface InstallmentPlanRecord {
  id: string;
  clinicId: string;
  invoiceId: string;
  patientId: string;
  totalAmount: number;
  installmentCount: number;
  notes: string | null;
  items: InstallmentItemRecord[];
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceRecord {
  id: string;
  clinicId: string;
  patientId: string;
  patientName: string | null;
  patientChartNumber: string | null;
  patientPhone: string | null;
  visitId: string | null;
  treatmentPlanId: string | null;
  invoiceNumber: string;
  status: InvoiceStatus;
  currency: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  total: number;
  amountPaid: number;
  balanceDue: number;
  isOverdue: boolean;
  dueDate: string | null;
  issuedAt: string | null;
  voidedAt: string | null;
  voidReason: string | null;
  notes: string | null;
  items: InvoiceItemRecord[];
  payments: PaymentRecord[];
  installmentPlan: InstallmentPlanRecord | null;
  createdAt: string;
  updatedAt: string;
}

export interface InvoiceListResponse {
  items: InvoiceRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface BillingSummaryStats {
  currency: string;
  todayCollected: number;
  monthCollected: number;
  totalOutstanding: number;
  overdueCount: number;
  openInvoicesCount: number;
}

export interface DailyCashClosingRecord {
  id: string;
  clinicId: string;
  closingDate: string;
  expectedCash: number;
  countedCash: number;
  variance: number;
  cashReceived: number;
  cashReversed: number;
  cardTotal: number;
  bankTransferTotal: number;
  mobileWalletTotal: number;
  notes: string | null;
  closedBy: string | null;
  closedByName: string | null;
  closedAt: string;
}

export interface DailyCashSummaryResponse {
  date: string;
  currency: string;
  cashReceived: number;
  cashReversed: number;
  expectedCash: number;
  cardTotal: number;
  bankTransferTotal: number;
  mobileWalletTotal: number;
  netTotal: number;
  paymentCount: number;
  closing: DailyCashClosingRecord | null;
}
