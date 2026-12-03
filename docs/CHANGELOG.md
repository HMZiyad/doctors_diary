# Changelog

All notable changes to this project will be documented in this file.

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
