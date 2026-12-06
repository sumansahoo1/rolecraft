'use client';

import { AlertTriangle } from 'lucide-react';
import type { TicketFormat, TicketParseResult } from '@/types';
import { Badge } from '@/components/ui/badge';

interface Props {
  parsed: TicketParseResult;
}

const FORMAT_LABEL: Record<TicketFormat, string> = {
  csv: 'CSV export',
  headers: 'Ticket keys',
  headings: 'Markdown headings',
  blocks: 'Blank-line blocks',
  single: 'Single work block',
};

export function TicketPreview({ parsed }: Props) {
  if (parsed.tickets.length === 0) return null;

  const count = parsed.tickets.length;

  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">
          {count} {count === 1 ? 'ticket' : 'tickets'} detected
        </p>
        <span className="text-muted-foreground text-xs">{FORMAT_LABEL[parsed.format]}</span>
      </div>

      <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
        {parsed.tickets.map((ticket) => (
          <Badge key={ticket.id} variant="outline" className="max-w-full" title={ticket.title}>
            <span className="max-w-[320px] truncate">
              {ticket.key ? `${ticket.key} · ` : ''}
              {ticket.title}
            </span>
          </Badge>
        ))}
      </div>

      {parsed.warnings.length > 0 && (
        <ul className="space-y-1 text-xs text-amber-600 dark:text-amber-500">
          {parsed.warnings.map((warning) => (
            <li key={warning} className="flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" />
              <span>{warning}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
