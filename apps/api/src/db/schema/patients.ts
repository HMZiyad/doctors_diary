import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type {
  ConsentType,
  EmergencyContact,
  ImagingScanType,
  PatientSex,
  ReferralSource,
  UpsertMedicalHistoryInput,
} from '@dental-crm/shared';
import { clinics, users } from './core';

export const fileKindEnum = pgEnum('file_kind', ['xray', 'photo', 'doc', 'consent']);

export const patients = pgTable(
  'patients',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    chartNumber: varchar('chart_number', { length: 32 }).notNull(),
    name: varchar('name', { length: 180 }).notNull(),
    dob: varchar('dob', { length: 10 }),
    sex: varchar('sex', { length: 32 }).$type<PatientSex | null>(),
    phone: varchar('phone', { length: 40 }).notNull(),
    email: varchar('email', { length: 255 }),
    address: text('address'),
    occupation: varchar('occupation', { length: 120 }),
    emergencyContact: jsonb('emergency_contact').$type<EmergencyContact | null>(),
    guardianName: varchar('guardian_name', { length: 180 }),
    guardianPhone: varchar('guardian_phone', { length: 40 }),
    referralSource: varchar('referral_source', { length: 40 }).$type<ReferralSource | null>(),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    notes: text('notes'),
    marketingOptIn: boolean('marketing_opt_in').notNull().default(true),
    photoFileId: uuid('photo_file_id'),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('patients_clinic_chart_uq').on(table.clinicId, table.chartNumber),
    index('patients_clinic_deleted_idx').on(table.clinicId, table.deletedAt),
    index('patients_clinic_phone_idx').on(table.clinicId, table.phone),
    index('patients_clinic_name_idx').on(table.clinicId, table.name),
  ],
);

export const medicalHistory = pgTable(
  'medical_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    allergies: jsonb('allergies').$type<string[]>().notNull().default([]),
    allergyNotes: text('allergy_notes'),
    conditions: jsonb('conditions').$type<string[]>().notNull().default([]),
    medications: jsonb('medications').$type<string[]>().notNull().default([]),
    previousDentalHistory: text('previous_dental_history'),
    habits: jsonb('habits').$type<string[]>().notNull().default([]),
    physicianConsultRequired: boolean('physician_consult_required').notNull().default(false),
    physicianNotes: text('physician_notes'),
    notes: text('notes'),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('medical_history_clinic_patient_uq').on(table.clinicId, table.patientId)],
);

export const medicalHistoryRevisions = pgTable(
  'medical_history_revisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    medicalHistoryId: uuid('medical_history_id')
      .notNull()
      .references(() => medicalHistory.id, { onDelete: 'cascade' }),
    changedFields: jsonb('changed_fields').$type<string[]>().notNull().default([]),
    snapshot: jsonb('snapshot').$type<UpsertMedicalHistoryInput>().notNull(),
    updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('medical_history_revisions_patient_idx').on(
      table.clinicId,
      table.patientId,
      table.createdAt,
    ),
  ],
);

export const files = pgTable(
  'files',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id').references(() => patients.id, { onDelete: 'set null' }),
    kind: fileKindEnum('kind').notNull(),
    storageKey: text('storage_key').notNull(),
    filename: varchar('filename', { length: 255 }).notNull(),
    mime: varchar('mime', { length: 120 }).notNull(),
    size: integer('size').notNull(),
    toothCode: varchar('tooth_code', { length: 4 }),
    scanType: varchar('scan_type', { length: 40 }).$type<ImagingScanType | null>(),
    capturedDate: varchar('captured_date', { length: 10 }),
    notes: text('notes'),
    uploadedBy: uuid('uploaded_by').references(() => users.id, { onDelete: 'set null' }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('files_clinic_patient_idx').on(table.clinicId, table.patientId, table.createdAt),
  ],
);

export const consents = pgTable(
  'consents',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 40 }).$type<ConsentType>().notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    content: text('content').notNull(),
    signedByName: varchar('signed_by_name', { length: 180 }).notNull(),
    signatureFileId: uuid('signature_file_id')
      .notNull()
      .references(() => files.id, { onDelete: 'restrict' }),
    signedAt: timestamp('signed_at', { withTimezone: true }).notNull().defaultNow(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('consents_clinic_patient_idx').on(table.clinicId, table.patientId, table.signedAt),
  ],
);

export type PatientRow = typeof patients.$inferSelect;
export type MedicalHistoryRow = typeof medicalHistory.$inferSelect;
export type MedicalHistoryRevisionRow = typeof medicalHistoryRevisions.$inferSelect;
export type FileRow = typeof files.$inferSelect;
export type ConsentRow = typeof consents.$inferSelect;
