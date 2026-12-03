import { describe, expect, it } from 'vitest';
import { fdiToPalmer, fdiToUniversal, formatToothCode, isValidFdiToothCode } from '../teeth';

describe('tooth numbering conversions', () => {
  it('validates canonical FDI codes', () => {
    expect(isValidFdiToothCode('36')).toBe(true);
    expect(isValidFdiToothCode('55')).toBe(true);
    expect(isValidFdiToothCode('99')).toBe(false);
  });

  it('converts FDI to Universal for adult and primary teeth', () => {
    expect(fdiToUniversal('18')).toBe('1');
    expect(fdiToUniversal('36')).toBe('19');
    expect(fdiToUniversal('55')).toBe('A');
    expect(fdiToUniversal('85')).toBe('T');
  });

  it('converts FDI to Palmer notation', () => {
    expect(fdiToPalmer('11')).toBe('1┘');
    expect(fdiToPalmer('26')).toBe('└6');
    expect(fdiToPalmer('36')).toBe('┌6');
    expect(fdiToPalmer('44')).toBe('4┐');
    expect(fdiToPalmer('55')).toBe('E┘');
  });

  it('formats based on clinic tooth numbering setting', () => {
    expect(formatToothCode('36', 'FDI')).toBe('36');
    expect(formatToothCode('36', 'UNIVERSAL')).toBe('19');
    expect(formatToothCode('36', 'PALMER')).toBe('┌6');
  });
});
