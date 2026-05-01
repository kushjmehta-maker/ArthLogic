// @arthlogic/common-types — Branded timestamp type
// All timestamps in Arthlogic are UTC ISO 8601 strings at the transport layer.
// The brand prevents mixing raw strings with validated timestamps.

/** UTC ISO 8601 timestamp string — e.g. "2026-04-29T10:30:00.000Z" */
export type ISOTimestamp = string & { readonly _brand: 'ISOTimestamp' };

export function toISOTimestamp(date: Date): ISOTimestamp {
  return date.toISOString() as ISOTimestamp;
}

export function nowISO(): ISOTimestamp {
  return new Date().toISOString() as ISOTimestamp;
}

export function parseISOTimestamp(value: string): ISOTimestamp {
  const d = new Date(value);
  if (isNaN(d.getTime())) {
    throw new Error(`Invalid ISO timestamp: ${value}`);
  }
  return value as ISOTimestamp;
}
