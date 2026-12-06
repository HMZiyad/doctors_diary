# Dental CRM: System Requirements (Docker-Based)

**Version:** 0.1 · **Applies to:** local development, staging, and production

This document lists what you need to **build, run, and deploy** the Dental CRM using Docker. Versions are minimums or recommendations. Always prefer the current stable or LTS release and pin exact versions in your Dockerfiles.

---

## 1. Overview

Everything runs in containers, so the only things a developer or server really needs are **Docker** and **Git**. Node.js, PostgreSQL, and Redis live inside containers and don't need to be installed on the host.

```
                    ┌──────────────────────────────────────────┐
  Browser ───────►  │  Reverse proxy (Nginx / Caddy / Traefik) │  :80 / :443
                    └───────────────┬──────────────────────────┘
                                    │
              ┌─────────────────────┼──────────────────────┐
              ▼                     ▼                      ▼
        ┌──────────┐         ┌────────────┐         ┌────────────┐
        │ web      │         │ api        │         │ worker     │
        │ (Next.js)│         │ (Node/TS)  │         │ (BullMQ)   │
        └──────────┘         └─────┬──────┘         └─────┬──────┘
                                   │                      │
                 ┌─────────────────┼──────────────────────┤
                 ▼                 ▼                      ▼
          ┌────────────┐    ┌────────────┐         ┌────────────┐
          │ PostgreSQL │    │ Redis      │         │ MinIO / S3 │
          │ (data)     │    │ (cache,    │         │ (X-rays,   │
          │            │    │  queues)   │         │  files)    │
          └────────────┘    └────────────┘         └────────────┘
```

---

## 2. Host Requirements

### 2.1 Developer machine

| Item          | Minimum                                                                                                        | Recommended                                           |
| ------------- | -------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| **CPU**       | 4 cores (x86-64 or ARM64)                                                                                      | 8+ cores                                              |
| **RAM**       | 8 GB                                                                                                           | 16 GB or more                                         |
| **Free disk** | 30 GB                                                                                                          | 60 GB+ SSD (images, volumes, and caches grow quickly) |
| **OS**        | Windows 10/11 (64-bit, with WSL 2), macOS (Intel or Apple Silicon), or a modern Linux (Ubuntu, Debian, Fedora) | Linux or macOS, or Windows with WSL 2                 |
| **Internet**  | Needed to pull base images and packages                                                                        | Stable broadband                                      |

**Notes**

