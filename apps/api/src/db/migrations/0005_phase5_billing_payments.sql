DO $$ BEGIN
  CREATE TYPE invoice_status AS ENUM ('draft', 'issued', 'partially_paid', 'paid', 'void');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_method AS ENUM ('cash', 'card', 'bank_transfer', 'mobile_wallet');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE payment_kind AS ENUM ('payment', 'reversal');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE installment_status AS ENUM ('pending', 'partial', 'paid', 'overdue');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  visit_id uuid REFERENCES visits(id) ON DELETE SET NULL,
  treatment_plan_id uuid REFERENCES treatment_plans(id) ON DELETE SET NULL,
  invoice_number varchar(40) NOT NULL,
  status invoice_status NOT NULL DEFAULT 'issued',
  currency varchar(3) NOT NULL DEFAULT 'USD',
  subtotal integer NOT NULL DEFAULT 0,
  discount_total integer NOT NULL DEFAULT 0,
  tax_total integer NOT NULL DEFAULT 0,
  total integer NOT NULL DEFAULT 0,
  amount_paid integer NOT NULL DEFAULT 0,
  balance_due integer NOT NULL DEFAULT 0,
  due_date varchar(10),
  issued_at timestamptz,
  voided_at timestamptz,
  void_reason text,
  voided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS invoices_clinic_number_uq ON invoices (clinic_id, invoice_number);
CREATE INDEX IF NOT EXISTS invoices_clinic_patient_idx ON invoices (clinic_id, patient_id, created_at DESC);
CREATE INDEX IF NOT EXISTS invoices_clinic_status_idx ON invoices (clinic_id, status);

CREATE TABLE IF NOT EXISTS invoice_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  procedure_id uuid REFERENCES procedures_catalog(id) ON DELETE SET NULL,
  procedure_code varchar(32),
  description varchar(220) NOT NULL,
  tooth_code varchar(4),
  surface varchar(4),
  qty integer NOT NULL DEFAULT 1,
  unit_price integer NOT NULL DEFAULT 0,
  discount integer NOT NULL DEFAULT 0,
  tax_rate_bp integer NOT NULL DEFAULT 0,
  tax_amount integer NOT NULL DEFAULT 0,
  line_total integer NOT NULL DEFAULT 0,
  visit_procedure_id uuid REFERENCES visit_procedures(id) ON DELETE SET NULL,
  treatment_plan_item_id uuid REFERENCES treatment_plan_items(id) ON DELETE SET NULL,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS invoice_items_invoice_idx ON invoice_items (clinic_id, invoice_id);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  receipt_number varchar(40) NOT NULL,
  kind payment_kind NOT NULL DEFAULT 'payment',
  reversed_payment_id uuid,
  amount integer NOT NULL,
  method payment_method NOT NULL,
  reference varchar(120),
  notes text,
  idempotency_key varchar(128) NOT NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS payments_clinic_idempotency_uq ON payments (clinic_id, idempotency_key);
CREATE UNIQUE INDEX IF NOT EXISTS payments_clinic_receipt_uq ON payments (clinic_id, receipt_number);
CREATE INDEX IF NOT EXISTS payments_clinic_invoice_idx ON payments (clinic_id, invoice_id, paid_at DESC);
CREATE INDEX IF NOT EXISTS payments_clinic_paid_at_idx ON payments (clinic_id, paid_at DESC);

CREATE TABLE IF NOT EXISTS installment_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  total_amount integer NOT NULL,
  installment_count integer NOT NULL,
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS installment_plans_clinic_invoice_uq ON installment_plans (clinic_id, invoice_id);

CREATE TABLE IF NOT EXISTS installment_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  plan_id uuid NOT NULL REFERENCES installment_plans(id) ON DELETE CASCADE,
  sequence_no integer NOT NULL,
  due_date varchar(10) NOT NULL,
  amount_due integer NOT NULL,
  amount_paid integer NOT NULL DEFAULT 0,
  status installment_status NOT NULL DEFAULT 'pending',
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS installment_items_plan_idx ON installment_items (clinic_id, plan_id, sequence_no);

CREATE TABLE IF NOT EXISTS daily_cash_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  closing_date varchar(10) NOT NULL,
  expected_cash integer NOT NULL DEFAULT 0,
  counted_cash integer NOT NULL DEFAULT 0,
  variance integer NOT NULL DEFAULT 0,
  cash_received integer NOT NULL DEFAULT 0,
  cash_reversed integer NOT NULL DEFAULT 0,
  card_total integer NOT NULL DEFAULT 0,
  bank_transfer_total integer NOT NULL DEFAULT 0,
  mobile_wallet_total integer NOT NULL DEFAULT 0,
  notes text,
  closed_by uuid REFERENCES users(id) ON DELETE SET NULL,
  closed_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS daily_cash_closings_clinic_date_uq ON daily_cash_closings (clinic_id, closing_date);

-- Row-Level Security for Phase 5 Billing & Payments tables
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoices FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS invoices_tenant_isolation ON invoices;
CREATE POLICY invoices_tenant_isolation ON invoices
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE invoice_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE invoice_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS invoice_items_tenant_isolation ON invoice_items;
CREATE POLICY invoice_items_tenant_isolation ON invoice_items
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payments_tenant_isolation ON payments;
CREATE POLICY payments_tenant_isolation ON payments
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE installment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE installment_plans FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS installment_plans_tenant_isolation ON installment_plans;
CREATE POLICY installment_plans_tenant_isolation ON installment_plans
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE installment_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE installment_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS installment_items_tenant_isolation ON installment_items;
CREATE POLICY installment_items_tenant_isolation ON installment_items
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE daily_cash_closings ENABLE ROW LEVEL SECURITY;
ALTER TABLE daily_cash_closings FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS daily_cash_closings_tenant_isolation ON daily_cash_closings;
CREATE POLICY daily_cash_closings_tenant_isolation ON daily_cash_closings
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON invoices, invoice_items, payments, installment_plans, installment_items, daily_cash_closings TO dental_app;
