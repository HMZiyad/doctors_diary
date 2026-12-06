# Dental CRM: Initial System Design (v0.1)

## 1. Assumptions and Goals

- Start with **one clinic, multiple users**, but design for **multi-tenant** from day one (a `clinic_id` on every table).
- Build a **modular monolith** first. Microservices would be premature for a small team.
- Priorities: data safety, speed in the chair, correct money handling, and an audit trail for every clinical and financial change.

---

## 2. High-Level Architecture

```
 Web app (React/Next.js, PWA, tablet-friendly)      Patient portal (later)
              │                                              │
              └──────────────► API (REST + WebSocket) ◄──────┘
                                      │
        ┌──────────┬──────────┬───────┴───┬──────────┬──────────┐
     Patients   Chart &    Scheduling   Billing    Expenses &   Messaging
     & Records  Treatment                & Payments Inventory   & Recall
        └──────────┴──────────┴───────┬───┴──────────┴──────────┘
                                      │
          PostgreSQL        Redis (cache + job queue)       Object storage
      (primary data)        BullMQ workers (reminders,      (X-rays, photos,
                            reports, exports)                documents; S3-compatible)
```

---

## 3. Suggested Tech Stack

| Layer            | Choice                                                       | Why                                                                          |
| ---------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Backend          | Node.js + TypeScript (NestJS or Fastify)                     | Typed, modular, good ecosystem                                               |
| Database         | PostgreSQL                                                   | JSONB, strong constraints, row-level security. MariaDB/MySQL would also work |
| ORM / migrations | Prisma or Drizzle                                            | Safe schema evolution                                                        |
| Cache and queues | Redis + BullMQ                                               | Reminder jobs, report generation                                             |
| Frontend         | React/Next.js + Tailwind                                     | Fast UI, PWA for tablet use                                                  |
| Files            | S3-compatible storage (signed URLs)                          | Keeps large images out of the DB                                             |
| Auth             | Email + password with 2FA, JWT access + refresh tokens, RBAC | Secure and standard                                                          |
| Deploy           | Docker Compose, then scale out later                         | Simple to start                                                              |
| Observability    | Structured logs, error tracking, uptime checks               | Catch problems early                                                         |

---

## 4. Core Data Model

**Principle:** records are never silently overwritten. Clinical and financial data is append-only or soft-deleted, with audit logs.

```
clinics(id, name, settings, tooth_numbering_system[FDI|UNIVERSAL|PALMER], currency, timezone)
users(id, clinic_id, name, email, password_hash, role, is_active, totp_secret)
roles/permissions   -- owner, dentist, assistant, receptionist, accountant

patients(id, clinic_id, name, dob, sex, phone, email, address,
         emergency_contact, referral_source, notes, deleted_at)
medical_history(id, patient_id, allergies, conditions, medications, updated_by, updated_at)
consents(id, patient_id, type, signed_at, file_id)

-- Odontogram: append-only chart entries, current state derived
chart_entries(id, clinic_id, patient_id, tooth_code, surface[M|O|D|B|L|I|ALL],
              entry_type[condition|treatment|note], code, status[existing|planned|completed],
              visit_id, dentist_id, created_at)

procedures_catalog(id, clinic_id, code, name, default_price, est_material_cost, est_duration_min)
treatment_plans(id, patient_id, dentist_id, status[draft|presented|accepted|in_progress|done], total_estimate)
treatment_plan_items(id, plan_id, procedure_id, tooth_code, surface, phase_no, price, status)

appointments(id, clinic_id, patient_id, dentist_id, chair_id, starts_at, ends_at,
             status[booked|confirmed|arrived|in_treatment|completed|no_show|cancelled], reason)
visits(id, appointment_id, patient_id, dentist_id, clinical_notes, vitals, started_at, ended_at)
visit_procedures(id, visit_id, plan_item_id, procedure_id, tooth_code, surface, price, discount)

invoices(id, patient_id, visit_id, number, status[draft|issued|partial|paid|void], total, balance)
invoice_items(id, invoice_id, description, qty, unit_price, discount, tax)
payments(id, invoice_id, amount, method, reference, received_at, received_by)
installment_plans(id, invoice_id/plan_id, schedule...)

expense_categories(id, clinic_id, name)
expenses(id, clinic_id, category_id, amount, paid_at, vendor_id, note, receipt_file_id)
equipment(id, clinic_id, name, serial, purchase_date, cost, warranty_until, maintenance_interval_days)
maintenance_logs(id, equipment_id, date, cost, note)
inventory_items(id, clinic_id, name, unit, stock, reorder_level, expiry)
inventory_movements(id, item_id, qty_delta, reason, visit_id?)
lab_cases(id, patient_id, lab_vendor_id, type, sent_at, due_at, received_at, cost, status)

files(id, clinic_id, patient_id?, kind[xray|photo|doc], storage_key, mime, size, uploaded_by)
messages_log(id, patient_id, channel, template, status, sent_at)
audit_log(id, clinic_id, user_id, entity, entity_id, action, before, after, at, ip)
```

