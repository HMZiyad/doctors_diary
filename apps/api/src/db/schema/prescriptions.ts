import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { PrescriptionItemInput } from '@dental-crm/shared';
import { visits } from './appointments';
import { clinics, users } from './core';
import { patients } from './patients';

export const prescriptions = pgTable(
  'prescriptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    visitId: uuid('visit_id').references(() => visits.id, { onDelete: 'set null' }),
    dentistId: uuid('dentist_id').references(() => users.id, { onDelete: 'set null' }),
    rxNumber: varchar('rx_number', { length: 40 }).notNull(),
    diagnosis: varchar('diagnosis', { length: 300 }),
    items: jsonb('items').$type<PrescriptionItemInput[]>().notNull().default([]),
    allergyWarnings: jsonb('allergy_warnings').$type<string[]>().notNull().default([]),
    notes: text('notes'),
    prescribedAt: timestamp('prescribed_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('prescriptions_clinic_rx_uq').on(table.clinicId, table.rxNumber),
    index('prescriptions_clinic_patient_idx').on(
      table.clinicId,
      table.patientId,
      table.prescribedAt,
    ),
  ],
);

export type PrescriptionRow = typeof prescriptions.$inferSelect;
