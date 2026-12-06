# Dental CRM: Detailed Feature List

**Priority legend:** 🟢 **P1** = MVP (must have to run a clinic) · 🟡 **P2** = Growth (retention, efficiency) · 🔵 **P3** = Differentiator (future-proofing, competitive edge)

---

## 1. Authentication, Users and Access Control

| Feature                                                                                       | Priority |
| --------------------------------------------------------------------------------------------- | -------- |
| Email + password login with secure hashing                                                    | 🟢       |
| Two-factor authentication (TOTP app, SMS/email fallback)                                      | 🟢       |
| Role-based access control: Owner, Dentist, Assistant, Receptionist, Accountant                | 🟢       |
| Custom permissions per role (e.g. hide clinical notes from receptionists, lock price editing) | 🟡       |
| Session management: auto-logout, view and revoke active sessions                              | 🟡       |
| Password reset and account lockout after failed attempts                                      | 🟢       |
| Per-user activity history                                                                     | 🟡       |
| Single sign-on (Google/Microsoft) for larger clinics                                          | 🔵       |
| IP / device restrictions for sensitive roles                                                  | 🔵       |

---

## 2. Clinic Setup and Settings

- 🟢 Clinic profile: name, logo, address, phone, registration/license numbers
- 🟢 Working hours, holidays, and closed days
- 🟢 Chairs/rooms setup and dentist assignment
- 🟢 Tooth numbering system selection (FDI, Universal, Palmer)
- 🟢 Currency, timezone, date format, and language settings
- 🟡 Tax/VAT configuration
- 🟡 Invoice and receipt branding (header, footer, signature, terms)
- 🟡 Custom fields on patient, visit, and invoice forms
- 🟡 Message and prescription templates
- 🔵 Multi-branch setup with per-branch settings and shared patient database
- 🔵 White-labeling (for reselling to other clinics)

---

## 3. Patient Management

### 3.1 Patient Profile

- 🟢 Registration: name, DOB, sex, phone, email, address, occupation, photo
- 🟢 Auto-generated patient ID / chart number
- 🟢 Emergency contact and guardian details (for minors)
- 🟢 Referral source (walk-in, friend, social media, ad, doctor referral)
- 🟢 Duplicate detection (same phone / similar name + DOB)
- 🟡 Family/household linking (shared billing, family discounts)
- 🟡 Patient tags and categories (VIP, anxious, special needs, orthodontic case)
- 🟡 Patient merge tool for duplicates
- 🟢 Soft delete and archive (never hard-delete clinical data)

### 3.2 Medical and Dental History

- 🟢 Medical history questionnaire: diabetes, hypertension, heart disease, bleeding disorders, pregnancy, etc.
- 🟢 Allergies (drugs, latex, anesthetics) with a **prominent alert banner** on every screen
- 🟢 Current medications
- 🟢 Previous dental history and complaints
- 🟡 Habits (smoking, betel/paan, bruxism, thumb sucking)
- 🟡 Medical alerts requiring physician consultation before treatment
- 🟢 History change tracking (who updated what and when)
- 🟡 Periodic history re-verification prompts (e.g. every 6/12 months)

### 3.3 Consents and Documents

- 🟢 Digital consent forms with signature capture (tablet/touch)
- 🟢 Consent templates per procedure type (extraction, root canal, implant, etc.)
- 🟢 Upload documents: IDs, referral letters, lab reports, insurance cards
- 🟡 Custom intake forms the patient fills out on a tablet or their own phone
- 🔵 QR-code check-in with pre-visit form completion

### 3.4 Search and Navigation

- 🟢 Fast global search (name, phone, patient ID)
- 🟡 Advanced filters (age, last visit date, treatment status, outstanding balance, tags)
- 🟡 Recently viewed patients
- 🟢 Single patient overview page: alerts, upcoming appointments, balance, last visit, active treatment plan

---

## 4. Dental Chart (Odontogram)

> The core of the product. It must be fast, accurate, and visually clear.

