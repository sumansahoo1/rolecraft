import type { PointGrounding, PointsVariant, ResumePoint, TicketSignal, ValueGap } from '@/types';
import { uid } from '@/lib/utils';
import { POINTS_LIMITS } from './constants';
import { cleanPointText, dedupePoints, hasWeakOpener, sortPoints } from './format';
import { groundPointText } from './grounding';

/**
 * Validates and normalizes the model's JSON payload.
 * Every field is treated as untrusted: unknown shapes, extra keys, and
 * oversized strings are dropped instead of reaching the UI.
 */

export interface PointDraft {
  text: string;
  impact: string;
  metric: string | null;
  method: string | null;
  theme: string | null;
  ticketKeys: string[];
  signal: TicketSignal;
  gaps: ValueGap[];
}

const TICKET_KEY_RE = /^[A-Z][A-Z0-9]{0,9}-\d+$/i;
const SIGNALS: TicketSignal[] = ['high', 'medium', 'low'];

function asString(value: unknown, maxChars: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxChars);
}

function asOptionalString(value: unknown, maxChars: number): string | null {
  const text = asString(value, maxChars);
  return text.length > 0 ? text : null;
}

function asSignal(value: unknown): TicketSignal {
  return SIGNALS.includes(value as TicketSignal) ? (value as TicketSignal) : 'medium';
}

function asTicketKeys(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const keys = value
    .map((item) => asString(item, 32).toUpperCase())
    .filter((key) => TICKET_KEY_RE.test(key));
  return [...new Set(keys)].slice(0, 8);
}

function asGaps(value: unknown): ValueGap[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const record = item as Record<string, unknown>;
      const question = asString(record.question, 240);
      if (!question) return null;
      return {
        question,
        metricFamily: asString(record.metricFamily, 60) || 'value',
        why: asString(record.why, 160),
      };
    })
    .filter((gap): gap is ValueGap => gap !== null)
    .slice(0, POINTS_LIMITS.maxGapsPerPoint);
}

export function parsePointDrafts(raw: unknown): PointDraft[] {
  if (!raw || typeof raw !== 'object') return [];
  const points = (raw as { points?: unknown }).points;
  if (!Array.isArray(points)) return [];

  const drafts: PointDraft[] = [];
  for (const item of points) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const text = asString(record.text, POINTS_LIMITS.maxPointChars);
    if (!text) continue;

    drafts.push({
      text,
      impact: asString(record.impact, 200),
      metric: asOptionalString(record.metric, 120),
      method: asOptionalString(record.method, 240),
      theme: asOptionalString(record.theme, POINTS_LIMITS.maxThemeChars),
      ticketKeys: asTicketKeys(record.ticketKeys),
      signal: asSignal(record.signal),
      gaps: asGaps(record.gaps),
    });
  }

  return drafts.slice(0, POINTS_LIMITS.maxPointDrafts);
}

export interface BuildPointsOptions {
  variant: PointsVariant;
  allowedNumbers: Set<string>;
  maxLength: number;
}

export function buildPointsFromDrafts(
  drafts: PointDraft[],
  options: BuildPointsOptions
): ResumePoint[] {
  const points: ResumePoint[] = [];

  for (const draft of drafts) {
    const text = cleanPointText(draft.text, options.maxLength);
    if (text.length < POINTS_LIMITS.minPointChars) continue;

    const grounding: PointGrounding = groundPointText(text, options.allowedNumbers);
    points.push({
      id: uid(),
      text,
      impact: draft.impact,
      metric: draft.metric,
      method: draft.method,
      variant: options.variant,
      theme: draft.theme,
      ticketKeys: draft.ticketKeys,
      signal: draft.signal,
      grounding,
      gaps: draft.gaps,
      weakOpener: hasWeakOpener(text),
      edited: false,
    });
  }

  return sortPoints(dedupePoints(points)).slice(0, POINTS_LIMITS.maxPoints);
}
