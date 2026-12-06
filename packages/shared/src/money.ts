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

export function formatMoney(minorUnits: MinorUnits, currency = 'BDT', locale = 'en-US'): string {
  assertMinorUnits(minorUnits);
  const upper = currency.toUpperCase();
  const decimals = getCurrencyDecimals(upper);
  const divisor = 10 ** decimals;
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: upper,
    ...(upper === 'BDT' ? { currencyDisplay: 'narrowSymbol' as const } : {}),
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(minorUnits / divisor);
}

/**
 * Parses a decimal string (e.g. "125.50") into integer minor units without floating-point drift.
 */
export function parseMajorToMinorUnits(raw: string, currency = 'BDT'): MinorUnits {
  const cleaned = raw.trim().replace(/,/g, '');
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) {
    throw new Error(`Invalid monetary amount: ${raw}`);
  }
  const negative = cleaned.startsWith('-');
  const unsigned = negative ? cleaned.slice(1) : cleaned;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const decimals = getCurrencyDecimals(currency);
  const paddedFrac = (fracPart + '0'.repeat(decimals)).slice(0, decimals);
  const roundDigit = fracPart[decimals];
  let minor = Number(wholePart) * 10 ** decimals + (decimals > 0 ? Number(paddedFrac) : 0);
  if (roundDigit !== undefined && Number(roundDigit) >= 5) {
    minor += 1;
  }
  return assertMinorUnits(negative ? -minor : minor, 'parsed amount');
}

export function formatMinorForInput(minorUnits: MinorUnits, currency = 'BDT'): string {
  assertMinorUnits(minorUnits);
  const decimals = getCurrencyDecimals(currency);
  if (decimals === 0) return String(minorUnits);
  const sign = minorUnits < 0 ? '-' : '';
  const abs = Math.abs(minorUnits);
  const factor = 10 ** decimals;
  const whole = Math.floor(abs / factor);
  const frac = String(abs % factor).padStart(decimals, '0');
  return `${sign}${whole}.${frac}`;
}
