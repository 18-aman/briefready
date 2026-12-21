import type { MaskReplacement, MaskResult } from "./types";

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const URL_REGEX = /\b(?:https?:\/\/|www\.)[^\s<>"{}|\\^`[\]]+/gi;
// Candidate: an optional "+", then digits with optional spaces, dots, dashes or brackets.
// Not preceded by a word character or currency sign, so "$1500000" or "ABC123456" are left alone.
const PHONE_CANDIDATE_REGEX = /(?<![\w$£€₹])\+?\(?\d[\d\s().-]{5,}\d(?![\w])/g;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/** Decide whether a digit run looks like a phone number rather than an amount, year or date. */
export function looksLikePhone(candidate: string): boolean {
  const trimmed = candidate.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 15) return false;
  if (ISO_DATE_REGEX.test(trimmed)) return false;
  // Runs of 4-digit groups only (e.g. "2025 2026 2027") are years, not phone numbers.
  if (/^\d{4}(?:\s+\d{4})+$/.test(trimmed)) return false;
  const hasPlus = trimmed.startsWith("+");
  const hasSeparator = /[\s().-]/.test(trimmed);
  // International format, a 10+ digit run (e.g. Indian mobiles), or a separated 7+ digit number.
  return hasPlus || digits.length >= 10 || hasSeparator;
}

/**
 * Client-side regex pass to mask emails, URLs, and phone numbers
 * before any text leaves the browser. Raw text never leaves client memory.
 */
export function maskSensitiveText(rawText: string): MaskResult {
  const replacements: MaskReplacement[] = [];
  let emailCount = 0;
  let urlCount = 0;
  let phoneCount = 0;

  const seen = new Map<string, string>();

  // 1. Mask URLs first so URL fragments don't confuse phone matching
  let masked = rawText.replace(URL_REGEX, (match) => {
    // Strip trailing sentence punctuation outside URL
    const trimmed = match.replace(/[.,;:!?)]+$/, "");
    const suffix = match.slice(trimmed.length);
    const key = `url:${trimmed.toLowerCase()}`;
    let placeholder = seen.get(key);
    if (!placeholder) {
      urlCount += 1;
      placeholder = `[URL_${urlCount}]`;
      seen.set(key, placeholder);
      replacements.push({ placeholder, kind: "url", original: trimmed });
    }
    return `${placeholder}${suffix}`;
  });

  // 2. Mask emails
  masked = masked.replace(EMAIL_REGEX, (match) => {
    const key = `email:${match.toLowerCase()}`;
    let placeholder = seen.get(key);
    if (!placeholder) {
      emailCount += 1;
      placeholder = `[EMAIL_${emailCount}]`;
      seen.set(key, placeholder);
      replacements.push({ placeholder, kind: "email", original: match });
    }
    return placeholder;
  });

  // 3. Mask phone numbers (skip placeholders & date-like patterns such as 2027-01-20)
  masked = masked.replace(PHONE_CANDIDATE_REGEX, (rawMatch) => {
    // The candidate may swallow a trailing space or bracket; keep those outside the mask.
    const match = rawMatch.replace(/[\s(.-]+$/, "");
    const suffix = rawMatch.slice(match.length);
    if (!looksLikePhone(match)) {
      return rawMatch;
    }
    const digitsOnly = match.replace(/\D/g, "");
    const key = `phone:${digitsOnly}`;
    let placeholder = seen.get(key);
    if (!placeholder) {
      phoneCount += 1;
      placeholder = `[PHONE_${phoneCount}]`;
      seen.set(key, placeholder);
      replacements.push({ placeholder, kind: "phone", original: match.trim() });
    }
    return `${placeholder}${suffix}`;
  });

  return { maskedText: masked, replacements };
}
