# Changelog

All notable changes to this project will be documented in this file.

## [0.1.0] - Phase 0: Foundation
- Initialized `pnpm` monorepo (`apps/api`, `apps/web`, `packages/config`, `packages/shared`, `packages/ui`).
- Added strict TypeScript, ESLint, Prettier, and Husky + lint-staged commit hooks.
- Added NestJS API + BullMQ worker entrypoints, fail-fast Zod env validation, Pino structured logging, and `/health` + `/health/ready` endpoints.
- Set up Drizzle ORM with PostgreSQL base schema (`clinics`, `users`, `audit_log`) and RLS foundation.
- Built light/dark design tokens, accessible core component kit (`packages/ui`), and responsive app shell (`apps/web`: bottom tabs / side rail / sidebar).
- Configured multi-stage non-root Dockerfiles, Docker Compose (base, dev, prod), Nginx proxy, Mailpit, MinIO, Redis, PostgreSQL, and GitHub Actions CI.