- **Windows:** enable virtualization in BIOS/UEFI, install WSL 2, and keep your project files **inside the WSL filesystem** (e.g. `~/projects`), not on `C:\`. Docker file watching and installs are much faster that way.
- **Docker Desktop memory:** allocate at least **4 GB** (6 to 8 GB is more comfortable) to Docker.
- **Apple Silicon (ARM64):** make sure images support `linux/arm64`, or build multi-arch images.

### 2.2 Required software (host)

| Software                                         | Version                                                             | Purpose                               |
| ------------------------------------------------ | ------------------------------------------------------------------- | ------------------------------------- |
| **Docker Engine** (or Docker Desktop)            | 24+ (current stable recommended)                                    | Runs containers                       |
| **Docker Compose** (v2 plugin: `docker compose`) | 2.20+                                                               | Orchestrates multi-container setup    |
| **Git**                                          | 2.30+                                                               | Version control                       |
| **Code editor**                                  | VS Code (with Dev Containers, Docker, ESLint extensions) or similar | Development                           |
| **Make** (optional)                              | any                                                                 | Shortcuts like `make up`, `make test` |

Verify your setup:

```bash
docker --version
docker compose version
git --version
```

### 2.3 Optional but useful on the host

- **Node.js (current LTS)**, only if you want to run tooling outside containers (editor integrations, scripts)
- **A database GUI** (DBeaver, TablePlus, pgAdmin) to inspect PostgreSQL
- **Postman / Bruno / Insomnia** for testing APIs
- **mkcert** for trusted local HTTPS certificates
- **Lazydocker** or **Docker Desktop dashboard** for monitoring containers

---

## 3. Container Services

| Service                   | Image (suggested)                                      | Purpose                                             | Exposed port (dev)    |
| ------------------------- | ------------------------------------------------------ | --------------------------------------------------- | --------------------- |
| `web`                     | `node:<LTS>-alpine` (build), then a slim runtime image | Next.js frontend                                    | 3000                  |
| `api`                     | `node:<LTS>-alpine`                                    | Backend REST/WebSocket API                          | 4000                  |
| `worker`                  | same image as `api`                                    | Background jobs: reminders, reports, exports        | none                  |
| `db`                      | `postgres:16` or newer (alpine)                        | Primary database                                    | 5432 (dev only)       |
| `redis`                   | `redis:7` or newer (alpine)                            | Cache and job queue                                 | 6379 (dev only)       |
| `minio`                   | `minio/minio`                                          | S3-compatible file storage for X-rays and documents | 9000 / 9001 (console) |
| `proxy`                   | `nginx`, `caddy`, or `traefik`                         | Reverse proxy, TLS, routing                         | 80 / 443              |
| `mailpit` (dev only)      | `axllent/mailpit`                                      | Catches outgoing emails locally                     | 8025                  |
| `pgadmin` (optional, dev) | `dpage/pgadmin4`                                       | Database UI                                         | 5050                  |

> **Production:** only the `proxy` should expose ports to the internet. The database, Redis, and MinIO must stay on a private Docker network.

---

## 4. Resource Requirements by Environment

### 4.1 Per-container estimates

| Service    | CPU              | RAM (typical)  | Notes                                 |
| ---------- | ---------------- | -------------- | ------------------------------------- |
| web        | 0.5 vCPU         | 256 to 512 MB  | Higher during builds                  |
| api        | 0.5 to 1 vCPU    | 256 to 512 MB  | Scale with traffic                    |
| worker     | 0.25 to 0.5 vCPU | 256 MB         | More if generating large reports/PDFs |
| PostgreSQL | 1 vCPU           | 512 MB to 2 GB | Memory helps query caching            |
| Redis      | 0.25 vCPU        | 128 to 256 MB  |                                       |
| MinIO      | 0.25 to 0.5 vCPU | 256 to 512 MB  |                                       |
| Proxy      | 0.1 vCPU         | 64 MB          |                                       |

### 4.2 Environment sizing

| Environment            | Use case                          | vCPU                                                                  | RAM               | Disk                       |
| ---------------------- | --------------------------------- | --------------------------------------------------------------------- | ----------------- | -------------------------- |
| **Local dev**          | One developer                     | 4 cores (host)                                                        | 8 to 16 GB (host) | 30 to 60 GB                |
| **Staging**            | Testing, demos                    | 2 vCPU                                                                | 4 GB              | 40 GB SSD                  |
| **Production: small**  | 1 to 3 clinics                    | 2 vCPU                                                                | 4 to 8 GB         | 80 GB SSD + backup storage |
| **Production: medium** | ~10 to 50 clinics                 | 4 vCPU                                                                | 8 to 16 GB        | 200 GB+ SSD                |
| **Production: large**  | 50+ clinics / multi-branch chains | Multiple nodes (separate DB, app, and storage), managed Postgres, CDN | Scale as needed   | Scale as needed            |

> These are starting points. Load-test with realistic data and watch real usage.

### 4.3 Storage planning

Medical images dominate storage. Rough estimates to plan with:

| Data type                  | Approx. size                   | Notes                      |
| -------------------------- | ------------------------------ | -------------------------- |
| Patient record (text data) | tens of KB                     | Negligible                 |
| Intraoral photo            | 1 to 5 MB                      | Compress on upload         |
| X-ray (IOPA/bitewing)      | 1 to 10 MB                     |                            |
| OPG / panoramic            | 5 to 20 MB                     |                            |
| CBCT/DICOM series          | 100 MB to several GB           | Only if DICOM is supported |
| Database per clinic        | ~100 MB to a few GB over years | Depends on volume          |

**Example:** a clinic with 3,000 active patients storing ~10 MB of images each, around 30 GB, plus database and backups. Plan **at least 3× the live size** for backups and growth.

---

## 5. Software Stack Inside Containers

| Layer             | Technology                                           | Version guidance                       |
| ----------------- | ---------------------------------------------------- | -------------------------------------- |
| Runtime           | Node.js                                              | Current **LTS** (pin an exact version) |
| Language          | TypeScript                                           | 5.x                                    |
| Backend framework | NestJS or Fastify                                    | Latest stable                          |
| Frontend          | React + Next.js                                      | Latest stable                          |
| Styling           | Tailwind CSS                                         | Latest stable                          |
| Database          | PostgreSQL                                           | **16+**                                |
| ORM / migrations  | Prisma or Drizzle                                    | Latest stable                          |
| Cache / queue     | Redis + BullMQ                                       | Redis **7+**                           |
| File storage      | MinIO (dev/self-hosted) or any S3-compatible service | Latest stable                          |
| Package manager   | pnpm (preferred) or npm                              | Pin via `corepack`                     |
| Testing           | Vitest/Jest, Playwright, axe                         | Latest stable                          |

---

## 6. Project Structure (Docker-Ready)

```
dental-crm/
├── apps/
│   ├── web/                  # Next.js frontend
│   │   └── Dockerfile
│   └── api/                  # Backend API + worker entrypoints
│       └── Dockerfile
├── packages/                 # Shared types, UI components, config
├── docker/
│   ├── nginx/                # Proxy config
│   └── postgres/init.sql     # Optional init scripts
├── docker-compose.yml        # Base services
├── docker-compose.dev.yml    # Dev overrides (hot reload, exposed ports)
├── docker-compose.prod.yml   # Production overrides
├── .env.example              # Documented environment variables
├── .dockerignore
├── Makefile                  # Handy shortcuts
└── docs/
```

---

## 7. Docker Setup Guidelines

### 7.1 Dockerfile best practices

- **Multi-stage builds:** build in one stage, copy only the output into a slim runtime stage
- **Pin versions:** use exact tags (e.g. `node:22.11-alpine`), never `latest`
- **Run as non-root:** create and use an unprivileged user
- **Use `.dockerignore`:** exclude `node_modules`, `.git`, `.env`, test files, and build artifacts
- **Layer caching:** copy `package.json` and the lockfile first, install dependencies, _then_ copy source
- **Healthchecks:** each service defines a `HEALTHCHECK`
- **Small images:** prefer alpine or slim bases (test native dependencies for compatibility)

**Example: API Dockerfile (multi-stage)**

```dockerfile
# ---- build stage ----
FROM node:22-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

