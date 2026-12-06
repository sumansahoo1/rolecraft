import { describe, expect, it } from 'vitest';
import {
  buildAllowedNumbers,
  extractNumberTokens,
  findUnsourcedNumbers,
  groundPointText,
  hasNumericMetric,
  normalizeNumber,
} from './grounding';

describe('normalizeNumber', () => {
  it('canonicalizes separators and trailing zeros', () => {
    expect(normalizeNumber('1,000')).toBe('1000');
    expect(normalizeNumber('1000')).toBe('1000');
    expect(normalizeNumber('99.90')).toBe('99.9');
  });
});

describe('extractNumberTokens', () => {
  it('finds numbers with units and ranges', () => {
    expect(extractNumberTokens('Cut latency from 5s to <200ms for 1,200 receipts')).toEqual([
      '5',
      '200',
      '1,200',
    ]);
  });
});

describe('buildAllowedNumbers', () => {
  it('collects every number from the sources', () => {
    const allowed = buildAllowedNumbers(['PAY-1234 took 5s', 'Now under 200ms']);
    expect(allowed.has('1234')).toBe(true);
    expect(allowed.has('5')).toBe(true);
    expect(allowed.has('200')).toBe(true);
  });

  it('ignores empty sources', () => {
    expect(buildAllowedNumbers([null, undefined, ''])).toEqual(new Set());
  });
});

describe('findUnsourcedNumbers', () => {
  it('accepts numbers present in the tickets', () => {
    const allowed = buildAllowedNumbers(['Queries improved from 5s to 200ms']);
    expect(findUnsourcedNumbers('Cut query latency from 5s to 200ms', allowed)).toEqual([]);
  });

  it('flags computed numbers that were never in the tickets', () => {
    const allowed = buildAllowedNumbers(['Queries improved from 5s to 200ms']);
    expect(findUnsourcedNumbers('Cut query latency 96% from 5s to 200ms', allowed)).toEqual(['96']);
  });

  it('flags numbers that only appear in the generated text', () => {
    const allowed = buildAllowedNumbers(['Added indexes']);
    expect(findUnsourcedNumbers('Reduced cost by 40% across 3 services', allowed)).toEqual([
      '40',
      '3',
    ]);
  });

  it('does not repeat the same unsourced number', () => {
    const allowed = buildAllowedNumbers(['Added indexes']);
    expect(findUnsourcedNumbers('Saved 20 hours and 20 reviews', allowed)).toEqual(['20']);
  });
});

describe('groundPointText', () => {
  it('returns numbers, unsourced numbers, and metric presence', () => {
    const allowed = buildAllowedNumbers(['Queries improved from 5s to 200ms']);
    expect(groundPointText('Cut query latency from 5s to 200ms', allowed)).toEqual({
      numbers: ['5', '200'],
      unsourced: [],
      hasMetric: true,
    });
  });

  it('marks a point without numbers as metric-free', () => {
    expect(hasNumericMetric('Built a retry worker for payment exports')).toBe(false);
  });
});