### Key Design Decisions

- **Money:** store as integers in minor units (e.g. paisa/cents), never floats. Payments are separate rows, and an invoice's balance is derived from them.
- **Odontogram:** `chart_entries` is an event log, so the chart can be shown as of any date, which is clinically and legally valuable. The "current chart" is a view or cache.
- **Tooth numbering:** store canonical **FDI** codes internally and convert to Universal or Palmer for display.
- **Profit per procedure:** `procedures_catalog.est_material_cost` plus inventory consumption gives real margin reports.

---

## 5. Key Workflows

1. **New patient:** intake form → profile + medical history + consent → initial chart.
2. **Treatment cycle:** examination → chart entries (planned) → treatment plan with price → patient accepts → appointments created per phase → each visit records completed procedures → chart entries flip to _completed_ → invoice items are auto-generated → payment or installment.
3. **Recall:** a nightly job finds patients due for checkups and enqueues SMS/WhatsApp/email messages.
4. **Month-end:** revenue minus expenses minus equipment depreciation, by dentist and by procedure.

---

## 6. API Design (REST, versioned)

```
POST /v1/auth/login            GET  /v1/patients?query=
GET  /v1/patients/:id          GET  /v1/patients/:id/chart
POST /v1/patients/:id/chart-entries
POST /v1/treatment-plans       POST /v1/appointments
POST /v1/visits/:id/complete   POST /v1/invoices/:id/payments
GET  /v1/reports/revenue?from=&to=&groupBy=dentist|procedure
```

- Add **WebSockets** for live updates (e.g. the receptionist sees "patient in chair 2 is done").
- Use **idempotency keys** on payment endpoints.

---

## 7. Security and Compliance

- Every query is scoped by `clinic_id`, enforced in a data-access layer and ideally with Postgres row-level security.
- RBAC (e.g. receptionists can't see clinical notes, assistants can't edit prices).
- Encryption in transit (TLS) and at rest; encrypt sensitive fields; signed, expiring URLs for files.
- Audit log of every read of sensitive records and every write.
- Daily automated backups, off-site copy, and a **tested** restore procedure.
- Data export and deletion tooling for patient requests.

---

## 8. Non-Functional Targets

- Chart and patient screens load in under 1 second.
- 99.5%+ uptime (and offline-tolerant PWA caching for today's appointments later on).
- Zero tolerance for lost payments: DB transactions and idempotency everywhere money moves.

---

## 9. Build Order

1. Auth, clinics, users, roles, audit log
2. Patients, medical history, file uploads
3. Odontogram, procedure catalog, treatment plans
4. Appointments and visits
5. Invoices, payments, installments
6. Expenses, equipment, inventory
7. Dashboard and reports
8. Reminders and recall, then the patient portal

---

## 10. Open Decisions

- **Market and payment/messaging providers** (affects integrations)
- **Hosted SaaS vs. self-hosted per clinic**, since this changes deployment, backups, and pricing
- **Languages** the UI must support
- **Whether X-ray (DICOM) viewing is needed in v1** or can wait
