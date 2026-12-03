DO $$ BEGIN
  CREATE TYPE file_kind AS ENUM ('xray', 'photo', 'doc', 'consent');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  chart_number varchar(32) NOT NULL,
  name varchar(180) NOT NULL,
  dob varchar(10),
  sex varchar(32),
  phone varchar(40) NOT NULL,
  email varchar(255),
  address text,
  occupation varchar(120),
  emergency_contact jsonb,
  guardian_name varchar(180),
  guardian_phone varchar(40),
  referral_source varchar(40),
  tags jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  photo_file_id uuid,
  deleted_at timestamptz,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS patients_clinic_chart_uq ON patients (clinic_id, chart_number);
CREATE INDEX IF NOT EXISTS patients_clinic_deleted_idx ON patients (clinic_id, deleted_at);
CREATE INDEX IF NOT EXISTS patients_clinic_phone_idx ON patients (clinic_id, phone);
CREATE INDEX IF NOT EXISTS patients_clinic_name_idx ON patients (clinic_id, name);

CREATE TABLE IF NOT EXISTS medical_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  allergies jsonb NOT NULL DEFAULT '[]'::jsonb,
  allergy_notes text,
  conditions jsonb NOT NULL DEFAULT '[]'::jsonb,
  medications jsonb NOT NULL DEFAULT '[]'::jsonb,
  previous_dental_history text,
  habits jsonb NOT NULL DEFAULT '[]'::jsonb,
  physician_consult_required boolean NOT NULL DEFAULT false,
  physician_notes text,
  notes text,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS medical_history_clinic_patient_uq ON medical_history (clinic_id, patient_id);

CREATE TABLE IF NOT EXISTS medical_history_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  medical_history_id uuid NOT NULL REFERENCES medical_history(id) ON DELETE CASCADE,
  changed_fields jsonb NOT NULL DEFAULT '[]'::jsonb,
  snapshot jsonb NOT NULL,
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS medical_history_revisions_patient_idx ON medical_history_revisions (clinic_id, patient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid REFERENCES patients(id) ON DELETE SET NULL,
  kind file_kind NOT NULL,
  storage_key text NOT NULL,
  filename varchar(255) NOT NULL,
  mime varchar(120) NOT NULL,
  size integer NOT NULL,
  notes text,
  uploaded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS files_clinic_patient_idx ON files (clinic_id, patient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  type varchar(40) NOT NULL,
  title varchar(200) NOT NULL,
  content text NOT NULL,
  signed_by_name varchar(180) NOT NULL,
  signature_file_id uuid NOT NULL REFERENCES files(id) ON DELETE RESTRICT,
  signed_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS consents_clinic_patient_idx ON consents (clinic_id, patient_id, signed_at DESC);

-- Row-Level Security for all Phase 2 tenant tables
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS patients_tenant_isolation ON patients;
CREATE POLICY patients_tenant_isolation ON patients
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE medical_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_history FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS medical_history_tenant_isolation ON medical_history;
CREATE POLICY medical_history_tenant_isolation ON medical_history
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE medical_history_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_history_revisions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS medical_history_revisions_tenant_isolation ON medical_history_revisions;
CREATE POLICY medical_history_revisions_tenant_isolation ON medical_history_revisions
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE files ENABLE ROW LEVEL SECURITY;
ALTER TABLE files FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS files_tenant_isolation ON files;
CREATE POLICY files_tenant_isolation ON files
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE consents FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS consents_tenant_isolation ON consents;
CREATE POLICY consents_tenant_isolation ON consents
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON patients, medical_history, medical_history_revisions, files, consents TO dental_app;
