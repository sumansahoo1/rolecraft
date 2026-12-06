import type { ResumePoint, TicketSignal } from '@/types';
import { POINTS_LIMITS } from './constants';

/**
 * Deterministic post-processing for generated points.
 *
 * The AI produces the content. This module enforces the mechanical rules:
 * bullet glyphs removed, first person removed, hard safety cap, weak openers
 * and duplicate points flagged, strongest points first.
 */

const BULLET_PREFIX = /^\s*(?:[-*•·–—]|\d+[.)])\s+/;
const WEAK_OPENER_PATTERNS = [
  /^responsible for\b/i,
  /^worked on\b/i,
  /^worked with\b/i,
  /^helped\b/i,
  /^assisted\b/i,
  /^involved in\b/i,
  /^participated in\b/i,
  /^tasked with\b/i,
];

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function capitalizeFirst(value: string): string {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/**
 * Normalize one point for display and copy-paste.
 * Removes markdown, bullet glyphs, surrounding quotes, and a trailing period.
 *
 * The user's length setting is a target for the model, not a cutting blade.
 * Trimming at an arbitrary character count leaves half-sentences on a resume,
 * so text is only shortened at the hard safety cap and only at a clause
 * boundary.
 */
export function cleanPointText(input: string): string {
  let text = collapseWhitespace(input);
  text = text.replace(/\*\*/g, '').replace(/`/g, '');
  while (BULLET_PREFIX.test(text)) text = text.replace(BULLET_PREFIX, '');
  text = text.replace(/^["'“”]+/, '').replace(/["'“”]+$/, '');

  // Models often open with "Responsible for ..." despite instructions.
  text = text.replace(/^responsible for\s+/i, '');
  text = text.replace(/^worked on\s+/i, '');
  text = text.replace(/^helped (?:to\s+)?/i, '');

  text = collapseWhitespace(text);
  text = text.replace(/\.$/, '');

  return capitalizeFirst(fitToHardCap(text));
}

const CLAUSE_BREAKS = [', ', '; ', ' — ', ' – ', '. '];
const DANGLING_TAIL =
  /\s+(?:a|an|the|and|or|but|to|of|for|from|with|by|in|on|at|as|that|which|while|when|where|into|over|under|via|using|across|after|before|than|per|is|was|were|are)$/i;

function stripDanglingEnd(text: string): string {
  let out = text.replace(/[\s,;:.\-–—"'“”]+$/, '');
  while (DANGLING_TAIL.test(out)) out = out.replace(DANGLING_TAIL, '');
  return out;
}

function fitToHardCap(text: string): string {
  const cap = POINTS_LIMITS.maxPointChars;
  if (text.length <= cap) return text;

  const slice = text.slice(0, cap);
  let cut = -1;
  for (const boundary of CLAUSE_BREAKS) {
    cut = Math.max(cut, slice.lastIndexOf(boundary));
  }
  // Only trust a clause boundary in the latter half; otherwise use the last word.
  if (cut < cap * 0.5) cut = slice.lastIndexOf(' ');
  const fitted = cut > 0 ? slice.slice(0, cut) : slice;
  return stripDanglingEnd(fitted);
}

export function hasWeakOpener(text: string): boolean {
  return WEAK_OPENER_PATTERNS.some((pattern) => pattern.test(text.trim()));
}

function normalizeKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Drop points whose text is empty or duplicates an earlier point. */
export function dedupePoints<T extends { text: string }>(points: T[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const point of points) {
    const key = normalizeKey(point.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(point);
  }
  return result;
}

const SIGNAL_WEIGHT: Record<TicketSignal, number> = { high: 0, medium: 1, low: 2 };

/** Metric-bearing, high-signal, shorter points first. Stable within equal rank. */
export function sortPoints<T extends Pick<ResumePoint, 'text' | 'signal' | 'grounding'>>(
  points: T[]
): T[] {
  return points
    .map((point, index) => ({ point, index }))
    .sort((a, b) => {
      const metric = Number(b.point.grounding.hasMetric) - Number(a.point.grounding.hasMetric);
      if (metric !== 0) return metric;
      const signal = SIGNAL_WEIGHT[a.point.signal] - SIGNAL_WEIGHT[b.point.signal];
      if (signal !== 0) return signal;
      const length = a.point.text.length - b.point.text.length;
      if (length !== 0) return length;
      return a.index - b.index;
    })
    .map(({ point }) => point);
}

/** Plain text output: one point per line, optionally prefixed with a bullet. */
export function toPlainText(points: Array<Pick<ResumePoint, 'text'>>, bullets = false): string {
  return points.map((point) => (bullets ? `• ${point.text}` : point.text)).join('\n');
}
