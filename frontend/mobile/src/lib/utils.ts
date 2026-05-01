export function formatPaise(paise: string | number): string {
  const rupees = Number(BigInt(paise)) / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
  }).format(rupees);
}

export function formatPercent(value: number, decimals = 2): string {
  return `${value >= 0 ? '+' : ''}${value.toFixed(decimals)}%`;
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(iso));
}

// Colors for P&L
export const PNL_POSITIVE = '#16a34a';
export const PNL_NEGATIVE = '#dc2626';
export const BRAND_COLOR = '#5461f5';

export function pnlColor(paise: string): string {
  return BigInt(paise) >= 0n ? PNL_POSITIVE : PNL_NEGATIVE;
}
