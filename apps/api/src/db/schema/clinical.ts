import {
  boolean,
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
import type { FdiToothCode, ProcedureCategory, ToothSurface } from '@dental-crm/shared';
import { clinics, users } from './core';
import { files, patients } from './patients';

export const chartEntryTypeEnum = pgEnum('chart_entry_type', ['condition', 'treatment', 'note']);
export const chartEntryStatusEnum = pgEnum('chart_entry_status', [
  'existing',
  'planned',
  'completed',
]);

export const treatmentPlanStatusEnum = pgEnum('treatment_plan_status', [
  'draft',
  'presented',
  'accepted',
  'in_progress',
  'completed',
  'declined',
]);

export const treatmentPlanItemStatusEnum = pgEnum('treatment_plan_item_status', [
  'planned',
  'in_progress',
  'completed',
  'cancelled',
]);

export const proceduresCatalog = pgTable(
  'procedures_catalog',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    code: varchar('code', { length: 32 }).notNull(),
    name: varchar('name', { length: 180 }).notNull(),
    category: varchar('category', { length: 40 }).$type<ProcedureCategory>().notNull(),
    description: text('description'),
    defaultPrice: integer('default_price').notNull().default(0),
    estMaterialCost: integer('est_material_cost').notNull().default(0),
    estDurationMin: integer('est_duration_min').notNull().default(30),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('procedures_catalog_clinic_code_uq').on(table.clinicId, table.code),
    index('procedures_catalog_clinic_active_idx').on(table.clinicId, table.isActive),
  ],
);

export const chartEntries = pgTable(
  'chart_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    toothCode: varchar('tooth_code', { length: 4 }).$type<FdiToothCode>().notNull(),
    surface: varchar('surface', { length: 4 }).$type<ToothSurface>().notNull().default('ALL'),
    entryType: chartEntryTypeEnum('entry_type').notNull(),
    code: varchar('code', { length: 60 }).notNull(),
    label: varchar('label', { length: 160 }).notNull(),
    status: chartEntryStatusEnum('status').notNull(),
    note: text('note'),
    voidedEntryId: uuid('voided_entry_id'),
    voidReason: text('void_reason'),
    visitId: uuid('visit_id'),
    dentistId: uuid('dentist_id').references(() => users.id, { onDelete: 'set null' }),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('chart_entries_patient_recorded_idx').on(
      table.clinicId,
      table.patientId,
      table.recordedAt,
    ),
    index('chart_entries_patient_tooth_idx').on(table.clinicId, table.patientId, table.toothCode),
  ],
);

export const treatmentPlans = pgTable(
  'treatment_plans',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    dentistId: uuid('dentist_id').references(() => users.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 180 }).notNull(),
    optionLabel: varchar('option_label', { length: 60 }).notNull().default('Option A'),
    status: treatmentPlanStatusEnum('status').notNull().default('draft'),
    totalEstimate: integer('total_estimate').notNull().default(0),
    discountTotal: integer('discount_total').notNull().default(0),
    notes: text('notes'),
    presentedAt: timestamp('presented_at', { withTimezone: true }),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
    acceptedByName: varchar('accepted_by_name', { length: 180 }),
    signatureFileId: uuid('signature_file_id').references(() => files.id, { onDelete: 'set null' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('treatment_plans_clinic_patient_idx').on(
      table.clinicId,
      table.patientId,
      table.createdAt,
    ),
  ],
);

export const treatmentPlanItems = pgTable(
  'treatment_plan_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    planId: uuid('plan_id')
      .notNull()
      .references(() => treatmentPlans.id, { onDelete: 'cascade' }),
    procedureId: uuid('procedure_id').references(() => proceduresCatalog.id, {
      onDelete: 'set null',
    }),
    procedureCode: varchar('procedure_code', { length: 32 }),
    procedureName: varchar('procedure_name', { length: 180 }).notNull(),
    toothCode: varchar('tooth_code', { length: 4 }).$type<FdiToothCode | null>(),
    surface: varchar('surface', { length: 4 }).$type<ToothSurface | null>(),
    phaseNo: integer('phase_no').notNull().default(1),
    phaseTitle: varchar('phase_title', { length: 100 }).notNull().default('Phase 1'),
    sortOrder: integer('sort_order').notNull().default(0),
    qty: integer('qty').notNull().default(1),
    unitPrice: integer('unit_price').notNull().default(0),
    discount: integer('discount').notNull().default(0),
    lineTotal: integer('line_total').notNull().default(0),
    status: treatmentPlanItemStatusEnum('status').notNull().default('planned'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('treatment_plan_items_plan_idx').on(table.clinicId, table.planId)],
);

export type ProcedureCatalogRow = typeof proceduresCatalog.$inferSelect;
export type ChartEntryRow = typeof chartEntries.$inferSelect;
export type TreatmentPlanRow = typeof treatmentPlans.$inferSelect;
export type TreatmentPlanItemRow = typeof treatmentPlanItems.$inferSelect;
