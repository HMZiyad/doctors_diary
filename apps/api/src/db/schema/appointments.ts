import {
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
import type { AnesthesiaInput, VitalsInput } from '@dental-crm/shared';
import { chartEntries, proceduresCatalog, treatmentPlanItems } from './clinical';
import { clinics, users } from './core';
import { patients } from './patients';

export const appointmentStatusEnum = pgEnum('appointment_status', [
  'booked',
  'confirmed',
  'arrived',
  'in_treatment',
  'completed',
  'no_show',
  'cancelled',
]);

export const appointmentTypeEnum = pgEnum('appointment_type', [
  'regular',
  'emergency',
  'follow_up',
  'blocked',
]);

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id').references(() => patients.id, { onDelete: 'cascade' }),
    dentistId: uuid('dentist_id').references(() => users.id, { onDelete: 'set null' }),
    chairId: varchar('chair_id', { length: 64 }),
    appointmentType: appointmentTypeEnum('appointment_type').notNull().default('regular'),
    title: varchar('title', { length: 200 }),
    procedureId: uuid('procedure_id').references(() => proceduresCatalog.id, {
      onDelete: 'set null',
    }),
    treatmentPlanItemId: uuid('treatment_plan_item_id').references(() => treatmentPlanItems.id, {
      onDelete: 'set null',
    }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    durationMin: integer('duration_min').notNull().default(30),
    bufferAfterMin: integer('buffer_after_min').notNull().default(0),
    status: appointmentStatusEnum('status').notNull().default('booked'),
    arrivedAt: timestamp('arrived_at', { withTimezone: true }),
    seatedAt: timestamp('seated_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelReason: text('cancel_reason'),
    notes: text('notes'),
    recurrenceGroupId: uuid('recurrence_group_id'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('appointments_clinic_starts_idx').on(table.clinicId, table.startsAt, table.endsAt),
    index('appointments_clinic_patient_idx').on(table.clinicId, table.patientId, table.startsAt),
    index('appointments_clinic_dentist_idx').on(table.clinicId, table.dentistId, table.startsAt),
    index('appointments_clinic_chair_idx').on(table.clinicId, table.chairId, table.startsAt),
  ],
);

export const visits = pgTable(
  'visits',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    appointmentId: uuid('appointment_id').references(() => appointments.id, {
      onDelete: 'set null',
    }),
    dentistId: uuid('dentist_id').references(() => users.id, { onDelete: 'set null' }),
    assistantId: uuid('assistant_id').references(() => users.id, { onDelete: 'set null' }),
    visitDate: timestamp('visit_date', { withTimezone: true }).notNull().defaultNow(),
    chiefComplaint: text('chief_complaint'),
    examFindings: text('exam_findings'),
    diagnosis: text('diagnosis'),
    treatmentSummary: text('treatment_summary'),
    clinicalNotes: text('clinical_notes'),
    vitals: jsonb('vitals').$type<VitalsInput | null>(),
    anesthesia: jsonb('anesthesia').$type<AnesthesiaInput | null>(),
    postOpInstructions: text('post_op_instructions'),
    followUpDate: varchar('follow_up_date', { length: 10 }),
    followUpNotes: text('follow_up_notes'),
    finalizedAt: timestamp('finalized_at', { withTimezone: true }),
    finalizedBy: uuid('finalized_by').references(() => users.id, { onDelete: 'set null' }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('visits_clinic_patient_date_idx').on(table.clinicId, table.patientId, table.visitDate),
    index('visits_clinic_appointment_idx').on(table.clinicId, table.appointmentId),
  ],
);

export const visitProcedures = pgTable(
  'visit_procedures',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    visitId: uuid('visit_id')
      .notNull()
      .references(() => visits.id, { onDelete: 'cascade' }),
    procedureId: uuid('procedure_id').references(() => proceduresCatalog.id, {
      onDelete: 'set null',
    }),
    procedureCode: varchar('procedure_code', { length: 32 }),
    procedureName: varchar('procedure_name', { length: 180 }).notNull(),
    toothCode: varchar('tooth_code', { length: 4 }),
    surface: varchar('surface', { length: 4 }),
    qty: integer('qty').notNull().default(1),
    unitPrice: integer('unit_price').notNull().default(0),
    discount: integer('discount').notNull().default(0),
    lineTotal: integer('line_total').notNull().default(0),
    treatmentPlanItemId: uuid('treatment_plan_item_id').references(() => treatmentPlanItems.id, {
      onDelete: 'set null',
    }),
    chartEntryId: uuid('chart_entry_id').references(() => chartEntries.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('visit_procedures_visit_idx').on(table.clinicId, table.visitId)],
);

export const visitAddendums = pgTable(
  'visit_addendums',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    visitId: uuid('visit_id')
      .notNull()
      .references(() => visits.id, { onDelete: 'cascade' }),
    authorId: uuid('author_id').references(() => users.id, { onDelete: 'set null' }),
    content: text('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('visit_addendums_visit_idx').on(table.clinicId, table.visitId, table.createdAt),
  ],
);

export type AppointmentRow = typeof appointments.$inferSelect;
export type VisitRow = typeof visits.$inferSelect;
export type VisitProcedureRow = typeof visitProcedures.$inferSelect;
export type VisitAddendumRow = typeof visitAddendums.$inferSelect;
