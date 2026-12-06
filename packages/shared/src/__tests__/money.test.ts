import { describe, expect, it } from 'vitest';
import {
  addMoney,
  allocateInstallments,
  applyBasisPoints,
  assertMinorUnits,
  formatMinorForInput,
  formatMoney,
  parseMajorToMinorUnits,
  subtractMoney,
} from '../money';

describe('money helpers', () => {
  it('enforces integer minor units', () => {
    expect(() => assertMinorUnits(12.34)).toThrow();
    expect(() => assertMinorUnits(Number.NaN)).toThrow();
    expect(assertMinorUnits(1500)).toBe(1500);
  });

  it('adds and subtracts accurately without float drift', () => {
    expect(addMoney(100, 250, 399)).toBe(749);
    expect(subtractMoney(1000, 350)).toBe(650);
  });

  it('allocates installments so parts sum exactly to total', () => {
    const parts = allocateInstallments(10000, 3);
    expect(parts).toEqual([3334, 3333, 3333]);
    expect(parts.reduce((a, b) => a + b, 0)).toBe(10000);
  });

  it('applies basis points with integer rounding', () => {
    expect(applyBasisPoints(10000, 1500)).toBe(1500);
    expect(applyBasisPoints(333, 1000)).toBe(33);
  });

  it('formats minor units using currency decimals', () => {
    expect(formatMoney(125000)).toBe('৳1,250.00');
    expect(formatMoney(125000, 'BDT', 'en-US')).toBe('৳1,250.00');
    expect(formatMoney(12500, 'USD', 'en-US')).toBe('$125.00');
    expect(formatMoney(1500, 'JPY', 'en-US')).toBe('¥1,500');
  });

  it('parses decimal strings to minor units without floating-point errors', () => {
    expect(parseMajorToMinorUnits('19.99', 'USD')).toBe(1999);
    expect(parseMajorToMinorUnits('125', 'USD')).toBe(12500);
    expect(parseMajorToMinorUnits('1500', 'JPY')).toBe(1500);
    expect(formatMinorForInput(1999, 'USD')).toBe('19.99');
    expect(formatMinorForInput(1500, 'JPY')).toBe('1500');
  });
});
