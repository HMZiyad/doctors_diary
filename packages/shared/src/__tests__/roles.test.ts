import { describe, expect, it } from 'vitest';
import { hasPermission } from '../roles';

describe('RBAC permissions matrix', () => {
  it('prevents receptionists from reading clinical notes', () => {
    expect(hasPermission('receptionist', 'clinical_notes:read')).toBe(false);
    expect(hasPermission('receptionist', 'appointments:write')).toBe(true);
  });

  it('prevents assistants from editing prices or voiding invoices', () => {
    expect(hasPermission('assistant', 'billing:edit_prices')).toBe(false);
    expect(hasPermission('assistant', 'billing:void')).toBe(false);
    expect(hasPermission('assistant', 'chart:write')).toBe(true);
  });

  it('grants accountant financial reporting without clinical note access', () => {
    expect(hasPermission('accountant', 'reports:financial')).toBe(true);
    expect(hasPermission('accountant', 'clinical_notes:read')).toBe(false);
  });
});
