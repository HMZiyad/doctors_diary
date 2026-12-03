DO $$ BEGIN
  CREATE TYPE chart_entry_type AS ENUM ('condition', 'treatment', 'note');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE chart_entry_status AS ENUM ('existing', 'planned', 'completed');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE treatment_plan_status AS ENUM ('draft', 'presented', 'accepted', 'in_progress', 'completed', 'declined');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE treatment_plan_item_status AS ENUM ('planned', 'in_progress', 'completed', 'cancelled');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS procedures_catalog (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  code varchar(32) NOT NULL,
  name varchar(180) NOT NULL,
  category varchar(40) NOT NULL,
  description text,
  default_price integer NOT NULL DEFAULT 0,
  est_material_cost integer NOT NULL DEFAULT 0,
  est_duration_min integer NOT NULL DEFAULT 30,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS procedures_catalog_clinic_code_uq ON procedures_catalog (clinic_id, code);
CREATE INDEX IF NOT EXISTS procedures_catalog_clinic_active_idx ON procedures_catalog (clinic_id, is_active);

CREATE TABLE IF NOT EXISTS chart_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  tooth_code varchar(4) NOT NULL,
  surface varchar(4) NOT NULL DEFAULT 'ALL',
  entry_type chart_entry_type NOT NULL,
  code varchar(60) NOT NULL,
  label varchar(160) NOT NULL,
  status chart_entry_status NOT NULL,
  note text,
  voided_entry_id uuid,
  void_reason text,
  visit_id uuid,
  dentist_id uuid REFERENCES users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS chart_entries_patient_recorded_idx ON chart_entries (clinic_id, patient_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS chart_entries_patient_tooth_idx ON chart_entries (clinic_id, patient_id, tooth_code);

CREATE TABLE IF NOT EXISTS treatment_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  dentist_id uuid REFERENCES users(id) ON DELETE SET NULL,
  title varchar(180) NOT NULL,
  option_label varchar(60) NOT NULL DEFAULT 'Option A',
  status treatment_plan_status NOT NULL DEFAULT 'draft',
  total_estimate integer NOT NULL DEFAULT 0,
  discount_total integer NOT NULL DEFAULT 0,
  notes text,
  presented_at timestamptz,
  accepted_at timestamptz,
  accepted_by_name varchar(180),
  signature_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS treatment_plans_clinic_patient_idx ON treatment_plans (clinic_id, patient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS treatment_plan_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  plan_id uuid NOT NULL REFERENCES treatment_plans(id) ON DELETE CASCADE,
  procedure_id uuid REFERENCES procedures_catalog(id) ON DELETE SET NULL,
  procedure_code varchar(32),
  procedure_name varchar(180) NOT NULL,
  tooth_code varchar(4),
  surface varchar(4),
  phase_no integer NOT NULL DEFAULT 1,
  phase_title varchar(100) NOT NULL DEFAULT 'Phase 1',
  sort_order integer NOT NULL DEFAULT 0,
  qty integer NOT NULL DEFAULT 1,
  unit_price integer NOT NULL DEFAULT 0,
  discount integer NOT NULL DEFAULT 0,
  line_total integer NOT NULL DEFAULT 0,
  status treatment_plan_item_status NOT NULL DEFAULT 'planned',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS treatment_plan_items_plan_idx ON treatment_plan_items (clinic_id, plan_id);

-- Row-Level Security for all Phase 3 clinical tables
ALTER TABLE procedures_catalog ENABLE ROW LEVEL SECURITY;
ALTER TABLE procedures_catalog FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS procedures_catalog_tenant_isolation ON procedures_catalog;
CREATE POLICY procedures_catalog_tenant_isolation ON procedures_catalog
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE chart_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE chart_entries FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS chart_entries_tenant_isolation ON chart_entries;
CREATE POLICY chart_entries_tenant_isolation ON chart_entries
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE treatment_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE treatment_plans FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS treatment_plans_tenant_isolation ON treatment_plans;
CREATE POLICY treatment_plans_tenant_isolation ON treatment_plans
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE treatment_plan_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE treatment_plan_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS treatment_plan_items_tenant_isolation ON treatment_plan_items;
CREATE POLICY treatment_plan_items_tenant_isolation ON treatment_plan_items
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON procedures_catalog, chart_entries, treatment_plans, treatment_plan_items TO dental_app;
