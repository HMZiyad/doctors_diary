/**
 * Money utilities — all monetary values are integers in minor units
 * (e.g., cents, paisa, pence). Floating-point arithmetic is strictly forbidden
 * for persistent or ledger calculations.
 */

export type MinorUnits = number;

const ZERO_DECIMAL_CURRENCIES = new Set(['JPY', 'KRW', 'VND']);
const THREE_DECIMAL_CURRENCIES = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);

export function getCurrencyDecimals(currency: string): number {
  const upper = currency.toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(upper)) return 0;
  if (THREE_DECIMAL_CURRENCIES.has(upper)) return 3;
  return 2;
}

export function assertMinorUnits(amount: number, label = 'amount'): MinorUnits {
  if (!Number.isSafeInteger(amount)) {
    throw new Error(`${label} must be a safe integer in minor units, received ${String(amount)}`);
  }
  return amount;
}

export function addMoney(...amounts: MinorUnits[]): MinorUnits {
  return amounts.reduce((sum, val) => {
    assertMinorUnits(val);
    return assertMinorUnits(sum + val, 'sum');
  }, 0);
}

export function subtractMoney(a: MinorUnits, b: MinorUnits): MinorUnits {
  assertMinorUnits(a, 'minuend');
  assertMinorUnits(b, 'subtrahend');
  return assertMinorUnits(a - b, 'difference');
}

/**
 * Computes percentage of minor units using half-up integer rounding.
 * basisPoints: 100 = 1%, 10000 = 100%.
 */
export function applyBasisPoints(amount: MinorUnits, basisPoints: number): MinorUnits {
  assertMinorUnits(amount);
  if (!Number.isSafeInteger(basisPoints) || basisPoints < 0) {
    throw new Error(`basisPoints must be a non-negative integer, received ${basisPoints}`);
  }
  return Math.round((amount * basisPoints) / 10000);
}

/**
 * Splits a total minor-unit amount across `count` installments so the parts sum
 * exactly to `total` (remainder distributed 1 minor unit at a time to earliest installments).
 */
export function allocateInstallments(total: MinorUnits, count: number): MinorUnits[] {
  assertMinorUnits(total, 'total');
  if (total < 0) {
    throw new Error('total must be non-negative');
  }
  if (!Number.isSafeInteger(count) || count <= 0) {
    throw new Error('installment count must be a positive integer');
  }
  const base = Math.floor(total / count);
  const remainder = total % count;
  return Array.from({ length: count }, (_, idx) => (idx < remainder ? base + 1 : base));
}

export function formatMoney(
  minorUnits: MinorUnits,
  currency = 'USD',
  locale = 'en-US',
): string {
  assertMinorUnits(minorUnits);
  const decimals = getCurrencyDecimals(currency);
  const divisor = 10 ** decimals;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currency.toUpperCase(),
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(minorUnits / divisor);
}
