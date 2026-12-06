ALTER TABLE patients
  ADD COLUMN IF NOT EXISTS marketing_opt_in boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS message_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  name varchar(120) NOT NULL,
  channel varchar(24) NOT NULL DEFAULT 'sms',
  category varchar(40) NOT NULL DEFAULT 'general',
  subject varchar(200),
  body text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS message_templates_clinic_idx ON message_templates (clinic_id, category);

CREATE TABLE IF NOT EXISTS communication_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  appointment_id uuid REFERENCES appointments(id) ON DELETE SET NULL,
  channel varchar(24) NOT NULL DEFAULT 'sms',
  direction varchar(16) NOT NULL DEFAULT 'outbound',
  category varchar(40) NOT NULL DEFAULT 'general',
  recipient varchar(255) NOT NULL,
  subject varchar(200),
  body text NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'sent',
  sent_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS communication_logs_clinic_patient_idx ON communication_logs (clinic_id, patient_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS communication_logs_clinic_sent_idx ON communication_logs (clinic_id, sent_at DESC);

CREATE TABLE IF NOT EXISTS recall_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  title varchar(180) NOT NULL,
  interval_months integer NOT NULL DEFAULT 6,
  due_date varchar(10) NOT NULL,
  status varchar(24) NOT NULL DEFAULT 'pending',
  last_reminded_at timestamptz,
  notes text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS recall_rules_clinic_due_idx ON recall_rules (clinic_id, due_date, status);
CREATE INDEX IF NOT EXISTS recall_rules_clinic_patient_idx ON recall_rules (clinic_id, patient_id);

CREATE TABLE IF NOT EXISTS patient_portal_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  identifier varchar(255) NOT NULL,
  code_hash varchar(128) NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patient_portal_otps_lookup_idx ON patient_portal_otps (clinic_id, patient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS patient_portal_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  user_agent text,
  ip varchar(64),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS patient_portal_sessions_patient_idx ON patient_portal_sessions (clinic_id, patient_id);

-- Row-Level Security for Phase 8 tables
ALTER TABLE message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE message_templates FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS message_templates_tenant_isolation ON message_templates;
CREATE POLICY message_templates_tenant_isolation ON message_templates
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE communication_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE communication_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS communication_logs_tenant_isolation ON communication_logs;
CREATE POLICY communication_logs_tenant_isolation ON communication_logs
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE recall_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE recall_rules FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS recall_rules_tenant_isolation ON recall_rules;
CREATE POLICY recall_rules_tenant_isolation ON recall_rules
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE patient_portal_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_portal_otps FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS patient_portal_otps_tenant_isolation ON patient_portal_otps;
CREATE POLICY patient_portal_otps_tenant_isolation ON patient_portal_otps
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE patient_portal_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_portal_sessions FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS patient_portal_sessions_tenant_isolation ON patient_portal_sessions;
CREATE POLICY patient_portal_sessions_tenant_isolation ON patient_portal_sessions
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON message_templates, communication_logs, recall_rules, patient_portal_otps, patient_portal_sessions TO dental_app;
