# Changelog

All notable changes to this project will be documented in this file.

## [0.10.0] - Phase 9: Prescriptions & Enhanced Imaging

- Added shared Phase 9 Zod contracts (`packages/shared/src/prescriptions.ts`) and extended `files.ts` with dental drug catalog/regimen templates, `detectPrescriptionAllergyWarnings`, and `toothCode`/`scanType`/`capturedDate` radiograph tags.
- Added `prescriptions` PostgreSQL table (`RX-xxxx` sequential numbering + Row-Level Security) and `files` imaging metadata columns (`0008_phase9_prescriptions_imaging.sql`) with seeded demo Rx data (`RX-1001`).
- Implemented NestJS `PrescriptionsModule` with automatic medical-history allergy warning checks, extended `FilesModule` metadata tagging (`POST /v1/files/upload` & `PATCH /v1/files/:id`), and exposed patient prescriptions inside `PortalService`.
- Built Patient `Prescriptions` workspace tab (template loader, quick drug picker, live allergy warnings, printable clinic letterhead Rx), upgraded `FilesTab` with interactive X-ray viewer (zoom, rotate, brightness/contrast) + Before/After image comparison, and added Patient Portal Rx display.

## [0.9.0] - Phase 8: Reminders, Recall, Communications & Patient Portal

- Added shared Phase 8 Zod contracts and DTOs (`packages/shared/src/communications.ts`) for message templates, communication inbox/logs, recall rules, campaigns, and Patient Portal OTP auth & self-service actions.
- Added `message_templates`, `communication_logs`, `recall_rules`, `patient_portal_otps`, `patient_portal_sessions`, and `patients.marketing_opt_in` with Row-Level Security (`0007_phase8_reminders_recall_portal.sql`) and Phase 8 demo seed data.
- Implemented NestJS `CommunicationsModule` (templates, automated deduplicated appointment reminders, recall queue, opt-in-aware segmented campaigns, SMTP/Mailpit email delivery, and BullMQ `communications-reminders` worker queue) and `PortalModule` (`@Public()` OTP auth + isolated `PortalAuthGuard` + self-service booking, confirm/cancel, plan approval, pre-visit intake, digital consent, shared files, and two-way clinic messaging).
- Built `/messages` CRM workspace (`Recall Queue`, `Reminders & Campaigns`, `Two-Way Inbox`, `Templates`) and standalone mobile-first `/portal` Patient Portal (OTP login, personalized home, step-by-step intake & signature consent wizard, plan approval, and clinic chat).

## [0.8.0] - Phase 7: Dashboard Analytics & Reports

- Added shared Phase 7 Zod report filter/export contracts and typed DTOs (`packages/shared/src/reports.ts`) for financial cash flow, receivables aging, clinical utilization, dashboard snapshots, and clinic notifications.
- Implemented NestJS `ReportsModule` (`GET /v1/reports/financial`, `GET /v1/reports/clinical`, `GET /v1/reports/dashboard`, `GET /v1/reports/notifications`, and audit-logged CSV export `GET /v1/reports/export`) with strict RBAC (`reports:financial`, `reports:clinical`, `reports:export`) and PostgreSQL Row-Level Security isolation.
- Built `/reports` analytics workspace with date range presets (`Today`, `This week`, `This month`, `This quarter`, `This year`, `Custom`), dentist filtering, plain-language summary banners, charts with accessible data-table toggles, 30/60/90+ aging receivables debtors list, CSV export downloads, and print/PDF layout.
- Upgraded Home dashboard with live Monthly Performance metrics and replaced the header notification bell toast with a real-time role-scoped Notifications drawer (`AppShell`).

## [0.7.0] - Phase 6: Expenses, Equipment, Inventory & Lab Cases

- Added shared Phase 6 Zod contracts (`packages/shared`) for clinic expenses, equipment maintenance, inventory consumables/batch movements, and dental lab cases.
- Added `expenses`, `equipment`, `equipment_maintenance_logs`, `inventory_items`, `stock_movements`, and `lab_cases` PostgreSQL tables with Row-Level Security (`0006_phase6_operations.sql`) and Phase 6 demo seed data.
- Extended `FilesService` with `uploadClinicDocument` for receipt uploads and built NestJS `OperationsModule` covering expenses + MinIO receipt storage, equipment warranty & maintenance scheduling, batch/expiry inventory ledger with low-stock sorting and negative-stock prevention, and lab case tracking.
- Built `/clinic` operations workspace (Inventory with stock bars & reorder triggers, Equipment cards & service logs, Desktop Kanban / Mobile list Lab Cases board, Expenses with receipt upload/preview), plus Home Operations Alerts card and Quick Actions `"Add expense"` shortcut.

## [0.6.0] - Phase 5: Invoices, Payments, Installments & Daily Cash Closing

- Added shared Phase 5 Zod schemas and DTOs (`packages/shared`) for sequential invoices, minor-unit line/invoice discounts and basis-point tax, idempotent payments, immutable payment reversals, installment schedules, and daily till closing.
- Added `invoices`, `invoice_items`, `payments`, `installment_plans`, `installment_items`, and `daily_cash_closings` PostgreSQL tables with Row-Level Security (`0005_phase5_billing_payments.sql`) and Phase 5 demo invoices/receipt/installment seed data.
- Implemented NestJS `BillingModule` with advisory-locked sequential `INV-xxxx` / `RCP-xxxx` numbering, `Idempotency-Key` conflict protection, immutable reversal ledger, lossless `allocateInstallments` auto-allocation, `billing:edit_prices` enforcement, Owner-only `billing:void`, and daily cash reconciliation.
- Built `/billing` clinic workspace with invoice directory, overdue filters, fast <=3-step payment recording with printable receipts, and Daily Cash Closing reconciliation, plus Patient `Billing` tab, live sticky `Balance Due` banner pill, and Home collections card.

