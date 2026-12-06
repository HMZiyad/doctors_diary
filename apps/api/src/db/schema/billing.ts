import {
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import { visitProcedures, visits } from './appointments';
import { proceduresCatalog, treatmentPlanItems, treatmentPlans } from './clinical';
import { clinics, users } from './core';
import { patients } from './patients';

export const invoiceStatusEnum = pgEnum('invoice_status', [
  'draft',
  'issued',
  'partially_paid',
  'paid',
  'void',
]);

export const paymentMethodEnum = pgEnum('payment_method', [
  'cash',
  'card',
  'bank_transfer',
  'mobile_wallet',
]);

export const paymentKindEnum = pgEnum('payment_kind', ['payment', 'reversal']);

export const installmentStatusEnum = pgEnum('installment_status', [
  'pending',
  'partial',
  'paid',
  'overdue',
]);

export const invoices = pgTable(
  'invoices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'restrict' }),
    visitId: uuid('visit_id').references(() => visits.id, { onDelete: 'set null' }),
    treatmentPlanId: uuid('treatment_plan_id').references(() => treatmentPlans.id, {
      onDelete: 'set null',
    }),
    invoiceNumber: varchar('invoice_number', { length: 40 }).notNull(),
    status: invoiceStatusEnum('status').notNull().default('issued'),
    currency: varchar('currency', { length: 3 }).notNull().default('USD'),
    subtotal: integer('subtotal').notNull().default(0),
    discountTotal: integer('discount_total').notNull().default(0),
    taxTotal: integer('tax_total').notNull().default(0),
    total: integer('total').notNull().default(0),
    amountPaid: integer('amount_paid').notNull().default(0),
    balanceDue: integer('balance_due').notNull().default(0),
    dueDate: varchar('due_date', { length: 10 }),
    issuedAt: timestamp('issued_at', { withTimezone: true }),
    voidedAt: timestamp('voided_at', { withTimezone: true }),
    voidReason: text('void_reason'),
    voidedBy: uuid('voided_by').references(() => users.id, { onDelete: 'set null' }),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('invoices_clinic_number_uq').on(table.clinicId, table.invoiceNumber),
    index('invoices_clinic_patient_idx').on(table.clinicId, table.patientId, table.createdAt),
    index('invoices_clinic_status_idx').on(table.clinicId, table.status),
  ],
);

export const invoiceItems = pgTable(
  'invoice_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    procedureId: uuid('procedure_id').references(() => proceduresCatalog.id, {
      onDelete: 'set null',
    }),
    procedureCode: varchar('procedure_code', { length: 32 }),
    description: varchar('description', { length: 220 }).notNull(),
    toothCode: varchar('tooth_code', { length: 4 }),
    surface: varchar('surface', { length: 4 }),
    qty: integer('qty').notNull().default(1),
    unitPrice: integer('unit_price').notNull().default(0),
    discount: integer('discount').notNull().default(0),
    taxRateBp: integer('tax_rate_bp').notNull().default(0),
    taxAmount: integer('tax_amount').notNull().default(0),
    lineTotal: integer('line_total').notNull().default(0),
    visitProcedureId: uuid('visit_procedure_id').references(() => visitProcedures.id, {
      onDelete: 'set null',
    }),
    treatmentPlanItemId: uuid('treatment_plan_item_id').references(() => treatmentPlanItems.id, {
      onDelete: 'set null',
    }),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('invoice_items_invoice_idx').on(table.clinicId, table.invoiceId)],
);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'restrict' }),
    receiptNumber: varchar('receipt_number', { length: 40 }).notNull(),
    kind: paymentKindEnum('kind').notNull().default('payment'),
    reversedPaymentId: uuid('reversed_payment_id'),
    amount: integer('amount').notNull(),
    method: paymentMethodEnum('method').notNull(),
    reference: varchar('reference', { length: 120 }),
    notes: text('notes'),
    idempotencyKey: varchar('idempotency_key', { length: 128 }).notNull(),
    paidAt: timestamp('paid_at', { withTimezone: true }).notNull().defaultNow(),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payments_clinic_idempotency_uq').on(table.clinicId, table.idempotencyKey),
    uniqueIndex('payments_clinic_receipt_uq').on(table.clinicId, table.receiptNumber),
    index('payments_clinic_invoice_idx').on(table.clinicId, table.invoiceId, table.paidAt),
    index('payments_clinic_paid_at_idx').on(table.clinicId, table.paidAt),
  ],
);

export const installmentPlans = pgTable(
  'installment_plans',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    invoiceId: uuid('invoice_id')
      .notNull()
      .references(() => invoices.id, { onDelete: 'cascade' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'restrict' }),
    totalAmount: integer('total_amount').notNull(),
    installmentCount: integer('installment_count').notNull(),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('installment_plans_clinic_invoice_uq').on(table.clinicId, table.invoiceId),
  ],
);

export const installmentItems = pgTable(
  'installment_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    planId: uuid('plan_id')
      .notNull()
      .references(() => installmentPlans.id, { onDelete: 'cascade' }),
    sequenceNo: integer('sequence_no').notNull(),
    dueDate: varchar('due_date', { length: 10 }).notNull(),
    amountDue: integer('amount_due').notNull(),
    amountPaid: integer('amount_paid').notNull().default(0),
    status: installmentStatusEnum('status').notNull().default('pending'),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('installment_items_plan_idx').on(table.clinicId, table.planId, table.sequenceNo),
  ],
);

export const dailyCashClosings = pgTable(
  'daily_cash_closings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    closingDate: varchar('closing_date', { length: 10 }).notNull(),
    expectedCash: integer('expected_cash').notNull().default(0),
    countedCash: integer('counted_cash').notNull().default(0),
    variance: integer('variance').notNull().default(0),
    cashReceived: integer('cash_received').notNull().default(0),
    cashReversed: integer('cash_reversed').notNull().default(0),
    cardTotal: integer('card_total').notNull().default(0),
    bankTransferTotal: integer('bank_transfer_total').notNull().default(0),
    mobileWalletTotal: integer('mobile_wallet_total').notNull().default(0),
    notes: text('notes'),
    closedBy: uuid('closed_by').references(() => users.id, { onDelete: 'set null' }),
    closedAt: timestamp('closed_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('daily_cash_closings_clinic_date_uq').on(table.clinicId, table.closingDate),
  ],
);

export type InvoiceRow = typeof invoices.$inferSelect;
export type InvoiceItemRow = typeof invoiceItems.$inferSelect;
export type PaymentRow = typeof payments.$inferSelect;
export type InstallmentPlanRow = typeof installmentPlans.$inferSelect;
export type InstallmentItemRow = typeof installmentItems.$inferSelect;
export type DailyCashClosingRow = typeof dailyCashClosings.$inferSelect;
