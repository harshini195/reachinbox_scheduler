/**
 * Extracts email addresses from an uploaded CSV or plain-text file, without
 * assuming any particular column layout - it just pulls every valid-looking
 * email address out of the raw text, de-duplicates, and lowercases them.
 * This is deliberately lenient so both "one email per line" files and real
 * multi-column CSV exports work.
 */
const EMAIL_REGEX = /[^\s,;<>"]+@[^\s,;<>"]+\.[^\s,;<>"]+/g;
const STRICT_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function extractEmailsFromCsv(buffer: Buffer): string[] {
  const text = buffer.toString('utf-8');
  const matches = text.match(EMAIL_REGEX) || [];
  const cleaned = matches.map((e) => e.trim().replace(/[.,;]+$/, '').toLowerCase());
  const unique = Array.from(new Set(cleaned));
  return unique.filter((e) => STRICT_EMAIL_REGEX.test(e));
}