### 4.1 Chart Display

- 🟢 Interactive adult (32 teeth) and child/primary (20 teeth) dentition
- 🟢 Mixed dentition support
- 🟢 Per-tooth and **per-surface** selection (Mesial, Occlusal, Distal, Buccal, Lingual, Incisal)
- 🟢 Color/symbol coding for existing conditions, planned treatment, and completed treatment
- 🟢 Switchable numbering systems (FDI / Universal / Palmer) with internal canonical storage
- 🟡 Root view and crown view per tooth
- 🟡 Legend and customizable symbol set
- 🔵 3D tooth model view

### 4.2 Charting Entries

- 🟢 Record conditions: caries, missing, impacted, fractured, mobility grade, wear, etc.
- 🟢 Record existing restorations: fillings, crowns, bridges, implants, root canals, veneers
- 🟢 Record planned vs completed procedures on a tooth
- 🟢 Tooth notes (free text)
- 🟢 Multiple-tooth selection for bridges, dentures, quadrant/arch procedures
- 🟢 **Append-only history**: every change is a dated event, never silently overwritten
- 🟢 View the chart **as of any past date**
- 🟡 Side-by-side comparison of chart at two dates
- 🟡 Undo/redo and correction entries with reason

### 4.3 Periodontal Charting

- 🟡 Pocket depth, recession, bleeding on probing, mobility, furcation per tooth
- 🟡 Plaque index and gingival index tracking
- 🟡 Perio charts compared across visits with trend graphs
- 🔵 Voice-driven perio charting (hands-free)

### 4.4 Orthodontic Tracking

- 🟡 Orthodontic case record: appliance type, start date, expected duration
- 🟡 Visit-wise adjustment log (wire changes, elastics)
- 🟡 Progress photo series
- 🔵 Aligner tracking (stage / tray number)
- 🔵 Cephalometric analysis integration

---

## 5. Clinical Records and Visits

- 🟢 Visit/encounter record: chief complaint, examination findings, diagnosis, treatment done, advice
- 🟢 Procedures performed per visit, linked to tooth, surface, and price
- 🟢 Dentist and assistant assigned per visit
- 🟢 Clinical notes with timestamp and author
- 🟡 Note templates per procedure (e.g. root canal template with canal count, working length, obturation)
- 🟡 Locked/finalized notes with addendum-only edits (medico-legal safety)
- 🟡 Anesthesia record (type, dose, site)
- 🟡 Vitals recording (BP, pulse, temperature) where relevant
- 🟡 Post-operative instructions generated from templates
- 🟡 Follow-up flags ("review in 7 days")
- 🔵 Voice-to-notes dictation with AI-structured output
- 🔵 AI-generated visit summary

### 5.1 Diagnosis and Treatment Codes

- 🟡 Procedure code library (CDT or local equivalent)
- 🟡 ICD-10 diagnosis codes (optional)
- 🟡 Customizable procedure catalog per clinic

---

## 6. Treatment Planning

- 🟢 Create treatment plan from charted conditions (auto-suggest planned procedures)
- 🟢 Plan items: procedure, tooth, surface, price, discount
- 🟢 **Phased plans** (Phase 1: urgent, Phase 2: restorative, Phase 3: cosmetic)
- 🟢 Multiple plan options (Option A vs Option B) for patient decision
- 🟢 Plan status: draft → presented → accepted → in progress → completed
- 🟢 Print/PDF/share treatment plan and estimate with patient
- 🟢 Patient acceptance capture (signature)
- 🟢 Auto-link plan items to appointments and invoices
- 🟡 Track unaccepted plans and follow up with patients
- 🟡 Plan progress percentage and remaining cost
- 🟡 Pre-authorization tracking with insurers
- 🔵 Visual before/after treatment simulation
- 🔵 AI-suggested treatment sequences based on charted findings

---

## 7. Appointments and Scheduling

### 7.1 Calendar