## [0.5.0] - Phase 4: Appointments & Clinical Visits

- Added shared Phase 4 Zod contracts and clinical note templates (`packages/shared`) for multi-chair appointments, blocked time, recurring bookings, day-of check-in queue, vitals, anesthesia, and medico-legal visit notes/addendums.
- Added `appointments`, `visits`, `visit_procedures`, and `visit_addendums` PostgreSQL tables with Row-Level Security (`0004_phase4_appointments_visits.sql`) and Phase 4 demo schedule/visit seed data.
- Implemented NestJS `AppointmentsModule` (conflict detection across chair/dentist + buffer with emergency override, recurring series, day queue, status transitions) and `VisitsModule` (chart entry + treatment plan syncing, medico-legal `finalize` lock, append-only addendums, strict RBAC isolating clinical notes from receptionists).
- Built multi-chair Day / 7-day Week / Live Day-of Queue `/calendar` workspace with drag-and-drop & tap-to-book sheets, Patient `Visits & Notes` tab with clinical templates & printable post-op instructions, direct plan-to-appointment booking, and live Home Today Schedule card.

## [0.4.0] - Phase 3: Odontogram, Procedure Catalog & Treatment Plans

- Added shared Phase 3 Zod schemas and integer minor-unit helpers (`packages/shared`) for chart entries/voiding, procedure catalog, treatment plans, and `parseMajorToMinorUnits`/`formatMinorForInput`.
- Added `procedures_catalog`, append-only `chart_entries`, `treatment_plans`, and `treatment_plan_items` PostgreSQL tables with Row-Level Security (`0003_phase3_chart_procedures_plans.sql`), clinic-registration catalog seeding, and Phase 3 demo chart/plan seed data.
- Implemented NestJS `ProceduresModule`, `ChartModule` (multi-tooth/surface entry creation, historical `asOf` reconstruction, append-only void/correction events), and `TreatmentPlansModule` (chart-driven suggestions, phased estimates, signature acceptance, item progress tracking).
- Built interactive SVG Odontogram (`Adult`/`Primary`/`Mixed`, `Crown`/`Root` views, `FDI`/`Universal`/`Palmer` switcher, `As-of` date picker, multi-tooth selection, accessible list view, and undo toast), Settings Procedure Catalog tab, and Treatment Plans workspace with patient presentation/print and signature capture.

## [0.3.0] - Phase 2: Patients, Medical History, Consents & File Uploads

- Added shared Phase 2 Zod schemas and types (`packages/shared`) for patients, duplicate checks, medical history + revisions, consent templates/signatures, and file uploads.
- Added `patients`, `medical_history`, `medical_history_revisions`, `files`, and `consents` PostgreSQL tables with Row-Level Security (`0002_phase2_patients_files.sql`) and 3 seeded demo patients (`PT-1001`..`PT-1003`).
- Implemented NestJS `StorageModule` (MinIO/S3 auto-bucket & object streaming), `FilesModule` (multipart validation, upload, authenticated streaming, soft-delete), and `PatientsModule` (sequential chart IDs, search, duplicate checks, medical history revisions, digital consents, soft archive/restore, JSON export).
- Built responsive `/patients` directory, live global patient search in `AppShell`, and `/patients/[id]` overview with sticky medical allergy/consult alert banners, interactive medical history + change log, touch/mouse digital consent signature pad, and X-ray/photo/PDF file gallery.

## [0.2.0] - Phase 1: Auth, Clinic Setup, RBAC & Audit Log

- Added shared Phase 1 Zod validation schemas and TypeScript contracts (`packages/shared`) for auth, 2FA, clinic settings, chairs/working hours, team roles, and audit logs.
- Added `user_sessions` and `password_reset_tokens` PostgreSQL tables with Row-Level Security (`0001_phase1_auth_sessions.sql`) and idempotent demo seed data (`apps/api/src/db/seed.ts`).
- Implemented NestJS `AuthModule`, `ClinicsModule`, `UsersModule`, `AuditModule`, `JwtAuthGuard`, `PermissionsGuard`, scrypt password hashing, AES-256-GCM encrypted RFC 6238 TOTP 2FA, refresh token rotation with replay detection, 5-attempt lockout, and SMTP/Mailpit password reset emails.
- Built responsive auth pages (`/login`, 3-step `/register` clinic onboarding wizard, `/forgot-password`, `/reset-password`), role-aware `AppShell` navigation, personalized home dashboard, and `/settings` workspace (Clinic Profile, Chairs & Hours, Team & Roles, Security & 2FA, Audit Log).

## [0.1.0] - Phase 0: Foundation

- Initialized `pnpm` monorepo (`apps/api`, `apps/web`, `packages/config`, `packages/shared`, `packages/ui`).
- Added strict TypeScript, ESLint, Prettier, and Husky + lint-staged commit hooks.
- Added NestJS API + BullMQ worker entrypoints, fail-fast Zod env validation, Pino structured logging, and `/health` + `/health/ready` endpoints.
- Set up Drizzle ORM with PostgreSQL base schema (`clinics`, `users`, `audit_log`) and RLS foundation.
- Built light/dark design tokens, accessible core component kit (`packages/ui`), and responsive app shell (`apps/web`: bottom tabs / side rail / sidebar).
- Configured multi-stage non-root Dockerfiles, Docker Compose (base, dev, prod), Nginx proxy, Mailpit, MinIO, Redis, PostgreSQL, and GitHub Actions CI.
