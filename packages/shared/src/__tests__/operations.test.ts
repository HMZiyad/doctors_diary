import { describe, expect, it } from 'vitest';
import {
  createEquipmentSchema,
  createExpenseSchema,
  createInventoryItemSchema,
  createLabCaseSchema,
  recordStockMovementSchema,
} from '../index';

describe('Phase 6 operations schemas', () => {
  it('validates expense, equipment, inventory, and lab case contracts', () => {
    expect(
      createExpenseSchema.safeParse({
        category: 'materials',
        amount: 24500,
        expenseDate: '2026-12-06',
        vendorName: 'DentalSupply Co',
        paymentMethod: 'bank_transfer',
      }).success,
    ).toBe(true);

    expect(
      createEquipmentSchema.safeParse({
        name: 'Autoclave Class-B 23L',
        purchaseCost: 280000,
        warrantyExpiry: '2028-01-15',
        nextMaintenanceDate: '2027-01-15',
      }).success,
    ).toBe(true);

    expect(
      createInventoryItemSchema.safeParse({
        name: 'Nitrile Gloves Medium',
        category: 'disposables',
        unit: 'box',
        currentQty: 3,
        reorderThreshold: 10,
        unitCost: 850,
      }).success,
    ).toBe(true);

    expect(
      recordStockMovementSchema.safeParse({
        type: 'in',
        qtyChange: -2,
      }).success,
    ).toBe(false);

    expect(
      createLabCaseSchema.safeParse({
        labVendorName: 'Precision Ceramic Lab',
        caseType: 'Zirconia Crown',
        toothCodes: ['46'],
        shade: 'A2',
        cost: 9500,
        sentDate: '2026-12-06',
      }).success,
    ).toBe(true);
  });
});
