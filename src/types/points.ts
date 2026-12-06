// ─── Resume Points Maker ─────────────────────────────────────

export type PointsVariant = 'technical' | 'business' | 'leadership';

export type TicketSignal = 'high' | 'medium' | 'low';

/** One ticket parsed from pasted or uploaded ticket text. */
export interface Ticket {
  id: string;
  key: string | null;
  title: string;
  description: string;
  workDone: string | null;
  epic: string | null;
  labels: string[];
  /** True when the parser had to split a headerless blob. */
  segmented: boolean;
}

export type TicketFormat = 'csv' | 'headers' | 'headings' | 'blocks' | 'single';

export interface TicketParseResult {
  tickets: Ticket[];
  format: TicketFormat;
  truncated: boolean;
  warnings: string[];
}

/** A question that would strengthen a point with a missing metric. */
export interface ValueGap {
  question: string;
  metricFamily: string;
  why: string;
}

export interface PointGrounding {
  /** Numeric tokens found in the point text. */
  numbers: string[];
  /** Numeric tokens not present in the source tickets or user answers. */
  unsourced: string[];
  hasMetric: boolean;
}

export interface ResumePoint {
  id: string;
  text: string;
  impact: string;
  metric: string | null;
  method: string | null;
  variant: PointsVariant;
  theme: string | null;
  ticketKeys: string[];
  signal: TicketSignal;
  grounding: PointGrounding;
  gaps: ValueGap[];
  weakOpener: boolean;
  edited: boolean;
}

export interface PointsSettings {
  variant: PointsVariant;
  groupByTheme: boolean;
  includeLowSignal: boolean;
  bullets: boolean;
  maxLength: number;
}

export interface PointsDraft {
  inputText: string;
  role: string;
  company: string;
  targetRole: string;
  settings: PointsSettings;
  points: ResumePoint[];
  updatedAt: string;
}

export interface SavedPointSet {
  id: string;
  name: string;
  createdAt: string;
  points: ResumePoint[];
  settings: PointsSettings;
}
