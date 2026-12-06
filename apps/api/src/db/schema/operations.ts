import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type {
  EquipmentStatus,
  ExpenseCategory,
  ExpensePaymentMethod,
  ExpenseRecurrence,
  InventoryCategory,
  LabCaseStatus,
  StockMovementType,
} from '@dental-crm/shared';
import { clinics, users } from './core';
import { files, patients } from './patients';

export const labCaseStatusEnum = pgEnum('lab_case_status', [
  'sent',
  'in_progress',
  'received',
  'fitted',
]);

export const stockMovementTypeEnum = pgEnum('stock_movement_type', ['in', 'out', 'adjustment']);

export const expenses = pgTable(
  'expenses',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    category: varchar('category', { length: 40 }).$type<ExpenseCategory>().notNull(),
    amount: integer('amount').notNull(),
    expenseDate: varchar('expense_date', { length: 10 }).notNull(),
    vendorName: varchar('vendor_name', { length: 180 }),
    description: varchar('description', { length: 300 }),
    paymentMethod: varchar('payment_method', { length: 40 })
      .$type<ExpensePaymentMethod>()
      .notNull()
      .default('cash'),
    reference: varchar('reference', { length: 120 }),
    receiptFileId: uuid('receipt_file_id').references(() => files.id, { onDelete: 'set null' }),
    recurrence: varchar('recurrence', { length: 24 })
      .$type<ExpenseRecurrence>()
      .notNull()
      .default('none'),
    notes: text('notes'),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('expenses_clinic_date_idx').on(table.clinicId, table.expenseDate),
    index('expenses_clinic_category_idx').on(table.clinicId, table.category),
  ],
);

export const equipment = pgTable(
  'equipment',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 180 }).notNull(),
    model: varchar('model', { length: 120 }),
    serialNumber: varchar('serial_number', { length: 120 }),
    supplier: varchar('supplier', { length: 180 }),
    chairId: varchar('chair_id', { length: 64 }),
    purchaseDate: varchar('purchase_date', { length: 10 }),
    purchaseCost: integer('purchase_cost').notNull().default(0),
    warrantyExpiry: varchar('warranty_expiry', { length: 10 }),
    maintenanceIntervalDays: integer('maintenance_interval_days'),
    nextMaintenanceDate: varchar('next_maintenance_date', { length: 10 }),
    status: varchar('status', { length: 32 }).$type<EquipmentStatus>().notNull().default('active'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('equipment_clinic_idx').on(table.clinicId)],
);

export const equipmentMaintenanceLogs = pgTable(
  'equipment_maintenance_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    equipmentId: uuid('equipment_id')
      .notNull()
      .references(() => equipment.id, { onDelete: 'cascade' }),
    serviceDate: varchar('service_date', { length: 10 }).notNull(),
    technician: varchar('technician', { length: 160 }),
    cost: integer('cost').notNull().default(0),
    summary: text('summary').notNull(),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('equipment_maintenance_logs_idx').on(
      table.clinicId,
      table.equipmentId,
      table.serviceDate,
    ),
  ],
);

export const inventoryItems = pgTable(
  'inventory_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    sku: varchar('sku', { length: 64 }),
    name: varchar('name', { length: 180 }).notNull(),
    category: varchar('category', { length: 40 })
      .$type<InventoryCategory>()
      .notNull()
      .default('materials'),
    unit: varchar('unit', { length: 40 }).notNull().default('unit'),
    currentQty: integer('current_qty').notNull().default(0),
    reorderThreshold: integer('reorder_threshold').notNull().default(5),
    unitCost: integer('unit_cost').notNull().default(0),
    supplier: varchar('supplier', { length: 180 }),
    notes: text('notes'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('inventory_items_clinic_idx').on(table.clinicId, table.isActive)],
);

export const stockMovements = pgTable(
  'stock_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    itemId: uuid('item_id')
      .notNull()
      .references(() => inventoryItems.id, { onDelete: 'cascade' }),
    type: stockMovementTypeEnum('type').$type<StockMovementType>().notNull(),
    qtyChange: integer('qty_change').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    batchNumber: varchar('batch_number', { length: 80 }),
    expiryDate: varchar('expiry_date', { length: 10 }),
    unitCost: integer('unit_cost'),
    reason: varchar('reason', { length: 300 }),
    recordedBy: uuid('recorded_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('stock_movements_item_idx').on(table.clinicId, table.itemId, table.createdAt)],
);

export const labCases = pgTable(
  'lab_cases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id').references(() => patients.id, { onDelete: 'set null' }),
    labVendorName: varchar('lab_vendor_name', { length: 180 }).notNull(),
    caseType: varchar('case_type', { length: 180 }).notNull(),
    toothCodes: jsonb('tooth_codes').$type<string[]>().notNull().default([]),
    shade: varchar('shade', { length: 40 }),
    instructions: text('instructions'),
    cost: integer('cost').notNull().default(0),
    status: labCaseStatusEnum('status').$type<LabCaseStatus>().notNull().default('sent'),
    sentDate: varchar('sent_date', { length: 10 }).notNull(),
    dueDate: varchar('due_date', { length: 10 }),
    receivedDate: varchar('received_date', { length: 10 }),
    fittedDate: varchar('fitted_date', { length: 10 }),
    remakeReason: text('remake_reason'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('lab_cases_clinic_status_idx').on(table.clinicId, table.status)],
);

export type ExpenseRow = typeof expenses.$inferSelect;
export type EquipmentRow = typeof equipment.$inferSelect;
export type EquipmentMaintenanceLogRow = typeof equipmentMaintenanceLogs.$inferSelect;
export type InventoryItemRow = typeof inventoryItems.$inferSelect;
export type StockMovementRow = typeof stockMovements.$inferSelect;
export type LabCaseRow = typeof labCases.$inferSelect;
