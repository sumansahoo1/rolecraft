/**
 * Number grounding for resume points.
 *
 * A point may only contain numbers that appear in the source tickets or in a
 * user answer. Anything else is flagged in the UI so the user can check it
 * before pasting the point into a resume.
 */

const NUMBER_TOKEN_RE = /\d[\d,]*(?:\.\d+)?/g;

export function extractNumberTokens(text: string): string[] {
  return Array.from(text.matchAll(NUMBER_TOKEN_RE), (match) => match[0]);
}

/** Canonical form so "1,000" and "1000" compare equal. */
export function normalizeNumber(token: string): string {
  const value = Number(token.replace(/,/g, ''));
  return Number.isFinite(value) ? String(value) : token;
}

export function buildAllowedNumbers(sources: Array<string | null | undefined>): Set<string> {
  const allowed = new Set<string>();
  for (const source of sources) {
    if (!source) continue;
    for (const token of extractNumberTokens(source)) allowed.add(normalizeNumber(token));
  }
  return allowed;
}

/** Unique numeric tokens in the point that are not present in the allowed set. */
export function findUnsourcedNumbers(text: string, allowed: Set<string>): string[] {
  const seen = new Set<string>();
  const unsourced: string[] = [];
  for (const token of extractNumberTokens(text)) {
    const normalized = normalizeNumber(token);
    if (allowed.has(normalized) || seen.has(normalized)) continue;
    seen.add(normalized);
    unsourced.push(token);
  }
  return unsourced;
}

export function hasNumericMetric(text: string): boolean {
  return NUMBER_TOKEN_RE.test(text);
}

export interface PointGroundingResult {
  numbers: string[];
  unsourced: string[];
  hasMetric: boolean;
}

export function groundPointText(text: string, allowed: Set<string>): PointGroundingResult {
  const numbers = extractNumberTokens(text);
  return {
    numbers,
    unsourced: findUnsourcedNumbers(text, allowed),
    hasMetric: numbers.length > 0,
  };
}