# ---- runtime stage ----
FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S app && adduser -S app -G app
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules ./node_modules
COPY package.json ./
USER app
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost:4000/health || exit 1
CMD ["node", "dist/main.js"]
```

### 7.2 Example `docker-compose.yml` (base)

```yaml
services:
  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: ${DB_NAME}
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASSWORD}
    volumes:
      - pgdata:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U ${DB_USER} -d ${DB_NAME}']
      interval: 10s
      timeout: 5s
      retries: 5
    networks: [backend]
    restart: unless-stopped

  redis:
    image: redis:7-alpine
    command: ['redis-server', '--appendonly', 'yes']
    volumes:
      - redisdata:/data
    networks: [backend]
    restart: unless-stopped

  minio:
    image: minio/minio
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: ${MINIO_USER}
      MINIO_ROOT_PASSWORD: ${MINIO_PASSWORD}
    volumes:
      - miniodata:/data
    networks: [backend]
    restart: unless-stopped

  api:
    build: ./apps/api
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
      redis: { condition: service_started }
    networks: [backend, frontend]
    restart: unless-stopped

  worker:
    build: ./apps/api
    command: ['node', 'dist/worker.js']
    env_file: .env
    depends_on:
      db: { condition: service_healthy }
      redis: { condition: service_started }
    networks: [backend]
    restart: unless-stopped

  web:
    build: ./apps/web
    env_file: .env
    depends_on: [api]
    networks: [frontend]
    restart: unless-stopped

  proxy:
    image: nginx:stable-alpine
    ports: ['80:80', '443:443']
    volumes:
      - ./docker/nginx:/etc/nginx/conf.d:ro
    depends_on: [web, api]
    networks: [frontend]
    restart: unless-stopped

networks:
  frontend:
  backend:
    internal: true # not reachable from the internet

volumes:
  pgdata:
  redisdata:
  miniodata:
```

### 7.3 Dev vs production overrides

| Concern        | Development                        | Production                                |
| -------------- | ---------------------------------- | ----------------------------------------- |
| Source code    | Bind-mounted for hot reload        | Baked into the image                      |
| Ports          | DB/Redis/MinIO exposed for tooling | Only proxy exposes 80/443                 |
| Build target   | `dev` stage with dev dependencies  | `runtime` stage, minimal                  |
| Logging        | Verbose, human-readable            | Structured JSON, shipped to a log service |
| Secrets        | `.env` file (not committed)        | Docker secrets / secret manager           |
| Restart policy | `no` or `unless-stopped`           | `always` / `unless-stopped` + monitoring  |
| Emails         | Mailpit                            | Real SMTP provider                        |

Run with overrides:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

---

## 8. Configuration and Secrets

### 8.1 Environment variables (`.env.example`)

```env
# App
NODE_ENV=development
APP_URL=http://localhost:3000
API_URL=http://localhost:4000

