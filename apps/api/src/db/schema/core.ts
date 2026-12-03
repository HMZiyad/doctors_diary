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

export const userRoleEnum = pgEnum('user_role', [
  'owner',
  'dentist',
  'assistant',
  'receptionist',
  'accountant',
]);

export const toothNumberingSystemEnum = pgEnum('tooth_numbering_system', [
  'FDI',
  'UNIVERSAL',
  'PALMER',
]);

export const auditActionEnum = pgEnum('audit_action', [
  'create',
  'update',
  'delete',
  'read_sensitive',
  'export',
  'login',
  'logout',
]);

export interface ClinicSettingsJson {
  workingHours?: Record<string, { open: string; close: string; closed?: boolean }>;
  chairs?: Array<{ id: string; name: string; defaultDentistId?: string }>;
  dateFormat?: string;
  locale?: string;
  onboardingCompleted?: boolean;
}

export const clinics = pgTable(
  'clinics',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 200 }).notNull(),
    slug: varchar('slug', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 40 }),
    email: varchar('email', { length: 255 }),
    address: text('address'),
    licenseNumber: varchar('license_number', { length: 100 }),
    toothNumberingSystem: toothNumberingSystemEnum('tooth_numbering_system')
      .notNull()
      .default('FDI'),
    currency: varchar('currency', { length: 3 }).notNull().default('USD'),
    timezone: varchar('timezone', { length: 80 }).notNull().default('UTC'),
    settings: jsonb('settings').$type<ClinicSettingsJson>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('clinics_slug_uq').on(table.slug)],
);

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    name: varchar('name', { length: 160 }).notNull(),
    email: varchar('email', { length: 255 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    role: userRoleEnum('role').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    totpSecretEncrypted: text('totp_secret_encrypted'),
    totpEnabled: boolean('totp_enabled').notNull().default(false),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('users_clinic_email_uq').on(table.clinicId, table.email),
    index('users_clinic_idx').on(table.clinicId),
  ],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    clinicId: uuid('clinic_id')
      .notNull()
      .references(() => clinics.id, { onDelete: 'restrict' }),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    entity: varchar('entity', { length: 80 }).notNull(),
    entityId: varchar('entity_id', { length: 120 }).notNull(),
    action: auditActionEnum('action').notNull(),
    before: jsonb('before').$type<Record<string, unknown> | null>(),
    after: jsonb('after').$type<Record<string, unknown> | null>(),
    ip: varchar('ip', { length: 64 }),
    userAgent: text('user_agent'),
    requestId: varchar('request_id', { length: 100 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('audit_log_clinic_created_idx').on(table.clinicId, table.createdAt),
    index('audit_log_entity_idx').on(table.clinicId, table.entity, table.entityId),
  ],
);

export type ClinicRow = typeof clinics.$inferSelect;
export type UserRow = typeof users.$inferSelect;
export type AuditLogRow = typeof auditLog.$inferSelect;
