DO $$ BEGIN
  CREATE TYPE lab_case_status AS ENUM ('sent', 'in_progress', 'received', 'fitted');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE stock_movement_type AS ENUM ('in', 'out', 'adjustment');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  category varchar(40) NOT NULL,
  amount integer NOT NULL,
  expense_date varchar(10) NOT NULL,
  vendor_name varchar(180),
  description varchar(300),
  payment_method varchar(40) NOT NULL DEFAULT 'cash',
  reference varchar(120),
  receipt_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
  recurrence varchar(24) NOT NULL DEFAULT 'none',
  notes text,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS expenses_clinic_date_idx ON expenses (clinic_id, expense_date DESC);
CREATE INDEX IF NOT EXISTS expenses_clinic_category_idx ON expenses (clinic_id, category);

CREATE TABLE IF NOT EXISTS equipment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  name varchar(180) NOT NULL,
  model varchar(120),
  serial_number varchar(120),
  supplier varchar(180),
  chair_id varchar(64),
  purchase_date varchar(10),
  purchase_cost integer NOT NULL DEFAULT 0,
  warranty_expiry varchar(10),
  maintenance_interval_days integer,
  next_maintenance_date varchar(10),
  status varchar(32) NOT NULL DEFAULT 'active',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS equipment_clinic_idx ON equipment (clinic_id);

CREATE TABLE IF NOT EXISTS equipment_maintenance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  equipment_id uuid NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  service_date varchar(10) NOT NULL,
  technician varchar(160),
  cost integer NOT NULL DEFAULT 0,
  summary text NOT NULL,
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS equipment_maintenance_logs_idx ON equipment_maintenance_logs (clinic_id, equipment_id, service_date DESC);

CREATE TABLE IF NOT EXISTS inventory_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  sku varchar(64),
  name varchar(180) NOT NULL,
  category varchar(40) NOT NULL DEFAULT 'materials',
  unit varchar(40) NOT NULL DEFAULT 'unit',
  current_qty integer NOT NULL DEFAULT 0,
  reorder_threshold integer NOT NULL DEFAULT 5,
  unit_cost integer NOT NULL DEFAULT 0,
  supplier varchar(180),
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS inventory_items_clinic_idx ON inventory_items (clinic_id, is_active);

CREATE TABLE IF NOT EXISTS stock_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  item_id uuid NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
  type stock_movement_type NOT NULL,
  qty_change integer NOT NULL,
  balance_after integer NOT NULL,
  batch_number varchar(80),
  expiry_date varchar(10),
  unit_cost integer,
  reason varchar(300),
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stock_movements_item_idx ON stock_movements (clinic_id, item_id, created_at DESC);

CREATE TABLE IF NOT EXISTS lab_cases (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id uuid NOT NULL REFERENCES clinics(id) ON DELETE RESTRICT,
  patient_id uuid REFERENCES patients(id) ON DELETE SET NULL,
  lab_vendor_name varchar(180) NOT NULL,
  case_type varchar(180) NOT NULL,
  tooth_codes jsonb NOT NULL DEFAULT '[]'::jsonb,
  shade varchar(40),
  instructions text,
  cost integer NOT NULL DEFAULT 0,
  status lab_case_status NOT NULL DEFAULT 'sent',
  sent_date varchar(10) NOT NULL,
  due_date varchar(10),
  received_date varchar(10),
  fitted_date varchar(10),
  remake_reason text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS lab_cases_clinic_status_idx ON lab_cases (clinic_id, status);

-- Row-Level Security for Phase 6 Operations tables
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS expenses_tenant_isolation ON expenses;
CREATE POLICY expenses_tenant_isolation ON expenses
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS equipment_tenant_isolation ON equipment;
CREATE POLICY equipment_tenant_isolation ON equipment
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE equipment_maintenance_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE equipment_maintenance_logs FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS equipment_maintenance_logs_tenant_isolation ON equipment_maintenance_logs;
CREATE POLICY equipment_maintenance_logs_tenant_isolation ON equipment_maintenance_logs
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE inventory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE inventory_items FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS inventory_items_tenant_isolation ON inventory_items;
CREATE POLICY inventory_items_tenant_isolation ON inventory_items
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE stock_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE stock_movements FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS stock_movements_tenant_isolation ON stock_movements;
CREATE POLICY stock_movements_tenant_isolation ON stock_movements
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

ALTER TABLE lab_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE lab_cases FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS lab_cases_tenant_isolation ON lab_cases;
CREATE POLICY lab_cases_tenant_isolation ON lab_cases
  USING (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = NULLIF(current_setting('app.current_clinic_id', true), '')::uuid);

GRANT SELECT, INSERT, UPDATE, DELETE ON expenses, equipment, equipment_maintenance_logs, inventory_items, stock_movements, lab_cases TO dental_app;
