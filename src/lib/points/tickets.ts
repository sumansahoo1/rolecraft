import type { Ticket, TicketFormat, TicketParseResult } from '@/types';
import { uid } from '@/lib/utils';
import { POINTS_LIMITS } from './constants';

/**
 * Deterministic ticket splitter.
 *
 * Accepts pasted Jira/Linear/GitHub ticket text in several common shapes and
 * returns one entry per ticket. The AI never decides ticket boundaries: the
 * split is visible in the UI before generation runs.
 */

const KEY_HEADER_RE =
  /^\s*(?:#{1,6}\s*)?(?:[-*]\s*)?(?:\[|\()?([A-Z][A-Z0-9]{0,9}-\d+)(?:\]|\))?(?:\s*(?:[:|–—-])\s*|\s+)(.*)$/;

const PREFIX_HEADER_RE =
  /^\s*(?:ticket|issue|story|task|bug)\s*[:#-]\s*([A-Z][A-Z0-9]{0,9}-\d+)\b(?:\s*(?:[:|–—-])\s*|\s+)?(.*)$/i;

const HEADING_RE = /^\s*#{2,6}\s+(.+)$/;

const LABEL_LINE_RE = /^\s*labels?\s*[:\-]\s*(.+)$/im;
const EPIC_LINE_RE = /^\s*(?:epic|parent(?: key)?|project)\s*[:\-]\s*(.+)$/im;
const WORK_DONE_LINE_RE =
  /(?:^|\n)\s*(?:work done|what i did|what was done|implementation|changes made|resolution|actions taken)\s*[:\-]\s*/i;

const KEY_ANYWHERE_RE = /\b([A-Z][A-Z0-9]{0,9}-\d+)\b/;

interface CsvColumns {
  key: string | null;
  title: string | null;
  description: string | null;
  workDone: string | null;
  epic: string | null;
  labels: string | null;
}

function normalize(text: string): string {
  return text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
}

function cleanLine(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (quoted) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        current += char;
      }
      continue;
    }
    if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function headerColumn(header: string, aliases: string[]): string | null {
  const name = header.toLowerCase().replace(/["']/g, '').replace(/\s+/g, ' ').trim();
  return aliases.includes(name) ? name : null;
}

function detectColumns(headerLine: string): CsvColumns | null {
  const headers = splitCsvLine(headerLine).map((cell) => cell.toLowerCase().trim());
  if (headers.length < 2) return null;

  const columns: CsvColumns = {
    key: null,
    title: null,
    description: null,
    workDone: null,
    epic: null,
    labels: null,
  };

  for (const header of headers) {
    const assigned: Array<[keyof CsvColumns, string[]]> = [
      ['key', ['issue key', 'key', 'id', 'ticket', 'ticket id', 'issue', 'issue id']],
      ['title', ['summary', 'title', 'name', 'subject']],
      ['description', ['description', 'details', 'body', 'notes', 'content']],
      [
        'workDone',
        ['work done', 'workdone', 'resolution', 'implementation', 'what i did', 'changes made'],
      ],
      ['epic', ['epic', 'parent', 'parent key', 'project']],
      ['labels', ['labels', 'label', 'tags', 'components']],
    ];
    for (const [field, aliases] of assigned) {
      if (!columns[field] && headerColumn(header, aliases)) {
        columns[field] = header;
        break;
      }
    }
  }

  const hasIdentity = Boolean(columns.key) && Boolean(columns.title || columns.description);
  return hasIdentity ? columns : null;
}

function parseCsv(text: string): Ticket[] | null {
  const lines = text.split('\n').filter((line) => line.trim().length > 0);
  if (lines.length < 2) return null;

  const columns = detectColumns(lines[0]);
  if (!columns) return null;

  const headers = splitCsvLine(lines[0]).map((cell) => cell.toLowerCase().trim());
  const indexOf = (name: string | null): number => (name ? headers.indexOf(name) : -1);
  const keyIndex = indexOf(columns.key);
  const titleIndex = indexOf(columns.title);
  const descriptionIndex = indexOf(columns.description);
  const workDoneIndex = indexOf(columns.workDone);
  const epicIndex = indexOf(columns.epic);
  const labelsIndex = indexOf(columns.labels);

  const tickets: Ticket[] = [];
  for (const line of lines.slice(1)) {
    const cells = splitCsvLine(line);
    if (cells.every((cell) => !cell)) continue;

    const cell = (index: number): string => (index >= 0 ? (cells[index] ?? '').trim() : '');
    const key = cell(keyIndex).toUpperCase() || null;
    const title = cell(titleIndex);
    const description = cell(descriptionIndex);
    const workDone = cell(workDoneIndex);

    if (!key && !title && !description) continue;

    tickets.push({
      id: uid(),
      key,
      title: cleanLine(title || description || key || 'Untitled ticket').slice(
        0,
        POINTS_LIMITS.maxTicketTitleChars
      ),
      description: description || workDone || title,
      workDone: workDone || null,
      epic: cell(epicIndex) || null,
      labels: cell(labelsIndex)
        .split(/[,;|]/)
        .map((label) => label.trim())
        .filter(Boolean),
      segmented: false,
    });
  }

  return tickets.length > 0 ? tickets : null;
}

function trimTitle(value: string): string {
  return cleanLine(value)
    .replace(/^[|:–—-]+\s*/, '')
    .replace(/\s*[|:–—-]+$/, '')
    .slice(0, POINTS_LIMITS.maxTicketTitleChars);
}

function extractMeta(body: string): {
  body: string;
  labels: string[];
  epic: string | null;
} {
  let epic: string | null = null;
  let labels: string[] = [];

  const epicMatch = body.match(EPIC_LINE_RE);
  if (epicMatch) epic = cleanLine(epicMatch[1]) || null;

  const labelMatch = body.match(LABEL_LINE_RE);
  if (labelMatch) {
    labels = labelMatch[1]
      .split(/[,;|]/)
      .map((label) => label.trim())
      .filter(Boolean);
  }

  const cleaned = body.replace(EPIC_LINE_RE, '').replace(LABEL_LINE_RE, '');
  return { body: cleaned, labels, epic };
}

function splitWorkDone(body: string): { description: string; workDone: string | null } {
  const match = WORK_DONE_LINE_RE.exec(body);
  if (!match) return { description: body.trim(), workDone: null };

  const description = body.slice(0, match.index).trim();
  const workDone = body.slice(match.index + match[0].length).trim();
  return { description, workDone: workDone || null };
}

function finalizeBody(body: string): {
  description: string;
  workDone: string | null;
  labels: string[];
  epic: string | null;
} {
  const meta = extractMeta(body);
  const work = splitWorkDone(meta.body);
  return {
    description: work.description.slice(0, POINTS_LIMITS.maxTicketDescriptionChars),
    workDone: work.workDone
      ? work.workDone.slice(0, POINTS_LIMITS.maxTicketDescriptionChars)
      : null,
    labels: meta.labels,
    epic: meta.epic,
  };
}

function headerKey(line: string): { key: string; rest: string } | null {
  const prefixed = PREFIX_HEADER_RE.exec(line);
  if (prefixed) return { key: prefixed[1].toUpperCase(), rest: prefixed[2] ?? '' };

  const direct = KEY_HEADER_RE.exec(line);
  if (direct) return { key: direct[1].toUpperCase(), rest: direct[2] ?? '' };

  return null;
}

function parseHeaders(text: string): Ticket[] | null {
  const lines = text.split('\n');
  const starts: Array<{ index: number; key: string; rest: string }> = [];

  lines.forEach((line, index) => {
    const parsed = headerKey(line);
    if (parsed) starts.push({ index, key: parsed.key, rest: parsed.rest });
  });

  if (starts.length === 0) return null;

  const tickets: Ticket[] = [];
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1].index : lines.length;
    const bodyLines = lines.slice(start.index + 1, end);
    let title = trimTitle(start.rest);

    if (!title) {
      const firstContent = bodyLines.findIndex((line) => line.trim().length > 0);
      if (firstContent >= 0) {
        title = trimTitle(bodyLines[firstContent]);
        bodyLines.splice(firstContent, 1);
      }
    }

    const body = finalizeBody(bodyLines.join('\n'));
    tickets.push({
      id: uid(),
      key: start.key,
      title: title || start.key,
      description: body.description || title || start.key,
      workDone: body.workDone,
      epic: body.epic,
      labels: body.labels,
      segmented: false,
    });
  }

  return tickets;
}

function parseHeadings(text: string): Ticket[] | null {
  const lines = text.split('\n');
  const starts: Array<{ index: number; title: string }> = [];

  lines.forEach((line, index) => {
    const match = HEADING_RE.exec(line);
    if (match) starts.push({ index, title: trimTitle(match[1]) });
  });

  if (starts.length < 2) return null;

  const tickets: Ticket[] = [];
  for (let i = 0; i < starts.length; i++) {
    const start = starts[i];
    const end = i + 1 < starts.length ? starts[i + 1].index : lines.length;
    const rawBody = lines.slice(start.index + 1, end).join('\n');
    const body = finalizeBody(rawBody);
    const key = KEY_ANYWHERE_RE.exec(`${start.title}\n${body.description}`)?.[1] ?? null;

    tickets.push({
      id: uid(),
      key: key ? key.toUpperCase() : null,
      title: start.title || 'Untitled ticket',
      description: body.description || start.title,
      workDone: body.workDone,
      epic: body.epic,
      labels: body.labels,
      segmented: false,
    });
  }

  return tickets;
}

function parseBlocks(text: string): Ticket[] {
  const blocks = text
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  if (blocks.length < 2) {
    const trimmed = text.trim();
    const firstLine = trimmed.split('\n')[0] ?? '';
    const key = KEY_ANYWHERE_RE.exec(firstLine)?.[1] ?? null;
    const body = finalizeBody(trimmed);
    return [
      {
        id: uid(),
        key: key ? key.toUpperCase() : null,
        title: trimTitle(firstLine) || 'Pasted work',
        description: body.description || trimmed,
        workDone: body.workDone,
        epic: body.epic,
        labels: body.labels,
        segmented: true,
      },
    ];
  }

  const tickets: Ticket[] = [];
  for (const block of blocks) {
    const firstLine = block.split('\n')[0] ?? '';
    const key = KEY_ANYWHERE_RE.exec(firstLine)?.[1] ?? null;
    const body = finalizeBody(block);
    tickets.push({
      id: uid(),
      key: key ? key.toUpperCase() : null,
      title: trimTitle(firstLine) || 'Work item',
      description: body.description || block,
      workDone: body.workDone,
      epic: body.epic,
      labels: body.labels,
      segmented: true,
    });
  }
  return tickets;
}

function detectFormat(text: string): TicketFormat {
  if (parseCsv(text)) return 'csv';
  if (parseHeaders(text)) return 'headers';
  if (parseHeadings(text)) return 'headings';
  if (text.split(/\n\s*\n/).filter((block) => block.trim()).length >= 2) return 'blocks';
  return 'single';
}

export function parseTickets(rawText: string): TicketParseResult {
  const warnings: string[] = [];
  let text = normalize(rawText);

  if (!text.trim()) {
    return { tickets: [], format: 'single', truncated: false, warnings };
  }

  let truncated = false;
  if (text.length > POINTS_LIMITS.maxInputChars) {
    text = text.slice(0, POINTS_LIMITS.maxInputChars);
    truncated = true;
    warnings.push(
      `Input was longer than ${POINTS_LIMITS.maxInputChars.toLocaleString()} characters and was truncated. Split the paste into smaller batches for better results.`
    );
  }

  const format = detectFormat(text);
  const parsed =
    format === 'csv'
      ? (parseCsv(text) ?? [])
      : format === 'headers'
        ? (parseHeaders(text) ?? [])
        : format === 'headings'
          ? (parseHeadings(text) ?? [])
          : parseBlocks(text);

  let tickets = parsed.filter(
    (ticket) => ticket.title.trim().length > 0 || ticket.description.trim()
  );
  tickets = tickets.slice(0, POINTS_LIMITS.maxTickets);

  if (parsed.length > POINTS_LIMITS.maxTickets) {
    truncated = true;
    warnings.push(
      `Only the first ${POINTS_LIMITS.maxTickets} tickets were kept. Split the paste to process the rest.`
    );
  }

  if (tickets.length === 1 && !tickets[0].key) {
    warnings.push(
      'No ticket keys were detected, so this was treated as one work block. Add a key per ticket (for example PAY-1234) to split them.'
    );
  }

  const duplicateKeys = tickets
    .map((ticket) => ticket.key)
    .filter((key, index, keys): key is string => Boolean(key) && keys.indexOf(key) !== index);

  if (duplicateKeys.length > 0) {
    warnings.push(`Duplicate ticket keys found: ${[...new Set(duplicateKeys)].join(', ')}.`);
  }

  return { tickets, format, truncated, warnings };
}
