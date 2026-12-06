'use client';

import { useState } from 'react';
import { AlertTriangle, Copy, Loader2, Trash2, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import type { ResumePoint } from '@/types';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { copyToClipboard } from '@/lib/points/clipboard';

interface Props {
  point: ResumePoint;
  refining: boolean;
  maxLength: number;
  onTextChange: (text: string) => void;
  onBlur: () => void;
  onRefine: (answer: string) => void;
  onDelete: () => void;
}

export function PointCard({
  point,
  refining,
  maxLength,
  onTextChange,
  onBlur,
  onRefine,
  onDelete,
}: Props) {
  const [answer, setAnswer] = useState('');
  const overLimit = point.text.length > maxLength;
  const primaryGap = point.gaps[0] ?? null;
  const extraGaps = point.gaps.slice(1);

  const handleCopy = async () => {
    const ok = await copyToClipboard(point.text);
    if (ok) toast.success('Point copied');
    else toast.error('Could not copy to the clipboard');
  };

  const handleRefine = () => {
    const trimmed = answer.trim();
    if (!trimmed) return;
    onRefine(trimmed);
    setAnswer('');
  };

  return (
    <Card className="gap-3 py-4">
      <CardContent className="flex flex-col gap-3 px-4">
        <Textarea
          value={point.text}
          onChange={(event) => onTextChange(event.target.value)}
          onBlur={onBlur}
          rows={3}
          aria-label="Resume point"
          className="resize-y text-sm leading-relaxed"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {point.grounding.hasMetric ? (
            <Badge variant="secondary">Metric</Badge>
          ) : (
            <Badge variant="outline">No metric</Badge>
          )}
          {point.grounding.unsourced.length > 0 && (
            <Badge variant="destructive">
              <AlertTriangle />
              Check numbers: {point.grounding.unsourced.join(', ')}
            </Badge>
          )}
          {point.weakOpener && <Badge variant="destructive">Weak opening</Badge>}
          {point.signal === 'low' && <Badge variant="outline">Low signal</Badge>}
          {point.signal === 'high' && <Badge variant="outline">High signal</Badge>}
          {point.theme && <Badge variant="outline">{point.theme}</Badge>}
          {point.ticketKeys.map((key) => (
            <Badge key={key} variant="ghost">
              {key}
            </Badge>
          ))}
          <span className="text-muted-foreground ml-auto text-xs">
            <span className={overLimit ? 'text-amber-600 dark:text-amber-500' : undefined}>
              {point.text.length}
            </span>
            /{maxLength} target
          </span>
        </div>

        {point.grounding.unsourced.length > 0 && (
          <p className="text-xs text-amber-600 dark:text-amber-500">
            These numbers were not found in the source tickets. Replace them with real values or
            remove them before using the point.
          </p>
        )}

        {primaryGap && (
          <div className="bg-muted/40 rounded-lg border p-3">
            <p className="text-sm font-medium">Strengthen this point</p>
            <p className="text-muted-foreground mt-1 text-xs">{primaryGap.question}</p>
            <div className="mt-2 flex gap-2">
              <Input
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    handleRefine();
                  }
                }}
                placeholder={primaryGap.metricFamily}
                disabled={refining}
                className="h-8 text-sm"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={handleRefine}
                disabled={refining || !answer.trim()}
              >
                {refining ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Wand2 className="size-3.5" />
                )}
                Apply
              </Button>
            </div>
            {extraGaps.length > 0 && (
              <ul className="text-muted-foreground mt-2 list-disc space-y-0.5 pl-4 text-xs">
                {extraGaps.map((gap) => (
                  <li key={gap.question}>{gap.question}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={handleCopy}>
            <Copy className="size-3.5" />
            Copy
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={onDelete}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-3.5" />
            Delete
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
