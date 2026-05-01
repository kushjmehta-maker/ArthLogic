import { describe, it, expect } from 'vitest';

import { parseRupees, toRupees, formatINR, addMoney, subtractMoney, ZERO_MONEY } from '../src/money.js';

describe('money utilities', () => {
  it('converts rupee string to paise', () => {
    expect(parseRupees('1234.56')).toBe(123456n);
  });

  it('converts integer rupee string to paise', () => {
    expect(parseRupees('1000')).toBe(100000n);
  });

  it('converts number to paise', () => {
    expect(parseRupees(1234.56)).toBe(123456n);
  });

  it('handles zero', () => {
    expect(parseRupees('0.00')).toBe(0n);
  });

  it('handles negative values', () => {
    expect(parseRupees('-500.00')).toBe(-50000n);
  });

  it('converts paise to rupee string', () => {
    expect(toRupees(123456n)).toBe('1234.56');
  });

  it('converts zero paise', () => {
    expect(toRupees(0n)).toBe('0.00');
  });

  it('converts negative paise', () => {
    expect(toRupees(-50000n)).toBe('-500.00');
  });

  it('adds money correctly', () => {
    expect(addMoney(100000n, 50000n)).toBe(150000n);
  });

  it('subtracts money correctly', () => {
    expect(subtractMoney(150000n, 50000n)).toBe(100000n);
  });

  it('ZERO_MONEY is 0n', () => {
    expect(ZERO_MONEY).toBe(0n);
  });

  it('formatINR formats correctly', () => {
    const formatted = formatINR(100000n);
    expect(formatted).toContain('1,000');
  });
});
