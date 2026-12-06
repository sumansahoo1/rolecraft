import { describe, expect, it } from 'vitest';
import { parseTickets } from './tickets';
import { POINTS_LIMITS } from './constants';

describe('parseTickets', () => {
  it('splits ticket-key headers and separates work done', () => {
    const result = parseTickets(`PAY-1234 - Optimize finance receipt queries
The finance receipts report took 5s to load.

Work done:
Rewrote the aggregation query and added composite indexes. Result: 200ms.

PAY-1240: Add receipt retry
Retries failed receipt exports automatically.`);

    expect(result.format).toBe('headers');
    expect(result.tickets).toHaveLength(2);
    expect(result.tickets[0].key).toBe('PAY-1234');
    expect(result.tickets[0].title).toBe('Optimize finance receipt queries');
    expect(result.tickets[0].workDone).toContain('composite indexes');
    expect(result.tickets[1].key).toBe('PAY-1240');
  });

  it('parses a Jira-style CSV export with quoted descriptions', () => {
    const result = parseTickets(
      [
        'Issue key,Summary,Description,Labels,Epic',
        'PAY-1,Fix receipt export,"Export failed for 1,200 receipts, fixed the retry loop",finance;bug,Payments',
        'PAY-2,Add audit log,Record every export action,compliance,Payments',
      ].join('\n')
    );

    expect(result.format).toBe('csv');
    expect(result.tickets).toHaveLength(2);
    expect(result.tickets[0].description).toContain('1,200 receipts');
    expect(result.tickets[0].labels).toEqual(['finance', 'bug']);
    expect(result.tickets[0].epic).toBe('Payments');
  });

  it('splits headerless blocks on blank lines', () => {
    const result = parseTickets(
      'Payment retry worker\nBuilt a retry worker for failed payment jobs.\n\nSearch latency\nCut search latency from 2s to 400ms by adding a cache.'
    );

    expect(result.format).toBe('blocks');
    expect(result.tickets).toHaveLength(2);
    expect(result.tickets[0].title).toBe('Payment retry worker');
    expect(result.tickets[1].title).toBe('Search latency');
    expect(result.tickets.every((ticket) => ticket.key === null)).toBe(true);
  });

  it('treats a single paste as one segmented block', () => {
    const result = parseTickets(
      'Worked on query optimization of finance receipts. Queries improved from 5s to under 200ms.'
    );

    expect(result.tickets).toHaveLength(1);
    expect(result.tickets[0].segmented).toBe(true);
    expect(result.warnings.join(' ')).toContain('No ticket keys were detected');
  });

  it('extracts labels and epic from header bodies', () => {
    const result = parseTickets(`PAY-9 - Receipt indexing
Epic: Payments platform
Labels: database, performance
Added indexes for receipt lookup.`);

    expect(result.tickets[0].epic).toBe('Payments platform');
    expect(result.tickets[0].labels).toEqual(['database', 'performance']);
    expect(result.tickets[0].description).not.toContain('Labels:');
  });

  it('caps the ticket count and warns', () => {
    const input = Array.from(
      { length: POINTS_LIMITS.maxTickets + 3 },
      (_, index) => `ABC-${1000 + index} - Ticket ${index}\nDetails ${index}`
    ).join('\n\n');

    const result = parseTickets(input);
    expect(result.tickets).toHaveLength(POINTS_LIMITS.maxTickets);
    expect(result.truncated).toBe(true);
    expect(result.warnings.join(' ')).toContain('Only the first');
  });

  it('warns about duplicate keys', () => {
    const result = parseTickets('PAY-1 - First\nA\n\nPAY-1 - Second\nB');
    expect(result.warnings.join(' ')).toContain('Duplicate ticket keys');
  });

  it('returns an empty result for empty input', () => {
    const result = parseTickets('   ');
    expect(result.tickets).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});
