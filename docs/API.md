# Dental CRM API Documentation

Base URL (via reverse proxy): `/api/v1` (or direct in dev: `http://localhost:4000/v1`)

> **Error Response Format:** All errors return a consistent JSON structure:
>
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

| Method | Path            | Auth   | Description                                                           |
| ------ | --------------- | ------ | --------------------------------------------------------------------- |
| `GET`  | `/health`       | Public | Liveness probe (`status`, `service`, `uptimeSec`, `timestamp`)        |
| `GET`  | `/health/ready` | Public | Readiness probe checking PostgreSQL, Redis, and S3/MinIO connectivity |

---

## Authentication & Sessions (Phase 1)

| Method   | Path                       | Auth   | Description                                                                                                |
| -------- | -------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| `POST`   | `/v1/auth/register`        | Public | Create clinic + owner account + initial settings/chairs                                                    |
| `POST`   | `/v1/auth/login`           | Public | Sign in with email + password (5-attempt lockout, optional `clinicSlug`, returns 2FA challenge if enabled) |
| `POST`   | `/v1/auth/2fa/verify`      | Public | Complete 2FA sign-in with `challengeToken` and 6-digit TOTP code                                           |
| `POST`   | `/v1/auth/refresh`         | Public | Rotate refresh token (reads `httpOnly` cookie or body `refreshToken`)                                      |
| `POST`   | `/v1/auth/logout`          | Bearer | Revoke current session and clear refresh cookie                                                            |
| `POST`   | `/v1/auth/logout-all`      | Bearer | Revoke all active sessions for the current user                                                            |
| `GET`    | `/v1/auth/me`              | Bearer | Return current user, clinic profile, and role permissions                                                  |
| `GET`    | `/v1/auth/sessions`        | Bearer | List active sessions for the current user                                                                  |
| `DELETE` | `/v1/auth/sessions/:id`    | Bearer | Revoke a specific active session                                                                           |
| `POST`   | `/v1/auth/2fa/setup`       | Bearer | Generate encrypted TOTP secret, `otpauth://` URL, and QR data URL                                          |
| `POST`   | `/v1/auth/2fa/enable`      | Bearer | Verify 6-digit code and activate 2FA                                                                       |
| `POST`   | `/v1/auth/2fa/disable`     | Bearer | Verify current password + 6-digit code and disable 2FA                                                     |
| `POST`   | `/v1/auth/change-password` | Bearer | Change password and revoke all other sessions                                                              |
| `POST`   | `/v1/auth/forgot-password` | Public | Send 1-hour password reset email (Mailpit in dev)                                                          |
| `POST`   | `/v1/auth/reset-password`  | Public | Reset password with token and revoke active sessions                                                       |

---

## Clinic Settings, Team & Audit Log (Phase 1)

| Method   | Path                      | Auth / Permission | Description                                                                     |
| -------- | ------------------------- | ----------------- | ------------------------------------------------------------------------------- |
| `GET`    | `/v1/clinic`              | Bearer            | Read current clinic profile, tooth numbering system, chairs, and working hours  |
| `PATCH`  | `/v1/clinic`              | `clinic:manage`   | Update clinic profile, preferences, chairs, and working hours                   |
| `GET`    | `/v1/users`               | `users:manage`    | List non-deleted clinic team members                                            |
| `GET`    | `/v1/users/practitioners` | Bearer            | List active staff summaries for chair/schedule assignment                       |
| `POST`   | `/v1/users`               | `users:manage`    | Add a team member with an assigned role                                         |
| `PATCH`  | `/v1/users/:id`           | `users:manage`    | Update member name, role, or active status (protects last active owner)         |
| `DELETE` | `/v1/users/:id`           | `users:manage`    | Soft-delete member and revoke all active sessions                               |
| `GET`    | `/v1/audit-logs`          | `audit:read`      | Filterable clinic audit trail (`entity`, `action`, `userId`, `limit`, `offset`) |

---

## Patients, Medical History, Consents & Files (Phase 2)

