import { describe, expect, it } from 'vitest';
import { buildAllowedNumbers } from './grounding';
import { buildPointsFromDrafts, parsePointDrafts } from './validate';

describe('parsePointDrafts', () => {
  it('drops invalid entries and normalizes fields', () => {
    const drafts = parsePointDrafts({
      points: [
        { text: 'Cut latency from 5s to 200ms', signal: 'high', ticketKeys: ['pay-1234', 'bad'] },
        { text: '', signal: 'high' },
        'not an object',
        { nope: true },
      ],
    });

    expect(drafts).toHaveLength(1);
    expect(drafts[0].signal).toBe('high');
    expect(drafts[0].ticketKeys).toEqual(['PAY-1234']);
  });

  it('defaults unknown signals to medium', () => {
    const drafts = parsePointDrafts({
      points: [{ text: 'Built a retry worker', signal: 'urgent' }],
    });
    expect(drafts[0].signal).toBe('medium');
  });

  it('caps gaps and ticket keys', () => {
    const drafts = parsePointDrafts({
      points: [
        {
          text: 'Built a retry worker',
          ticketKeys: ['A-1', 'A-2', 'A-3', 'A-4', 'A-5', 'A-6', 'A-7', 'A-8', 'A-9'],
          gaps: Array.from({ length: 8 }, (_, index) => ({
            question: `Question ${index}`,
            metricFamily: 'latency',
            why: 'why',
          })),
        },
      ],
    });

    expect(drafts[0].ticketKeys).toHaveLength(8);
    expect(drafts[0].gaps).toHaveLength(3);
  });

  it('returns an empty array for malformed payloads', () => {
    expect(parsePointDrafts(null)).toEqual([]);
    expect(parsePointDrafts({ points: 'nope' })).toEqual([]);
  });
});

describe('buildPointsFromDrafts', () => {
  const options = {
    variant: 'business' as const,
    allowedNumbers: buildAllowedNumbers(['Queries improved from 5s to 200ms']),
    maxLength: 220,
  };

  it('cleans text, grounds numbers, and drops short points', () => {
    const points = buildPointsFromDrafts(
      [
        {
          text: '- Cut query latency 96% from 5s to 200ms.',
          impact: 'Faster reporting',
          metric: '5s to 200ms',
          method: 'query rewrite',
          theme: 'Reporting',
          ticketKeys: ['PAY-1'],
          signal: 'high',
          gaps: [],
        },
        {
          text: 'Tiny',
          impact: '',
          metric: null,
          method: null,
          theme: null,
          ticketKeys: [],
          signal: 'low',
          gaps: [],
        },
      ],
      options
    );

    expect(points).toHaveLength(1);
    expect(points[0].text).toBe('Cut query latency 96% from 5s to 200ms');
    expect(points[0].grounding.unsourced).toEqual(['96']);
    expect(points[0].weakOpener).toBe(false);
  });

  it('removes duplicate points', () => {
    const draft = {
      text: 'Built a payment retry worker with capped backoff',
      impact: '',
      metric: null,
      method: null,
      theme: null,
      ticketKeys: [],
      signal: 'medium' as const,
      gaps: [],
    };
    expect(buildPointsFromDrafts([draft, { ...draft }], options)).toHaveLength(1);
  });

  it('keeps only the strongest five points', () => {
    const drafts = Array.from({ length: 8 }, (_, index) => ({
      text: `Delivered distinct payment platform improvement number ${index + 1}`,
      impact: '',
      metric: null,
      method: null,
      theme: null,
      ticketKeys: [],
      signal: index < 3 ? ('high' as const) : ('medium' as const),
      gaps: [],
    }));

    const points = buildPointsFromDrafts(drafts, options);
    expect(points).toHaveLength(5);
    expect(points.slice(0, 3).every((point) => point.signal === 'high')).toBe(true);
  });
});