# Database
DB_HOST=db
DB_PORT=5432
DB_NAME=dental_crm
DB_USER=dental
DB_PASSWORD=change-me

# Redis
REDIS_URL=redis://redis:6379

# Auth
JWT_ACCESS_SECRET=change-me
JWT_REFRESH_SECRET=change-me

# File storage (S3-compatible)
S3_ENDPOINT=http://minio:9000
S3_BUCKET=dental-files
S3_ACCESS_KEY=change-me
S3_SECRET_KEY=change-me

# Messaging (SMS / WhatsApp / email)
SMTP_HOST=mailpit
SMTP_PORT=1025
SMS_PROVIDER_KEY=
```

### 8.2 Rules

- **Never commit `.env`**; commit only `.env.example` with fake values
- Use **strong, unique secrets** per environment (generate with `openssl rand -base64 48`)
- In production, use **Docker secrets** or a secrets manager rather than plain environment files where possible
- Validate environment variables at startup (fail fast if one is missing)

---

## 9. Networking and Ports

| Port        | Service       | Exposure                              |
| ----------- | ------------- | ------------------------------------- |
| 80 / 443    | Reverse proxy | **Public** (production)               |
| 3000        | web           | Dev only (behind proxy in production) |
| 4000        | api           | Dev only (behind proxy in production) |
| 5432        | PostgreSQL    | **Never public**; dev-only mapping    |
| 6379        | Redis         | **Never public**; dev-only mapping    |
| 9000 / 9001 | MinIO         | Private; console restricted           |

- Use **separate Docker networks** (`frontend` for public-facing services and `backend` as internal-only)
- Terminate **TLS at the proxy** (Let's Encrypt via Caddy or Traefik, or certbot with Nginx)
- Enable **HTTP to HTTPS redirect**, HSTS, and sensible security headers
- Allow **WebSocket upgrades** in proxy config (for real-time features)

---

## 10. Production Server Requirements

| Item                    | Requirement                                                                       |
| ----------------------- | --------------------------------------------------------------------------------- |
| **OS**                  | Linux server: Ubuntu LTS or Debian stable (64-bit)                                |
| **Docker**              | Docker Engine + Compose plugin, installed from the official repository            |
| **Server access**       | SSH key-based login only; disable password login and root SSH                     |
| **Firewall**            | Allow only 22 (restricted), 80, 443; deny everything else (UFW or cloud firewall) |
| **Domain + DNS**        | A domain pointing to the server (A/AAAA records) for HTTPS                        |
| **TLS certificate**     | Let's Encrypt (auto-renewing) or a purchased certificate                          |
| **Time sync**           | NTP enabled (accurate timestamps matter for appointments and audit logs)          |
| **Timezone**            | Store everything in UTC; display in the clinic's timezone                         |
| **Swap**                | Small swap (1 to 2 GB) as a safety net on low-RAM servers                         |
| **Disk**                | SSD; monitor free space (alert at 80%)                                            |
| **Auto-updates**        | Unattended security updates for the host OS                                       |
| **Docker log rotation** | Configure `max-size` / `max-file` to avoid filling the disk                       |

**Docker log rotation example (`/etc/docker/daemon.json`)**

```json
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "5" }
}
```

---

## 11. Backup and Recovery Requirements

| What                    | How                                                               | Frequency                            | Retention       |
| ----------------------- | ----------------------------------------------------------------- | ------------------------------------ | --------------- |
| PostgreSQL              | `pg_dump` (logical) and/or WAL archiving (point-in-time recovery) | Daily full, continuous WAL (if used) | 30 days or more |
| File storage (MinIO/S3) | Bucket replication or scheduled sync                              | Daily                                | 30 days or more |
| Configuration           | Git (compose files, proxy config) plus encrypted secrets backup   | On every change                      | Permanent       |
| Docker volumes          | Snapshot at the host/provider level                               | Weekly                               | 4 weeks or more |

**Requirements**

- Store backups **off the server** (different provider or region) and **encrypt** them
- **Test restores regularly** (at least quarterly). An untested backup is not a backup
- Document the recovery procedure and target times (RTO/RPO), e.g. restore within 4 hours, lose at most 24 hours of data (tighten for production clinics)

---

## 12. Security Requirements

- Keep images **updated** and scan them (Trivy, Docker Scout, or Grype) in CI
- Run containers as **non-root**, with `read_only` filesystems where possible and dropped capabilities (`cap_drop: [ALL]`)
- Do **not** mount the Docker socket into app containers
- Set **resource limits** (`mem_limit`, `cpus`) so one container can't starve the others
- Keep database and Redis on **internal networks** with strong passwords; enable Redis authentication in production
- Encrypt data **in transit (TLS)** and **at rest** (encrypted disks or volumes)
- Enable **rate limiting** and basic WAF rules at the proxy
- Rotate secrets periodically and after any staff changes
- Keep an **audit log** and ship logs to a central location
- Follow healthcare data-protection laws applicable to your market (HIPAA, GDPR, or local regulations)

---

## 13. CI/CD Requirements

| Stage              | Tools / requirements                                                                                      |
| ------------------ | --------------------------------------------------------------------------------------------------------- |
| **Source control** | Git (GitHub/GitLab) with protected `main` branch and pull-request reviews                                 |
| **CI**             | GitHub Actions / GitLab CI: lint, type-check, unit tests, build images, security scans                    |
| **Image registry** | GitHub Container Registry, GitLab Registry, Docker Hub (private), or self-hosted                          |
| **Deploy**         | SSH + `docker compose pull && docker compose up -d`, or a tool like Watchtower/Portainer/Coolify/Dokploy  |
| **Migrations**     | Run automatically as a one-off job before the new version starts (and designed to be backward-compatible) |
| **Environments**   | Separate dev, staging, and production, with separate databases and secrets                                |
| **Rollback**       | Keep previous image tags so you can redeploy the last known-good version quickly                          |

---

## 14. Monitoring and Observability

| Need                    | Tooling (examples)                                                                  |
| ----------------------- | ----------------------------------------------------------------------------------- |
| **Uptime checks**       | UptimeRobot, Better Stack, or Uptime Kuma (self-hosted)                             |
| **Container metrics**   | cAdvisor + Prometheus + Grafana, or a hosted alternative                            |
| **Logs**                | Loki, ELK, or a hosted log service; structured JSON logs                            |
| **Error tracking**      | Sentry (frontend and backend)                                                       |
| **Database monitoring** | `pg_stat_statements`, slow query log, connection and disk alerts                    |
| **Alerts**              | Email/Telegram/Slack for: service down, disk > 80%, high error rate, failed backups |

---

## 15. Quick Start Checklist

### Developer setup

- [ ] Install Docker (with Compose v2) and Git
- [ ] (Windows) Enable WSL 2 and work inside the WSL filesystem
- [ ] Give Docker at least 4 GB RAM
- [ ] Clone the repo and copy `.env.example` to `.env`
- [ ] Run `docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build`
- [ ] Run database migrations and seed sample data
- [ ] Open `http://localhost:3000` (web) and `http://localhost:4000/health` (API)