| Method   | Path                                         | Auth / Permission  | Description                                                                     |
| -------- | -------------------------------------------- | ------------------ | ------------------------------------------------------------------------------- |
| `GET`    | `/v1/patients`                               | `patients:read`    | Search patients by name, phone, or chart number, with tag and archive filters   |
| `GET`    | `/v1/patients/check-duplicates`              | `patients:read`    | Detect duplicate patients by normalized phone digits or name + DOB              |
| `POST`   | `/v1/patients`                               | `patients:write`   | Create patient with auto-generated sequential `PT-xxxx` chart number            |
| `GET`    | `/v1/patients/:id`                           | `patients:read`    | Fetch patient overview with allergy/consult alert flags (logged to `audit_log`) |
| `PATCH`  | `/v1/patients/:id`                           | `patients:write`   | Update patient demographics, contacts, tags, and notes                          |
| `POST`   | `/v1/patients/:id/archive`                   | `patients:archive` | Soft-delete/archive patient record                                              |
| `POST`   | `/v1/patients/:id/restore`                   | `patients:archive` | Restore archived patient record                                                 |
| `GET`    | `/v1/patients/:id/medical-history`           | `patients:read`    | Read current medical history & allergies snapshot                               |
| `PUT`    | `/v1/patients/:id/medical-history`           | `patients:write`   | Update medical history and append immutable revision entry                      |
| `GET`    | `/v1/patients/:id/medical-history/revisions` | `patients:read`    | List medical history change log (who updated what and when)                     |
| `GET`    | `/v1/patients/:id/consents`                  | `patients:read`    | List signed digital consents                                                    |
| `POST`   | `/v1/patients/:id/consents`                  | `patients:write`   | Capture digital consent with drawn signature stored in MinIO/S3                 |
| `GET`    | `/v1/patients/:id/export`                    | `patients:read`    | Export patient profile, medical history, consents, and file metadata as JSON    |
| `GET`    | `/v1/patients/:patientId/files`              | `patients:read`    | List patient X-rays, photos, documents, and consent signatures                  |
| `POST`   | `/v1/files/upload`                           | `patients:write`   | Multipart upload (JPG, PNG, WebP, PDF up to 25 MB) to MinIO/S3                  |
| `GET`    | `/v1/files/:id/content`                      | `patients:read`    | Authenticated file stream from MinIO/S3 (logged to `audit_log`)                 |
| `DELETE` | `/v1/files/:id`                              | `patients:write`   | Soft-delete file record                                                         |

---

## Odontogram, Procedure Catalog & Treatment Plans (Phase 3)

| Method   | Path                                                  | Auth / Permission       | Description                                                                                |
| -------- | ----------------------------------------------------- | ----------------------- | ------------------------------------------------------------------------------------------ |
| `GET`    | `/v1/procedures`                                      | Bearer                  | List clinic procedure catalog (`query`, `category`, `includeInactive`)                     |
| `POST`   | `/v1/procedures`                                      | `procedures:manage`     | Create procedure with integer minor-unit fee and material cost                             |
| `PATCH`  | `/v1/procedures/:id`                                  | `procedures:manage`     | Update procedure fee, material cost, duration, or active state                             |
| `DELETE` | `/v1/procedures/:id`                                  | `procedures:manage`     | Deactivate procedure (`isActive: false`)                                                   |
| `GET`    | `/v1/patients/:patientId/chart`                       | `chart:read`            | Reconstruct patient odontogram (`?asOf=ISO` supported) + append-only event log             |
| `POST`   | `/v1/patients/:patientId/chart-entries`               | `chart:write`           | Append condition/treatment/note entries across selected teeth & surfaces                   |
| `POST`   | `/v1/patients/:patientId/chart-entries/:entryId/void` | `chart:write`           | Append a correction/void event referencing `entryId` with reason                           |
| `GET`    | `/v1/patients/:patientId/treatment-plans`             | `treatment_plans:read`  | List phased treatment plans for a patient                                                  |
| `GET`    | `/v1/patients/:patientId/treatment-plans/suggestions` | `treatment_plans:read`  | Suggest catalog procedures from active charted conditions/planned entries                  |
| `POST`   | `/v1/patients/:patientId/treatment-plans`             | `treatment_plans:write` | Create phased treatment plan with server-calculated minor-unit totals                      |
| `GET`    | `/v1/treatment-plans/:id`                             | `treatment_plans:read`  | Read single treatment plan with items                                                      |
| `PATCH`  | `/v1/treatment-plans/:id`                             | `treatment_plans:write` | Update plan details, items, or status                                                      |
| `POST`   | `/v1/treatment-plans/:id/accept`                      | `treatment_plans:write` | Capture patient signature into MinIO/S3 and mark plan accepted                             |
| `PATCH`  | `/v1/treatment-plans/:id/items/:itemId`               | `treatment_plans:write` | Update item status (`planned`/`in_progress`/`completed`/`cancelled`) and auto-advance plan |