- 🟢 Day / week / month views
- 🟢 Multi-dentist and multi-chair columns
- 🟢 Drag-and-drop rescheduling
- 🟢 Appointment duration based on procedure type
- 🟢 Color coding by status or procedure type
- 🟢 Appointment statuses: booked, confirmed, arrived, in treatment, completed, no-show, cancelled
- 🟢 Conflict detection (double-booking, dentist unavailable, chair busy)
- 🟡 Recurring appointments (orthodontic adjustments, multi-visit treatments)
- 🟡 Block time (leave, meetings, lunch, emergencies)
- 🟡 Dentist-specific working schedules and leave management
- 🟡 Buffer time and cleanup time between patients

### 7.2 Booking

- 🟢 Quick-book from patient profile or calendar
- 🟡 Online booking page (patient self-service with available slots)
- 🟡 Appointment request approval workflow
- 🟡 Waitlist with auto-fill when a slot opens
- 🟡 Emergency/walk-in slot handling
- 🔵 Smart scheduling suggestions (optimal slot based on duration and gaps)
- 🔵 Overbooking prediction based on no-show likelihood

### 7.3 Day-of Workflow

- 🟢 Check-in (arrived) and live patient queue
- 🟡 Waiting-room display screen
- 🟡 "Patient in chair" status visible across devices in real time
- 🟡 Chair-side notes view for the dentist (alerts, plan, today's procedure)

---

## 8. Billing and Payments

### 8.1 Invoicing

- 🟢 Invoice generated from completed visit procedures
- 🟢 Manual invoice and custom line items
- 🟢 Discounts (percentage / fixed), per item or per invoice, with approval rules
- 🟢 Taxes if applicable
- 🟢 Sequential invoice numbering
- 🟢 Invoice statuses: draft, issued, partially paid, paid, void
- 🟢 Print and PDF invoices/receipts
- 🟡 Credit notes and refunds
- 🟡 Advance payment/deposit handling
- 🟡 Prepaid treatment packages (e.g. whitening package)
- 🔵 E-invoicing compliance where required

### 8.2 Payments

- 🟢 Record payments: cash, card, bank transfer, mobile wallet
- 🟢 Partial payments with remaining balance tracking
- 🟢 **Installment plans** with schedule, due dates, and automatic reminders
- 🟢 Payment receipts
- 🟢 Daily cash closing / till reconciliation
- 🟡 Online payment links (via payment gateway)
- 🟡 Payment gateway integration
- 🟡 Auto-reconcile gateway payments
- 🟡 Overdue tracking and dunning reminders
- 🔵 Patient financing integration
- 🔵 Auto-charge on file for installments (where legal)

### 8.3 Insurance (if relevant to the market)

- 🟡 Insurance providers and policy records per patient
- 🟡 Coverage rules (percentage, annual max, waiting periods)
- 🟡 Claim creation, submission tracking, and status
- 🟡 Patient portion vs insurer portion split on invoice
- 🔵 Electronic claim submission and eligibility checks

### 8.4 Integrity and Safety

- 🟢 All money stored in integer minor units
- 🟢 Idempotent payment recording (no double-entry on retries)
- 🟢 Immutable financial history: corrections via reversal entries, never edits
- 🟢 Full audit trail on every financial change

---

## 9. Earnings, Reports and Analytics

### 9.1 Dashboard

- 🟢 Today's appointments, arrivals, and pending items
- 🟢 Today/month income and outstanding dues
- 🟢 Monthly revenue vs expenses vs profit
- 🟡 New patients this month and source breakdown
- 🟡 Treatment plan acceptance rate
- 🟡 Appointment utilization (chair-time used vs available)

### 9.2 Financial Reports

- 🟢 Revenue by day / month / year
- 🟢 Revenue by dentist
- 🟡 Revenue by procedure type
- 🟡 Collections vs billed (collection rate)
- 🟢 Outstanding receivables aging (30/60/90 days)
- 🟢 Expense reports by category and vendor
- 🟡 Profit & loss statement
- 🟡 Cash flow report
- 🟡 **Profit per procedure** (fee minus materials, lab, time cost)
- 🟡 Dentist commission and payout reports
- 🟡 Equipment ROI: revenue generated vs equipment cost
- 🟡 Export to Excel/CSV/PDF
- 🔵 Forecasting (projected revenue from accepted plans and recurring patients)
- 🔵 Custom report builder
- 🔵 Accountant access role and accounting software export

### 9.3 Clinical and Operational Analytics

- 🟡 Most common procedures and diagnoses
- 🟡 No-show and cancellation rates by patient, dentist, and time slot
- 🟡 Patient retention and recall compliance
- 🟡 Referral source ROI
- 🔵 Patient lifetime value
- 🔵 Churn prediction (patients likely to drop off)
- 🔵 Benchmarking against anonymized peer clinics

---

## 10. Expenses and Cost Management

### 10.1 Expense Tracking

- 🟢 Record expenses with category, amount, date, vendor, and payment method
- 🟢 Custom categories: rent, salaries, utilities, materials, lab fees, marketing, maintenance
- 🟢 Attach receipts (photo/PDF)
- 🟡 Recurring expenses (rent, subscriptions) with auto-entry
- 🟡 Budget per category with overspend alerts
- 🟡 Vendor management with contact details and payment history
- 🔵 Receipt OCR: photo in, expense auto-filled out

### 10.2 Equipment Management

- 🟢 Equipment register: name, model, serial number, purchase date, cost, supplier
- 🟢 Warranty tracking with expiry alerts
- 🟡 Maintenance and calibration schedules with reminders (autoclave tests, compressor service, X-ray checks)
- 🟡 Maintenance log with cost and technician
- 🟡 Depreciation calculation (straight-line / custom)
- 🟡 Equipment assignment to rooms/chairs
- 🟡 Breakdown/repair history
- 🟡 Document storage (manuals, invoices, warranty cards)
- 🔵 QR code labels for equipment
- 🔵 Replacement planning and lifecycle cost analysis

### 10.3 Inventory and Consumables

- 🟡 Item catalog: materials, anesthetics, burs, composites, impression materials, disposables
- 🟡 Stock levels with reorder thresholds and low-stock alerts
- 🟡 Batch and **expiry date** tracking with expiry alerts
- 🟡 Stock in/out movements with reasons
- 🟡 Auto-deduct typical consumables per procedure
- 🟡 Purchase orders and goods received notes
- 🟡 Stock count / audit tool
- 🟡 Supplier price comparison
- 🔵 Barcode scanning
- 🔵 Auto-reorder suggestions based on usage trends
- 🔵 Sterilization cycle logging and instrument tracking

### 10.4 Dental Lab Management

- 🟡 Lab vendor directory
- 🟡 Lab case tracking: sent, in progress, received, fitted
- 🟡 Case details: shade, material, tooth numbers, instructions, attachments
- 🟡 Due date reminders and overdue alerts
- 🟡 Lab cost per case, linked to patient treatment and profitability
- 🟡 Remake/adjustment tracking and cost
- 🔵 Digital lab prescription exchange
- 🔵 Integration with digital impression/scanner workflows

---

## 11. Prescriptions and Medication

- 🟢 Prescription writing with patient and dentist details
- 🟢 Drug database with dosage, frequency, duration, and instructions
- 🟢 Prescription templates (post-extraction, post-RCT, pain, infection)
- 🟢 Print/PDF prescriptions with clinic letterhead and doctor signature
- 🟡 Allergy and interaction warnings against patient history
- 🟡 Pediatric dose helper (weight-based)
- 🟡 Prescription history per patient
- 🔵 E-prescription sharing via messaging or pharmacy integration
- 🔵 AI-assisted medication safety checks

---

## 12. Imaging and Media

- 🟢 Upload and organize images per patient: intraoral photos, X-rays (IOPA, OPG, bitewing, CBCT reports)
- 🟢 Tag images by tooth, type, and date
- 🟢 Image viewer with zoom, rotate, brightness/contrast
- 🟡 Before/after comparison view
- 🟡 Annotations and measurements on images
- 🟡 Image timeline per patient
- 🟡 Import from intraoral cameras and sensors
- 🔵 DICOM viewer and storage
- 🔵 AI-assisted X-ray analysis (caries, bone loss, periapical lesions) as a second opinion
- 🔵 Automatic image-to-tooth association

---

## 13. Patient Communication and CRM

### 13.1 Reminders and Notifications

- 🟢 Appointment reminders (SMS / WhatsApp / email) with configurable timing
- 🟢 Confirm / reschedule / cancel via reply or link
- 🟡 Payment due reminders for installments and outstanding balances
- 🟡 Post-treatment care messages and follow-up check-ins
- 🟡 Medication/aftercare reminders

### 13.2 Recall and Retention

- 🟡 Automated recall system (6-month cleaning, orthodontic review, implant checkups)
- 🟡 Overdue-recall lists for the front desk to call
- 🟡 Lapsed-patient reactivation campaigns
- 🟡 Unaccepted treatment plan follow-ups
- 🟡 Birthday and festival greetings

### 13.3 Marketing

- 🟡 Patient segmentation (by treatment, age, last visit, spend)
- 🟡 Bulk SMS / WhatsApp / email campaigns with templates
- 🟡 Opt-in/opt-out management
- 🟡 Referral program tracking (rewards for referring patients)
- 🟡 Review request after visit with link to Google reviews
- 🟡 Feedback and satisfaction surveys with scoring
- 🔵 Campaign ROI tracking
- 🔵 Lead capture from website/social ads with automatic follow-up
- 🔵 Social media inquiry integration

### 13.4 Inbox

- 🟡 Unified two-way inbox (SMS, WhatsApp, email) linked to patient profiles
- 🟡 Message templates and quick replies
- 🔵 AI-suggested replies and auto-answering of FAQs
- 🔵 Chatbot for booking and basic questions

---

## 14. Patient Portal and Mobile App

- 🟡 Secure login (phone OTP or email)
- 🟡 View upcoming appointments; request, reschedule, or cancel
- 🟡 View invoices, balances, installment schedule, and pay online
- 🟡 View treatment plan and approve it
- 🟡 Download prescriptions, receipts, and reports
- 🟡 Fill intake forms and sign consents before visiting
- 🟡 View own X-rays and photos (clinic-controlled)
- 🔵 Native mobile apps (iOS/Android) with push notifications
- 🔵 Teledentistry: video consultation and photo-based remote screening
- 🔵 Family account management (parent managing children)
- 🔵 Loyalty points and membership plans

---

## 15. Staff Management

- 🟡 Staff profiles, roles, and contact details
- 🟡 Attendance and shift scheduling
- 🟡 Leave management
- 🟡 Payroll calculation (salary, bonuses, deductions)
- 🟡 Dentist commission rules (percentage of collections, per procedure, tiered)
- 🟡 Associate dentist payout statements
- 🟡 Task assignment and internal notes
- 🔵 Performance dashboards (production per dentist, patient satisfaction)
- 🔵 Training and credential/license expiry tracking

---

## 16. Security, Privacy and Compliance

- 🟢 Encryption in transit (TLS) and at rest
- 🟢 Strict tenant isolation (`clinic_id` on all data, enforced at database level)
- 🟢 Comprehensive audit log (who viewed, created, edited, or exported what, and when)
- 🟢 Role-based field/record access
- 🟢 Signed, expiring URLs for files and images
- 🟢 Automated daily backups with off-site copies
- 🟢 **Tested** restore procedure
- 🟡 Patient consent tracking for data use and marketing
- 🟡 Patient data export and deletion on request
- 🟡 Data retention policies
- 🟡 Breach detection alerts and incident response log
- 🟡 Compliance readiness for applicable law (HIPAA, GDPR, or local health-data regulations)
- 🔵 Field-level encryption for highly sensitive data
- 🔵 Anomaly detection (unusual access patterns or bulk exports)
- 🔵 Penetration testing and security certification (e.g. ISO 27001, SOC 2)

---

## 17. Platform, Integrations and Extensibility

- 🟢 Responsive web app, tablet-optimized for chairside use
- 🟡 Progressive Web App (installable, partial offline support)
- 🟡 Offline mode for the day's schedule and charts, with sync when back online
- 🟡 Data import tools (Excel/CSV, competitor software formats) with validation and preview
- 🟡 Data export tools (full clinic data export, no lock-in)
- 🟡 Multi-language UI (including right-to-left and local languages) and localized dates/numbers
- 🟡 Multi-currency support
- 🔵 Public REST API with API keys and scopes
- 🔵 Webhooks (appointment created, payment received, etc.)
- 🔵 Integrations: payment gateways, SMS/WhatsApp providers, accounting software, Google Calendar, lab systems, imaging devices
- 🔵 Plugin/marketplace architecture
- 🔵 Extend to other specialties (general medicine, ophthalmology, physiotherapy) via configurable modules
- 🔵 Multi-branch and franchise management with consolidated reporting

---

## 18. Usability and Performance Requirements

- 🟢 Most screens load in under 1 second; chart interactions feel instant
- 🟢 Minimal clicks for frequent tasks (add a procedure, record a payment, book a follow-up)
- 🟢 Large touch targets and glove-friendly design for chairside tablets
- 🟡 Keyboard shortcuts for reception staff
- 🟡 Dark mode and adjustable text size
- 🟡 Onboarding wizard and sample data
- 🟡 In-app help, tooltips, and tutorial videos
- 🟢 Clear error messages and safe autosave (no lost notes)
- 🟡 Accessibility (WCAG) basics

---

## 19. AI and Automation (Future-Proofing Layer)

| Feature                                                                     | Priority |
| --------------------------------------------------------------------------- | -------- |
| Voice dictation → structured clinical notes                                 | 🔵       |
| AI visit summaries and patient-friendly explanations of treatment plans     | 🔵       |
| X-ray analysis assistance (flag potential caries, bone loss, lesions)       | 🔵       |
| Treatment plan suggestions from chart findings                              | 🔵       |
| No-show prediction and smart overbooking                                    | 🔵       |
| Patient churn and recall-priority prediction                                | 🔵       |
| Smart inventory reorder predictions                                         | 🔵       |
| Natural-language reporting ("show me last quarter's revenue from implants") | 🔵       |
| Auto-categorization of expenses from receipts                               | 🔵       |
| Chatbot for patient bookings and FAQs                                       | 🔵       |
| Automatic insurance code suggestion                                         | 🔵       |

> **Note:** AI clinical features should always be framed as assistive, require dentist confirmation, and be logged in the audit trail.

---

## 20. Suggested Release Plan

### Release 1: MVP 🟢

Auth and roles · Clinic setup · Patients and medical history · Odontogram · Visits · Treatment plans · Appointments · Invoicing, payments, installments · Basic expenses and equipment register · Prescriptions · Image upload · Dashboard · Audit log and backups

### Release 2: Growth 🟡

Reminders and recall · Inventory and lab tracking · Detailed reports and profit-per-procedure · Staff and commission · Perio and ortho modules · Online booking · Patient portal · Data import/export · Multi-language · Insurance (if needed)

### Release 3: Differentiation 🔵

AI features · Teledentistry · Native mobile apps · Public API and integrations · Multi-branch · DICOM · Marketing automation · Advanced analytics · Plugin architecture

---

## 21. Open Questions to Decide Before Building

1. Target country and market: this drives payment methods, messaging channels, languages, and legal compliance.
2. Hosted SaaS vs self-hosted per clinic.
3. Is insurance workflow needed in the first market?
4. Is DICOM/X-ray integration needed for launch, or are image uploads enough?
5. Pricing model (per clinic, per dentist, per feature tier), which affects how modules are packaged.
