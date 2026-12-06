ALTER TABLE files
  ADD COLUMN IF NOT EXISTS tooth_code varchar(4),
  ADD COLUMN IF NOT EXISTS scan_type varchar(40),
  ADD COLUMN IF NOT EXISTS captured_date varchar(10);

CREATE TABLE IF NOT EXISTS prescriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  visit_id uuid REFERENCES visits(id) ON DELETE SET NULL,
  dentist_id uuid REFERENCES users(id) ON DELETE SET NULL,
  rx_number varchar(40) NOT NULL,
  diagnosis varchar(300),
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  allergy_warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes text,
  prescribed_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS prescriptions_clinic_rx_uq ON prescriptions (clinic_id, rx_number);
CREATE INDEX IF NOT EXISTS prescriptions_clinic_patient_idx ON prescriptions (clinic_id, patient_id, prescribed_at DESC);

ALTER TABLE prescriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE prescriptions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS prescriptions_tenant_isolation ON prescriptions;
CREATE POLICY prescriptions_tenant_isolation ON prescriptions
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON prescriptions TO dental_app;