---

## Appointments & Clinical Visits (Phase 4)

| Method  | Path                             | Auth / Permission         | Description                                                                                                |
| ------- | -------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET`   | `/v1/appointments`               | `appointments:read`       | List appointments in `[from, to]` filtered by dentist, chair, status, or patient                           |
| `GET`   | `/v1/appointments/queue`         | `appointments:read`       | Day-of check-in queue and chair/waiting counts (`?date=YYYY-MM-DD`)                                        |
| `GET`   | `/v1/appointments/:id`           | `appointments:read`       | Read single appointment with patient alert context                                                         |
| `POST`  | `/v1/appointments`               | `appointments:write`      | Create patient/blocked/recurring appointments with chair/dentist conflict check (`allowConflict` override) |
| `PATCH` | `/v1/appointments/:id`           | `appointments:write`      | Reschedule time/chair/dentist or update details with conflict detection                                    |
| `POST`  | `/v1/appointments/:id/status`    | `appointments:write`      | Transition status (`booked`, `confirmed`, `arrived`, `in_treatment`, `completed`, `no_show`, `cancelled`)  |
| `GET`   | `/v1/patients/:patientId/visits` | `clinical_notes:read`     | List patient encounters with procedures and addendums                                                      |
| `POST`  | `/v1/patients/:patientId/visits` | `clinical_notes:write`    | Create clinical visit, auto-recording tooth procedures to chart and completing linked plan items           |
| `GET`   | `/v1/visits/:id`                 | `clinical_notes:read`     | Read single visit (logged to `audit_log`)                                                                  |
| `PATCH` | `/v1/visits/:id`                 | `clinical_notes:write`    | Update draft visit (`409 CONFLICT` once finalized)                                                         |
| `POST`  | `/v1/visits/:id/finalize`        | `clinical_notes:finalize` | Lock visit for medico-legal integrity and mark linked appointment completed                                |
| `POST`  | `/v1/visits/:id/addendums`       | `clinical_notes:write`    | Append timestamped addendum to finalized clinical visit                                                    |

---

## Billing, Payments & Cash Closing (Phase 5)

| Method  | Path                               | Auth / Permission                                                   | Description                                                                                                       |
| ------- | ---------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `GET`   | `/v1/billing/summary`              | `billing:read`                                                      | Clinic summary (`todayCollected`, `monthCollected`, `totalOutstanding`, `overdueCount`)                           |
| `GET`   | `/v1/billing/cash-closing`         | `billing:read`                                                      | Breakdown of cash/card/bank/wallet receipts and closing status (`?date=YYYY-MM-DD`)                               |
| `POST`  | `/v1/billing/cash-closing`         | `billing:write`                                                     | Close daily cash drawer with counted cash and automatic variance recording                                        |
| `GET`   | `/v1/invoices`                     | `billing:read`                                                      | Filterable clinic invoice directory (`status`, `overdueOnly`, `query`, `patientId`)                               |
| `GET`   | `/v1/patients/:patientId/invoices` | `billing:read`                                                      | List patient invoices, payments, and installment schedules                                                        |
| `POST`  | `/v1/invoices`                     | `billing:write` (+ `billing:edit_prices` for custom fees/discounts) | Create sequential `INV-xxxx` invoice with minor-unit tax & total calculation                                      |
| `GET`   | `/v1/invoices/:id`                 | `billing:read`                                                      | Read single invoice with line items, payment ledger, and installments                                             |
| `PATCH` | `/v1/invoices/:id`                 | `billing:write`                                                     | Update `draft` invoice (`409 CONFLICT` once issued/paid/void)                                                     |
| `POST`  | `/v1/invoices/:id/issue`           | `billing:write`                                                     | Issue a draft invoice                                                                                             |
| `POST`  | `/v1/invoices/:id/void`            | `billing:void`                                                      | Void an unpaid invoice with required audit reason                                                                 |
| `POST`  | `/v1/invoices/:id/payments`        | `billing:write`                                                     | Record idempotent payment (`Idempotency-Key` or `idempotencyKey`), generate `RCP-xxxx`, and allocate installments |
| `POST`  | `/v1/payments/:paymentId/reverse`  | `billing:void`                                                      | Append immutable negative reversal receipt and recompute invoice/installments                                     |
| `POST`  | `/v1/invoices/:id/installments`    | `billing:write`                                                     | Split invoice total losslessly into scheduled installments via `allocateInstallments`                             |

---

## Clinic Operations: Expenses, Equipment, Inventory & Lab Cases (Phase 6)

| Method   | Path                                    | Auth / Permission | Description                                                                                      |
| -------- | --------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------ |
| `GET`    | `/v1/operations/alerts`                 | `inventory:read`  | Alert counts for low stock, expiring batches, overdue equipment service, and overdue lab cases   |
| `GET`    | `/v1/expenses/summary`                  | `expenses:read`   | Current-month clinic expense total and breakdown by category                                     |
| `GET`    | `/v1/expenses`                          | `expenses:read`   | Filterable clinic expense ledger (`category`, `from`, `to`, `query`)                             |
| `POST`   | `/v1/expenses`                          | `expenses:write`  | Record clinic expense with category, vendor, method, recurrence, and optional `receiptFileId`    |
| `DELETE` | `/v1/expenses/:id`                      | `expenses:write`  | Soft-delete expense entry                                                                        |
| `POST`   | `/v1/expenses/receipt`                  | `expenses:write`  | Upload expense receipt image/PDF to MinIO/S3                                                     |
| `GET`    | `/v1/expenses/receipts/:fileId/content` | `expenses:read`   | Stream uploaded expense receipt securely                                                         |
| `GET`    | `/v1/equipment`                         | `inventory:read`  | List equipment with warranty & maintenance-due flags                                             |
| `POST`   | `/v1/equipment`                         | `inventory:write` | Register equipment with serial number, chair assignment, warranty, and service interval          |
| `PATCH`  | `/v1/equipment/:id`                     | `inventory:write` | Update equipment details or status                                                               |
| `GET`    | `/v1/equipment/:id/logs`                | `inventory:read`  | List maintenance and calibration history                                                         |
| `POST`   | `/v1/equipment/:id/maintenance`         | `inventory:write` | Log maintenance service and advance next service due date                                        |
| `GET`    | `/v1/inventory`                         | `inventory:read`  | List consumables (low-stock surfaced first) with nearest batch expiry tracking                   |
| `POST`   | `/v1/inventory`                         | `inventory:write` | Add consumable item with low-stock threshold and unit cost                                       |
| `PATCH`  | `/v1/inventory/:id`                     | `inventory:write` | Update item metadata/threshold                                                                   |
| `GET`    | `/v1/inventory/:id/movements`           | `inventory:read`  | List immutable stock-in / stock-out / adjustment log                                             |
| `POST`   | `/v1/inventory/:id/movements`           | `inventory:write` | Record stock movement (`in`/`out`/`adjustment`) with batch & expiry and insufficient-stock guard |
| `GET`    | `/v1/lab-cases`                         | `inventory:read`  | List dental lab cases with patient and overdue flags                                             |
| `POST`   | `/v1/lab-cases`                         | `inventory:write` | Create dental lab case (`sent`) linked optionally to patient and teeth                           |
| `PATCH`  | `/v1/lab-cases/:id`                     | `inventory:write` | Advance lab case status (`sent` → `in_progress` → `received` → `fitted`)                         |

---

## Dashboard Analytics, Reports & Notifications (Phase 7)

| Method | Path                        | Auth / Permission                | Description                                                                                                                                             |
| ------ | --------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`  | `/v1/reports/dashboard`     | Authenticated user (role-scoped) | Monthly P&L summary (`reports:financial`) and clinical intake/utilization snapshot (`reports:clinical`/`patients:read`)                                 |
| `GET`  | `/v1/reports/notifications` | Authenticated user (role-scoped) | Live clinic notifications (low stock, expiring batches, overdue equipment/lab cases, overdue invoices, waiting reception queue)                         |
| `GET`  | `/v1/reports/financial`     | `reports:financial`              | Cash-flow time series, billed vs collected, net profit, dentist & procedure production, payment mix, expense breakdown, and 30/60/90+ receivables aging |
| `GET`  | `/v1/reports/clinical`      | `reports:clinical`               | New patients & referral sources, chair utilization, treatment plan acceptance, appointment outcomes, and common procedures                              |
| `GET`  | `/v1/reports/export`        | `reports:export`                 | Audit-logged RFC 4180 CSV download (`dataset=revenue\|expenses\|receivables\|procedures\|dentists`)                                                     |