### Production readiness

- [ ] Server provisioned (sized per section 4) with firewall and SSH hardening
- [ ] Domain + HTTPS configured with auto-renewal
- [ ] Strong secrets generated and stored securely
- [ ] Only the proxy exposes public ports
- [ ] Automated, encrypted, off-site backups running, with a **tested restore**
- [ ] Monitoring and alerts configured
- [ ] Log rotation and resource limits set
- [ ] CI/CD pipeline with image scanning and a rollback plan
- [ ] Compliance and privacy requirements reviewed for your market

---

## 16. Common Pitfalls to Avoid

| Pitfall                                           | Fix                                                                                     |
| ------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Slow file watching or builds on Windows           | Keep the project in WSL 2's filesystem, not `C:\`                                       |
| Database data lost after `docker compose down -v` | Use **named volumes** and never run `-v` in production                                  |
| "It works on my machine" differences              | Pin versions of images, Node, and the package manager                                   |
| Containers ending up running as root              | Add a `USER` directive and test permissions                                             |
| Exposing Postgres/Redis publicly                  | Use internal networks; publish ports only in dev                                        |
| Disk full from logs/images                        | Log rotation plus periodic `docker system prune` (carefully, never on volumes you need) |
| Migrations breaking live data                     | Back up before deploying; keep migrations backward-compatible                           |
| Running out of memory on a small VPS              | Set limits, add swap, and right-size services                                           |

---

_Living document: update as the architecture, hosting choice, and scale requirements become clearer._
