// @arthlogic/common-types — Money utilities
// Money is ALWAYS represented in paise (integer) to avoid floating point errors.
// SEBI and RBI mandate integer rupee amounts for most transactions; paise gives sub-rupee precision.

/** Paise amount. Use bigint to prevent overflow on large values. */
export type Paise = bigint;

/** Brand type ensuring we never mix raw numbers with monetary amounts */
export type Money = Paise & { readonly _brand: 'Money' };

/**
 * Parse a rupee string or number into paise (bigint).
 * Accepts: "1234.56" | "1234" | 1234 | 1234.56
 */
export function parseRupees(value: string | number): Money {
  const str = typeof value === 'number' ? value.toFixed(2) : value.trim();
  const [rupees, paiseStr = '00'] = str.split('.');
  const paiseNorm = paiseStr.padEnd(2, '0').slice(0, 2);
  const sign = str.startsWith('-') ? -1n : 1n;
  const absRupees = BigInt(rupees.replace('-', ''));
  return (sign * (absRupees * 100n + BigInt(paiseNorm))) as Money;
}

/** Convert paise bigint to rupees string with 2 decimal places */
export function toRupees(paise: Paise): string {
  const sign = paise < 0n ? '-' : '';
  const abs = paise < 0n ? -paise : paise;
  const rupees = abs / 100n;
  const remainder = abs % 100n;
  return `${sign}${rupees}.${remainder.toString().padStart(2, '0')}`;
}

/** Format as Indian Rupee string with ₹ symbol */
export function formatINR(paise: Paise): string {
  const rupeeFloat = Number(paise) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(rupeeFloat);
}

/** Convert paise to rupees as a number (ONLY for display; never for calculation) */
export function paiseToRupeeFloat(paise: Paise): number {
  return Number(paise) / 100;
}

/** Safe paise addition */
export function addMoney(a: Paise, b: Paise): Money {
  return (a + b) as Money;
}

/** Safe paise subtraction */
export function subtractMoney(a: Paise, b: Paise): Money {
  return (a - b) as Money;
}

/** Zero value */
export const ZERO_MONEY = 0n as Money;
