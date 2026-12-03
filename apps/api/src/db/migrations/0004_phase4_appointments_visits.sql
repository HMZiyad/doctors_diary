DO $$ BEGIN
  CREATE TYPE appointment_status AS ENUM (
    'booked',
    'confirmed',
    'arrived',
    'in_treatment',
    'completed',
    'no_show',
    'cancelled'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE appointment_type AS ENUM ('regular', 'emergency', 'follow_up', 'blocked');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid REFERENCES patients(id) ON DELETE CASCADE,
  dentist_id uuid REFERENCES users(id) ON DELETE SET NULL,
  chair_id varchar(64),
  appointment_type appointment_type NOT NULL DEFAULT 'regular',
  title varchar(200),
  procedure_id uuid REFERENCES procedures_catalog(id) ON DELETE SET NULL,
  treatment_plan_item_id uuid REFERENCES treatment_plan_items(id) ON DELETE SET NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  duration_min integer NOT NULL DEFAULT 30,
  buffer_after_min integer NOT NULL DEFAULT 0,
  status appointment_status NOT NULL DEFAULT 'booked',
  arrived_at timestamptz,
  seated_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  notes text,
  recurrence_group_id uuid,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS appointments_clinic_starts_idx ON appointments (clinic_id, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS appointments_clinic_patient_idx ON appointments (clinic_id, patient_id, starts_at);
CREATE INDEX IF NOT EXISTS appointments_clinic_dentist_idx ON appointments (clinic_id, dentist_id, starts_at);
CREATE INDEX IF NOT EXISTS appointments_clinic_chair_idx ON appointments (clinic_id, chair_id, starts_at);

CREATE TABLE IF NOT EXISTS visits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES appointments(id) ON DELETE SET NULL,
  dentist_id uuid REFERENCES users(id) ON DELETE SET NULL,
  assistant_id uuid REFERENCES users(id) ON DELETE SET NULL,
  visit_date timestamptz NOT NULL DEFAULT now(),
  chief_complaint text,
  exam_findings text,
  diagnosis text,
  treatment_summary text,
  clinical_notes text,
  vitals jsonb,
  anesthesia jsonb,
  post_op_instructions text,
  follow_up_date varchar(10),
  follow_up_notes text,
  finalized_at timestamptz,
  finalized_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS visits_clinic_patient_date_idx ON visits (clinic_id, patient_id, visit_date DESC);
CREATE INDEX IF NOT EXISTS visits_clinic_appointment_idx ON visits (clinic_id, appointment_id);

CREATE TABLE IF NOT EXISTS visit_procedures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  visit_id uuid NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  procedure_id uuid REFERENCES procedures_catalog(id) ON DELETE SET NULL,
  procedure_code varchar(32),
  procedure_name varchar(180) NOT NULL,
  tooth_code varchar(4),
  surface varchar(4),
  qty integer NOT NULL DEFAULT 1,
  unit_price integer NOT NULL DEFAULT 0,
  discount integer NOT NULL DEFAULT 0,
  line_total integer NOT NULL DEFAULT 0,
  treatment_plan_item_id uuid REFERENCES treatment_plan_items(id) ON DELETE SET NULL,
  chart_entry_id uuid REFERENCES chart_entries(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS visit_procedures_visit_idx ON visit_procedures (clinic_id, visit_id);

CREATE TABLE IF NOT EXISTS visit_addendums (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  visit_id uuid NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  author_id uuid REFERENCES users(id) ON DELETE SET NULL,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS visit_addendums_visit_idx ON visit_addendums (clinic_id, visit_id, created_at);

-- Row-Level Security for Phase 4 scheduling & clinical visit tables
ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointments FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS appointments_tenant_isolation ON appointments;
CREATE POLICY appointments_tenant_isolation ON appointments
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE visits FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS visits_tenant_isolation ON visits;
CREATE POLICY visits_tenant_isolation ON visits
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE visit_procedures ENABLE ROW LEVEL SECURITY;
ALTER TABLE visit_procedures FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS visit_procedures_tenant_isolation ON visit_procedures;
CREATE POLICY visit_procedures_tenant_isolation ON visit_procedures
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE visit_addendums ENABLE ROW LEVEL SECURITY;
ALTER TABLE visit_addendums FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS visit_addendums_tenant_isolation ON visit_addendums;
CREATE POLICY visit_addendums_tenant_isolation ON visit_addendums
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON appointments, visits, visit_procedures, visit_addendums TO dental_app;
