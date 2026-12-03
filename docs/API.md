# Dental CRM API Documentation

Base URL (via reverse proxy): `/api/v1` (or direct in dev: `http://localhost:4000/v1`)

> **Error Response Format:** All errors return a consistent JSON structure:
> ```json
> {
>   "statusCode": 400,
>   "code": "VALIDATION_ERROR",
>   "message": "Plain-language explanation",
>   "details": [],
>   "requestId": "req-uuid",
>   "timestamp": "2026-12-03T10:00:00.000Z"
> }
> ```

---

## Health Endpoints (Phase 0)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/health` | Public | Liveness probe (`status`, `service`, `uptimeSec`, `timestamp`) |
| `GET` | `/health/ready` | Public | Readiness probe checking PostgreSQL, Redis, and S3/MinIO connectivity |

*(Subsequent phases will document Auth, Clinics, Patients, Dental Chart, Visits, Treatment Plans, Appointments, Billing, Clinic Operations, and Reports endpoints here, alongside Swagger at `/api/docs` in dev.)*
