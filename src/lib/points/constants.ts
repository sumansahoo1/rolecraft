import type { PointsSettings } from '@/types';

export const POINTS_LIMITS = {
  /** Hard cap on parsed tickets per run. */
  maxTickets: 40,
  /** Hard cap on pasted ticket text. Input is blocked, not silently truncated. */
  maxInputChars: 30_000,
  /** Hard cap on points returned by one generation run. */
  maxPoints: 5,
  /** Hard cap on model drafts kept before ranking and dedupe. */
  maxPointDrafts: 12,
  /** Default and maximum point length in characters. */
  defaultPointChars: 220,
  maxPointChars: 320,
  minPointChars: 20,
  maxGapsPerPoint: 3,
  maxSavedSets: 20,
  maxThemeChars: 80,
  maxTicketTitleChars: 200,
  maxTicketDescriptionChars: 6_000,
  maxSavedNameChars: 80,
  /** Debounce for draft autosave. */
  draftSaveDelayMs: 500,
} as const;

export const DEFAULT_POINTS_SETTINGS: PointsSettings = {
  variant: 'business',
  groupByTheme: true,
  includeLowSignal: false,
  bullets: false,
  maxLength: POINTS_LIMITS.defaultPointChars,
};

export const POINTS_VARIANT_LABELS: Record<PointsSettings['variant'], string> = {
  business: 'Business / financial',
  technical: 'Technical',
  leadership: 'Leadership / scope',
};
