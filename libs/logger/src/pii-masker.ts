// PII masking patterns — never log raw PII.
// Applied as serializer redaction on all log output.
// Patterns are conservative (prefer over-masking to under-masking).

/** Regex for email addresses */
const EMAIL_REGEX = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;

/** Regex for E.164 phone numbers (+91XXXXXXXXXX etc.) */
const PHONE_REGEX = /\+\d{1,3}\s?\d{6,14}/g;

/** Regex for Indian PAN (case-insensitive): ABCDE1234F */
const PAN_REGEX = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/gi;

/** Regex for Aadhaar (12 digits, optionally spaced) */
const AADHAAR_REGEX = /\b\d{4}\s?\d{4}\s?\d{4}\b/g;

/** Regex for card numbers (13–19 digits, possibly grouped) */
const CARD_REGEX = /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{1,7}\b/g;

/** Regex for JWT-looking strings (3 base64-ish segments) */
const JWT_REGEX = /\bey[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/g;

/** Mask a string value by replacing sensitive content */
export function maskPII(value: string): string {
  return value
    .replace(EMAIL_REGEX, (m) => {
      const [local, domain] = m.split('@');
      return `${local[0]}***@${domain}`;
    })
    .replace(PHONE_REGEX, '[PHONE]')
    .replace(PAN_REGEX, '[PAN]')
    .replace(AADHAAR_REGEX, '[AADHAAR]')
    .replace(CARD_REGEX, '[CARD]')
    .replace(JWT_REGEX, '[JWT]');
}

/** Recursively mask PII in an object */
export function maskObjectPII(obj: unknown): unknown {
  if (typeof obj === 'string') return maskPII(obj);
  if (typeof obj !== 'object' || obj === null) return obj;
  if (Array.isArray(obj)) return obj.map(maskObjectPII);

  const masked: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(obj as Record<string, unknown>)) {
    // Hard-block known sensitive field names
    if (['password', 'passwordHash', 'accessToken', 'refreshToken', 'mfaSecret', 'otpCode'].includes(key)) {
      masked[key] = '[REDACTED]';
    } else {
      masked[key] = maskObjectPII(val);
    }
  }
  return masked;
}
