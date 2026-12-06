import { describe, expect, it } from 'vitest';
import { buildPointsInputFromResume } from './resume-source';

describe('buildPointsInputFromResume', () => {
  it('turns experience, projects, and open-source highlights into ticket text', () => {
    const text = buildPointsInputFromResume({
      experience: [
        {
          company: 'Acme',
          role: 'Backend Engineer',
          highlights: ['Cut receipt query latency from 5s to 200ms'],
        },
      ],
      projects: [
        {
          name: 'Ledger CLI',
          description: 'Command line tool for ledger exports',
          highlights: ['Added retry handling'],
        },
      ],
      openSource: [{ name: 'fast-json', description: 'Fixed a parser bug' }],
    });

    expect(text).toContain('Acme — Backend Engineer');
    expect(text).toContain('- Cut receipt query latency from 5s to 200ms');
    expect(text).toContain('Ledger CLI');
    expect(text).toContain('Open source: fast-json');
  });

  it('skips empty sections and handles malformed input', () => {
    expect(buildPointsInputFromResume(null)).toBe('');
    expect(buildPointsInputFromResume({})).toBe('');
    expect(
      buildPointsInputFromResume({ experience: [{ company: '', role: '', highlights: [] }] })
    ).toBe('');
  });
});
