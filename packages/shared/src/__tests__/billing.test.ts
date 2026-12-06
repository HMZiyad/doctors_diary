import { describe, expect, it } from 'vitest';
import {
  allocateInstallments,
  applyBasisPoints,
  createInstallmentPlanSchema,
  createInvoiceSchema,
  recordPaymentSchema,
} from '../index';

describe('Phase 5 billing contracts & minor-unit math', () => {
  it('validates invoice creation and idempotent payment payloads', () => {
    const inv = createInvoiceSchema.safeParse({
      patientId: '00000000-0000-4000-8000-000000000001',
      items: [
        {
          description: 'Composite Resin Filling (Tooth 36)',
          toothCode: '36',
          surface: 'O',
          qty: 1,
          unitPrice: 12000,
          discount: 0,
          taxRateBp: 500,
        },
      ],
      issueNow: true,
    });
    expect(inv.success).toBe(true);

    const pay = recordPaymentSchema.safeParse({
      amount: 6000,
      method: 'card',
      idempotencyKey: 'pay-key-12345678',
    });
    expect(pay.success).toBe(true);

    const badInstallment = createInstallmentPlanSchema.safeParse({
      count: 1,
      firstDueDate: '2026-12-10',
    });
    expect(badInstallment.success).toBe(false);
  });

  it('computes exact minor-unit tax and lossless installment splits', () => {
    const tax = applyBasisPoints(12000, 500); // 5%
    expect(tax).toBe(600);

    const splits = allocateInstallments(10000, 3);
    expect(splits).toEqual([3334, 3333, 3333]);
    expect(splits.reduce((a, b) => a + b, 0)).toBe(10000);
  });
});
