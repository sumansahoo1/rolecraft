import type { MasterResume } from '@/types';

/**
 * Convert saved master-resume data into ticket-style input text.
 * Read-only: the Resume Points Maker never writes back to the master resume.
 */

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function highlightLines(value: unknown): string[] {
  return asArray(value)
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

export function buildPointsInputFromResume(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return '';
  const resume = raw as Partial<MasterResume> & Record<string, unknown>;
  const blocks: string[] = [];

  for (const item of asArray(resume.experience)) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const company = asString(entry.company);
    const role = asString(entry.role);
    const heading = [company, role].filter(Boolean).join(' — ') || 'Experience';
    const highlights = highlightLines(entry.highlights);
    if (highlights.length === 0) continue;
    blocks.push([heading, ...highlights.map((line) => `- ${line}`)].join('\n'));
  }

  for (const item of asArray(resume.projects)) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const name = asString(entry.name) || 'Project';
    const description = asString(entry.description);
    const highlights = highlightLines(entry.highlights);
    if (!description && highlights.length === 0) continue;
    blocks.push(
      [name, description, ...highlights.map((line) => `- ${line}`)].filter(Boolean).join('\n')
    );
  }

  for (const item of asArray(resume.openSource)) {
    if (!item || typeof item !== 'object') continue;
    const entry = item as Record<string, unknown>;
    const name = asString(entry.name);
    if (!name) continue;
    const description = asString(entry.description);
    const highlights = highlightLines(entry.highlights);
    blocks.push(
      [`Open source: ${name}`, description, ...highlights.map((line) => `- ${line}`)]
        .filter(Boolean)
        .join('\n')
    );
  }

  return blocks.join('\n\n').trim();
}
