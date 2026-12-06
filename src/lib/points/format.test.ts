import { describe, expect, it } from 'vitest';
import type { ResumePoint } from '@/types';
import { cleanPointText, dedupePoints, hasWeakOpener, sortPoints, toPlainText } from './format';

function makePoint(overrides: Partial<ResumePoint>): ResumePoint {
  return {
    id: 'id',
    text: 'Cut settlement latency from 5s to 200ms by rewriting receipt queries',
    impact: '',
    metric: null,
    method: null,
    variant: 'business',
    theme: null,
    ticketKeys: [],
    signal: 'medium',
    grounding: { numbers: [], unsourced: [], hasMetric: true },
    gaps: [],
    weakOpener: false,
    edited: false,
    ...overrides,
  };
}

describe('cleanPointText', () => {
  it('strips bullets, markdown, first person wrappers, and the trailing period', () => {
    expect(cleanPointText('- **Responsible for** the payment pipeline.')).toBe(
      'The payment pipeline'
    );
    expect(cleanPointText('• worked on receipt exports.')).toBe('Receipt exports');
  });

  it('collapses whitespace and capitalizes the first letter', () => {
    expect(cleanPointText('   cut   latency   from 5s to 200ms ')).toBe(
      'Cut latency from 5s to 200ms'
    );
  });

  it('never cuts a complete point to a short target length', () => {
    const point =
      'Diagnosed a slow MongoDB payment-ticket query with the Atlas profiler and fixed it with a collation-matched compound index, cutting scanned documents from 300k to 8k per check';
    expect(cleanPointText(point)).toBe(point);
  });

  it('cuts only at a clause boundary when the hard cap is exceeded', () => {
    const point = `${'Built a resilient payment retry worker, '.repeat(12)}and shipped it`;
    const text = cleanPointText(point);
    expect(text.length).toBeLessThanOrEqual(320);
    expect(text.endsWith(' ')).toBe(false);
    expect(text.endsWith(',')).toBe(false);
    expect(text).not.toMatch(/\s(?:a|the|and|to|of|from|by)$/i);
  });
});

describe('hasWeakOpener', () => {
  it('flags weak resume openers', () => {
    expect(hasWeakOpener('Worked on the payments service')).toBe(true);
    expect(hasWeakOpener('Helped the team ship exports')).toBe(true);
    expect(hasWeakOpener('Responsible for reporting')).toBe(true);
  });

  it('accepts a strong verb', () => {
    expect(hasWeakOpener('Cut settlement latency from 5s to 200ms')).toBe(false);
  });
});

describe('dedupePoints', () => {
  it('drops exact duplicates ignoring case and punctuation', () => {
    const result = dedupePoints([
      { text: 'Cut latency from 5s to 200ms' },
      { text: 'cut latency from 5s to 200ms.' },
      { text: 'Built a retry worker' },
    ]);
    expect(result.map((point) => point.text)).toEqual([
      'Cut latency from 5s to 200ms',
      'Built a retry worker',
    ]);
  });

  it('drops empty points', () => {
    expect(dedupePoints([{ text: '   ' }, { text: 'Real point' }])).toHaveLength(1);
  });
});

describe('sortPoints', () => {
  it('puts metric-bearing high-signal points first', () => {
    const sorted = sortPoints([
      makePoint({
        id: 'a',
        text: 'Low signal',
        signal: 'low',
        grounding: { numbers: [], unsourced: [], hasMetric: false },
      }),
      makePoint({ id: 'b', text: 'Metric medium', signal: 'medium' }),
      makePoint({ id: 'c', text: 'Metric high', signal: 'high' }),
    ]);
    expect(sorted.map((point) => point.id)).toEqual(['c', 'b', 'a']);
  });
});

describe('toPlainText', () => {
  it('joins one point per line, with optional bullets', () => {
    expect(toPlainText([{ text: 'One' }, { text: 'Two' }])).toBe('One\nTwo');
    expect(toPlainText([{ text: 'One' }, { text: 'Two' }], true)).toBe('• One\n• Two');
  });
});
