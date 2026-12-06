# Dental CRM / Practice Management System

A multi-tenant, tablet- and phone-friendly Dental Clinic CRM built with Next.js, NestJS, PostgreSQL, Redis/BullMQ, and S3-compatible object storage (MinIO), running via Docker Compose.

## Prerequisites

- **Docker Engine** 24+ and **Docker Compose** v2.20+
- **Git** 2.30+
- **Make** (optional, for shortcuts)

_(Node.js, PostgreSQL, Redis, and MinIO run inside Docker containers and do not need to be installed on the host.)_

## Quick Start

1. Copy the environment file and adjust secrets if desired:
   ```bash
   cp .env.example .env
   ```
2. Start all services in development mode:
   ```bash
   make up
   # or: docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build -d
   ```
3. Run database migrations:
   ```bash
   make migrate
   ```
4. Open the application:
   - **Web App (via Nginx proxy):** http://localhost
   - **Web App (direct Next.js dev):** http://localhost:3000
   - **API Health (direct):** http://localhost:4000/health
   - **API Readiness:** http://localhost:4000/health/ready
   - **Mailpit UI (dev email catcher):** http://localhost:8025
   - **MinIO Console:** http://localhost:9001

## Useful Commands

| Command           | Description                                      |
| ----------------- | ------------------------------------------------ |
| `make up`         | Build and start all dev containers in background |
| `make down`       | Stop containers                                  |
| `make logs`       | Tail container logs                              |
| `make migrate`    | Apply Drizzle database migrations                |
| `make lint`       | Run ESLint across workspace                      |
| `make type-check` | Run TypeScript checks across workspace           |
| `make test`       | Run unit & integration tests                     |

## Architecture & Docs

- [System Design](docs/dental-crm-system-design.md)
- [Feature List](docs/dental-crm-feature-list.md)
- [UI/UX Documentation](docs/dental-crm-ui-ux-documentation.md)
- [System Requirements](docs/dental-crm-system-requirements.md)
- [Architecture Decisions](docs/DECISIONS.md)
- [API Reference](docs/API.md)
- [Changelog](docs/CHANGELOG.md)
