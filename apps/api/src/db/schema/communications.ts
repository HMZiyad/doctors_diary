import {
  boolean,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';
import type { MessageCategory, MessageChannel, RecallStatus } from '@dental-crm/shared';
import { appointments } from './appointments';
import { clinics, users } from './core';
import { patients } from './patients';

export const messageTemplates = pgTable(
  'message_templates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 120 }).notNull(),
    channel: varchar('channel', { length: 24 }).$type<MessageChannel>().notNull().default('sms'),
    category: varchar('category', { length: 40 })
      .$type<MessageCategory>()
      .notNull()
      .default('general'),
    subject: varchar('subject', { length: 200 }),
    body: text('body').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('message_templates_clinic_idx').on(table.clinicId, table.category)],
);

export const communicationLogs = pgTable(
  'communication_logs',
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
    channel: varchar('channel', { length: 24 }).$type<MessageChannel>().notNull().default('sms'),
    direction: varchar('direction', { length: 16 })
      .$type<'outbound' | 'inbound'>()
      .notNull()
      .default('outbound'),
    category: varchar('category', { length: 40 })
      .$type<MessageCategory>()
      .notNull()
      .default('general'),
    recipient: varchar('recipient', { length: 255 }).notNull(),
    subject: varchar('subject', { length: 200 }),
    body: text('body').notNull(),
    status: varchar('status', { length: 24 })
      .$type<'queued' | 'sent' | 'delivered' | 'failed'>()
      .notNull()
      .default('sent'),
    sentByUserId: uuid('sent_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('communication_logs_clinic_patient_idx').on(
      table.clinicId,
      table.patientId,
      table.sentAt,
    ),
    index('communication_logs_clinic_sent_idx').on(table.clinicId, table.sentAt),
  ],
);

export const recallRules = pgTable(
  'recall_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 180 }).notNull(),
    intervalMonths: integer('interval_months').notNull().default(6),
    dueDate: varchar('due_date', { length: 10 }).notNull(),
    status: varchar('status', { length: 24 }).$type<RecallStatus>().notNull().default('pending'),
    lastRemindedAt: timestamp('last_reminded_at', { withTimezone: true }),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('recall_rules_clinic_due_idx').on(table.clinicId, table.dueDate, table.status),
    index('recall_rules_clinic_patient_idx').on(table.clinicId, table.patientId),
  ],
);

export const patientPortalOtps = pgTable(
  'patient_portal_otps',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    identifier: varchar('identifier', { length: 255 }).notNull(),
    codeHash: varchar('code_hash', { length: 128 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('patient_portal_otps_lookup_idx').on(table.clinicId, table.patientId, table.createdAt),
  ],
);

export const patientPortalSessions = pgTable(
  'patient_portal_sessions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    patientId: uuid('patient_id')
      .notNull()
      .references(() => patients.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    userAgent: text('user_agent'),
    ip: varchar('ip', { length: 64 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('patient_portal_sessions_patient_idx').on(table.clinicId, table.patientId)],
);

export type MessageTemplateRow = typeof messageTemplates.$inferSelect;
export type CommunicationLogRow = typeof communicationLogs.$inferSelect;
export type RecallRuleRow = typeof recallRules.$inferSelect;
export type PatientPortalOtpRow = typeof patientPortalOtps.$inferSelect;
export type PatientPortalSessionRow = typeof patientPortalSessions.$inferSelect;
