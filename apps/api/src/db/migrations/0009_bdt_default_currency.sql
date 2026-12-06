ALTER TABLE clinics ALTER COLUMN currency SET DEFAULT 'BDT';
ALTER TABLE invoices ALTER COLUMN currency SET DEFAULT 'BDT';

DO $$
DECLARE
  c RECORD;
BEGIN
  UPDATE clinics SET currency = 'BDT' WHERE currency = 'USD';
  FOR c IN SELECT id FROM clinics LOOP
    PERFORM set_config('app.current_clinic_id', c.id::text, true);
    UPDATE invoices SET currency = 'BDT' WHERE clinic_id = c.id AND currency = 'USD';
  END LOOP;
END $$;