---

## Communications, Reminders, Recall & Patient Portal (Phase 8)

| Method              | Path                                          | Auth / Permission                  | Description                                                                                                               |
| ------------------- | --------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET`               | `/v1/communications/templates`                | `patients:read`                    | List clinic SMS/WhatsApp/Email message templates                                                                          |
| `POST/PATCH/DELETE` | `/v1/communications/templates`                | `clinic:manage`                    | Create, update, or remove reusable message templates                                                                      |
| `GET`               | `/v1/communications/logs`                     | `patients:read`                    | Two-way inbox & outbound message log (`patientId`, `channel`, `category`)                                                 |
| `POST`              | `/v1/communications/send`                     | `patients:write`                   | Dispatch SMS/WhatsApp/Email message (email via SMTP/Mailpit) and log to inbox                                             |
| `POST`              | `/v1/communications/reminders/run`            | `appointments:write`               | Send deduplicated appointment reminders for upcoming bookings and enqueue BullMQ job                                      |
| `POST`              | `/v1/communications/campaigns`                | `patients:write`                   | Send segmented campaign (`all_opted_in`, `overdue_recall`, `unaccepted_plans`, `birthdays_this_month`) respecting opt-out |
| `GET/POST/PATCH`    | `/v1/communications/recalls`                  | `patients:read` / `patients:write` | Track hygiene/checkup recall queue with overdue prioritization                                                            |
| `POST`              | `/v1/portal/auth/request-otp`                 | Public (`@Public()`)               | Request 6-digit phone/email OTP for Patient Portal login                                                                  |
| `POST`              | `/v1/portal/auth/verify-otp`                  | Public (`@Public()`)               | Verify OTP and issue patient-scoped `typ: 'portal'` JWT & session                                                         |
| `POST`              | `/v1/portal/auth/logout`                      | `PortalAuthGuard`                  | Revoke active Patient Portal session                                                                                      |
| `GET`               | `/v1/portal/me`                               | `PortalAuthGuard`                  | Portal Home summary (next visit, invoices/balances, plans, aftercare, consents, shared files, inbox)                      |
| `POST`              | `/v1/portal/appointments/request`             | `PortalAuthGuard`                  | Book new appointment directly from Patient Portal                                                                         |
| `POST`              | `/v1/portal/appointments/:id/confirm\|cancel` | `PortalAuthGuard`                  | Confirm or cancel patient's own upcoming appointment                                                                      |
| `POST`              | `/v1/portal/treatment-plans/:id/approve`      | `PortalAuthGuard`                  | Digitally sign and approve presented treatment plan                                                                       |
| `POST`              | `/v1/portal/intake`                           | `PortalAuthGuard`                  | Submit pre-visit medical history & allergies                                                                              |
| `POST`              | `/v1/portal/consents`                         | `PortalAuthGuard`                  | Sign informed consent with drawn signature                                                                                |
| `POST`              | `/v1/portal/messages`                         | `PortalAuthGuard`                  | Send inbound two-way message to Clinic Inbox                                                                              |
| `GET`               | `/v1/portal/files/:fileId/content`            | `PortalAuthGuard`                  | Stream clinic-shared image/X-ray/document                                                                                 |

---

## Prescriptions & Enhanced Imaging (Phase 9)

| Method   | Path                                    | Auth / Permission      | Description                                                                                                                                         |
| -------- | --------------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET`    | `/v1/prescriptions/templates`           | `clinical_notes:read`  | List dental medication catalog & regimen templates                                                                                                  |
| `GET`    | `/v1/patients/:patientId/prescriptions` | `clinical_notes:read`  | List patient prescriptions with allergy warnings                                                                                                    |
| `POST`   | `/v1/patients/:patientId/prescriptions` | `clinical_notes:write` | Issue sequential `RX-xxxx` prescription with automatic patient allergy cross-checking                                                               |
| `DELETE` | `/v1/prescriptions/:id`                 | `clinical_notes:write` | Soft-delete prescription with audit trail                                                                                                           |
| `POST`   | `/v1/files/upload`                      | `patients:write`       | Upload file/radiograph with optional `toothCode`, `scanType` (`iopa`, `opg`, `bitewing`, `cbct`, `intraoral_photo`, `document`), and `capturedDate` |
| `PATCH`  | `/v1/files/:id`                         | `patients:write`       | Update `toothCode`, `scanType`, `capturedDate`, or `notes` tags on an uploaded image/document                                                       |
