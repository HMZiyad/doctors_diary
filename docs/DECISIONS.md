# Architectural Decisions Record (ADR)

This file records technical decisions made where the specifications left options open or required resolution.

---

## ADR-001: Backend Framework — NestJS Modular Monolith

- **Date:** 2026-12-03
- **Status:** Accepted
- **Context:** `dental-crm-system-design.md` (§2, §3) specifies a modular monolith in Node.js + TypeScript using either NestJS or Fastify.
- **Decision:** Use **NestJS** (Express default adapter, modular architecture) for `apps/api` and a standalone NestJS application context / BullMQ runner for `apps/api/src/worker.ts`.
- **Why:**
  - Built-in dependency injection, module encapsulation, guards, interceptors, and exception filters map directly to strict multi-tenancy (`clinic_id` context), RBAC enforcement, and audit logging.
  - Clean separation per domain module makes extracting services or adding P2/P3 modules later straightforward.
  - First-class WebSocket gateway support (`@nestjs/websockets`) and Swagger/OpenAPI integration.
- **Alternatives Considered:** Fastify standalone (lighter, less boilerplate, but requires assembling DI, validation, guards, and WS conventions manually).

---

## ADR-002: ORM and Migrations — Drizzle ORM + drizzle-kit

- **Date:** 2026-12-03
- **Status:** Accepted
- **Context:** `dental-crm-system-design.md` (§3) specifies Prisma or Drizzle for PostgreSQL 16+.
- **Decision:** Use **Drizzle ORM** with `pg` (`node-postgres`) and `drizzle-kit` SQL migrations.
- **Why:**
  - Zero native query-engine binaries, avoiding OpenSSL/musl compatibility friction in multi-stage Alpine Docker builds across `amd64` and `arm64` (Apple Silicon).
  - Direct SQL expressiveness for PostgreSQL Row-Level Security (`SET LOCAL app.current_clinic_id`), append-only event queries ("as of date" odontogram), and integer minor-unit aggregations.
  - Explicit SQL migration files (`apps/api/src/db/migrations/*.sql`) that are easy to review and verify for backward compatibility.
- **Alternatives Considered:** Prisma (great DX and schema ergonomics, but heavier runtime image footprint and requires raw SQL escape hatches for RLS policies and complex temporal queries).

---

## ADR-003: Multi-Tenancy Enforcement — Application Layer + PostgreSQL RLS

- **Date:** 2026-12-03
- **Status:** Accepted
- **Context:** Both `dental-crm-system-design.md` (§7) and engineering rules require `clinic_id` on every tenant-owned table, enforced in a central data-access layer and PostgreSQL RLS.
- **Decision:**
  - Enforce `clinic_id` at two layers:
    1. **Central `TenantDbService`** in `apps/api` that wraps database access in a transaction and executes `SET LOCAL app.current_clinic_id = '<uuid>'` before running queries, while always requiring explicit `clinicId` scoping in repository methods.
    2. **PostgreSQL Row-Level Security (RLS)** policies on all tenant-owned tables (`clinic_id = current_setting('app.current_clinic_id', true)::uuid`), paired with a non-superuser runtime DB role (`dental_app`) so RLS is never bypassed by `BYPASSRLS` in runtime queries.
- **Why:** Defense in depth ensures that even if a repository query omits a `WHERE clinic_id = ...` clause, PostgreSQL rejects or returns zero cross-tenant rows.
- **Alternatives Considered:** Application-level filtering only (simpler, but lacks database-level safety net).

---

## ADR-004: Testing Stack — Vitest + Supertest + Playwright + axe

- **Date:** 2026-12-03
- **Status:** Accepted
- **Context:** Tech stack lists Vitest/Jest, Playwright, and axe.
- **Decision:** Use **Vitest** across `packages/shared`, `packages/ui`, `apps/api` (unit & Supertest integration tests), and **Playwright + `@axe-core/playwright`** in `apps/web` for multi-viewport E2E and WCAG 2.2 AA accessibility audits.
- **Why:** Single fast test runner across TypeScript ESM/CJS packages with native TS support.
- **Alternatives Considered:** Jest (mature NestJS defaults, but slower and requires extra ESM/TS transform config across monorepo packages).

---

## ADR-005: Reverse Proxy — Nginx with WebSocket Support & Security Headers

- **Date:** 2026-12-03
- **Status:** Accepted
- **Context:** `dental-crm-system-requirements.md` (§3, §7.2, §9) suggests Nginx, Caddy, or Traefik and shows `nginx:stable-alpine` in the base compose example.
- **Decision:** Use **Nginx** (`nginx:1.27.4-alpine`) as the `proxy` service routing `/` to `web:3000` and `/api/` + `/socket.io/` to `api:4000`, with WebSocket upgrade headers and baseline security headers.
- **Why:** Predictable config, matches the reference `docker-compose.yml` in the requirements doc, and supports both local dev routing and production TLS termination templates.
- **Alternatives Considered:** Caddy (automatic Let's Encrypt in prod, documented as an optional alternative in Phase 8 deployment docs).

---

## ADR-006: Pinned S3-Compatible Container Image & WCAG AA Primary Button Contrast

- **Date:** 2026-12-03
- **Status:** Accepted
- **Context:** `docker.io/minio/minio` returned repository-not-found during Phase 0 image pulls, and `quay.io/minio/minio` tag listing required auth. Additionally, white text on `#0E9AA7` (`--color-primary` light mode) yields ~3.29:1 contrast, below WCAG 2.2 AA 4.5:1 for normal-size button text.
- **Decision:**
  1. Pin `bitnamilegacy/minio:2025.7.23-debian-12-r5` (multi-arch, non-root, `/bitnami/minio/data` volume) for local/self-hosted S3-compatible MinIO storage.
  2. Use `--color-primary-dark` (`#0A6F79`, >5.6:1 contrast with white text) for solid primary button backgrounds in light mode, and `#3CC3CF` with dark foreground (`#0B1820`) in dark mode, while keeping `#0E9AA7` / `#3CC3CF` as the primary brand accent token.
- **Alternatives Considered:** Chainguard `minio:latest` (no pinned semver/date tag on free tier without digest pinning).
