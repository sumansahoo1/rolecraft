'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  Copy,
  FileText,
  ListChecks,
  Loader2,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type { usePointsMaker } from '@/hooks/usePointsMaker';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { extractTextFromDocx } from '@/lib/parse/docx';
import { extractTextFromPdf } from '@/lib/parse/pdf';
import { POINTS_LIMITS } from '@/lib/points/constants';
import { copyToClipboard } from '@/lib/points/clipboard';
import { toPlainText } from '@/lib/points/format';
import { PointCard } from './PointCard';
import { PointsLibrary } from './PointsLibrary';
import { PointsSettingsBar } from './PointsSettingsBar';
import { TicketPreview } from './TicketPreview';

type PointsMaker = ReturnType<typeof usePointsMaker>;
type InputMode = 'paste' | 'upload' | 'resume';

interface Props {
  pointsMaker: PointsMaker;
}

const EXAMPLE_TICKETS = `PAY-1482 - Finance receipt query times out at month end
The finance receipts page took 5s to load and timed out for large accounts during month-end close.

Work done:
Rewrote the receipt aggregation query, added a composite index on (account_id, created_at), and cached the monthly summary. The page now loads under 200ms.

PAY-1503 - Payment retry worker
Failed payment jobs were retried by hand by the finance operations team.

Work done:
Built a retry worker with capped exponential backoff and dead-letter handling. Removed the manual retry runbook.

PAY-1511 - Reconciliation audit log
No audit trail for receipt exports.

Work done:
Added an immutable audit log for every export with actor, filters, and row count.`;

export function PointsWorkPanel({ pointsMaker }: Props) {
  const {
    inputText,
    setInputText,
    role,
    setRole,
    company,
    setCompany,
    targetRole,
    setTargetRole,
    settings,
    updateSettings,
    parsed,
    points,
    status,
    error,
    refiningId,
    library,
    hasResume,
    generate,
    cancel,
    refinePoint,
    updatePointText,
    normalizePointText,
    deletePoint,
    loadResumeSource,
    saveCurrent,
    deleteSaved,
    loadSaved,
    reset,
  } = pointsMaker;

  const [mode, setMode] = useState<InputMode>('paste');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [showContext, setShowContext] = useState(false);
  const [editing, setEditing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const generating = status === 'generating';
  const overLimit = inputText.length > POINTS_LIMITS.maxInputChars;
  const canGenerate = parsed.tickets.length > 0 && !generating && !overLimit;
  const plainText = toPlainText(points, settings.bullets);

  const handleFile = async (file: File) => {
    setFileLoading(true);
    setFileError(null);
    setFileName(file.name);
    try {
      let extracted: string;
      if (file.name.toLowerCase().endsWith('.pdf')) {
        extracted = await extractTextFromPdf(file);
      } else if (file.name.toLowerCase().endsWith('.docx')) {
        extracted = await extractTextFromDocx(file);
      } else {
        extracted = await file.text();
      }
      setInputText(extracted);
      setMode('paste');
    } catch (err) {
      console.error('Failed to read ticket file:', err);
      const isPdf = file.name.toLowerCase().endsWith('.pdf');
      setFileError(
        isPdf
          ? 'Could not read this PDF. Scanned PDFs need OCR. Try exporting the tickets as text or DOCX.'
          : err instanceof Error
            ? err.message
            : 'Could not read this file.'
      );
    } finally {
      setFileLoading(false);
    }
  };

  const handleLoadResume = () => {
    if (
      inputText.trim().length > 0 &&
      !window.confirm('Replace the current ticket text with work from your master resume?')
    ) {
      return;
    }
    if (!loadResumeSource()) {
      toast.error('No usable work was found in the saved master resume.');
      return;
    }
    setMode('paste');
    toast.success('Loaded work from the master resume');
  };

  const handleCopyAll = async () => {
    if (!plainText) return;
    const ok = await copyToClipboard(plainText);
    if (ok) toast.success('All points copied');
    else toast.error('Could not copy to the clipboard');
  };

  const handleReset = () => {
    if (
      (inputText.trim().length > 0 || points.length > 0) &&
      !window.confirm('Clear the tickets, points, and saved draft?')
    ) {
      return;
    }
    reset();
    setFileName(null);
    setFileError(null);
    setEditing(false);
  };

  return (
    <div className="flex flex-1 flex-col overflow-auto">
      <div className="mx-auto w-full max-w-4xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold">Resume Points</h1>
            <p className="text-muted-foreground text-sm">
              Turn ticket history into 3 to 5 high-impact resume points. Copy the text, or edit the
              points to refine them.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <PointsLibrary
              library={library}
              canSave={points.length > 0}
              onSave={saveCurrent}
              onDelete={deleteSaved}
              onLoad={loadSaved}
            />
            <Button variant="ghost" size="sm" onClick={handleReset}>
              <RotateCcw className="size-4" />
              Reset
            </Button>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="border-destructive/40 bg-destructive/10 text-destructive mb-4 flex items-start gap-2 rounded-lg border p-3 text-sm"
          >
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <Card className="mb-6">
          <CardHeader>
            <CardTitle className="text-base">Tickets</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Tabs value={mode} onValueChange={(value) => setMode(value as InputMode)}>
              <TabsList className="w-full">
                <TabsTrigger value="paste" className="flex-1">
                  Paste tickets
                </TabsTrigger>
                <TabsTrigger value="upload" className="flex-1">
                  Upload file
                </TabsTrigger>
                <TabsTrigger value="resume" className="flex-1">
                  From master resume
                </TabsTrigger>
              </TabsList>

              <TabsContent value="paste" className="mt-4">
                <Textarea
                  value={inputText}
                  onChange={(event) => setInputText(event.target.value)}
                  placeholder={EXAMPLE_TICKETS}
                  aria-label="Ticket text"
                  className="min-h-[260px] resize-y font-mono text-sm"
                />
              </TabsContent>

              <TabsContent value="upload" className="mt-4">
                <div
                  className="border-muted-foreground/25 hover:border-muted-foreground/50 flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-8 text-center transition-colors"
                  onClick={() => fileInputRef.current?.click()}
                >
                  {fileLoading ? (
                    <Loader2 className="text-muted-foreground size-8 animate-spin" />
                  ) : (
                    <Upload className="text-muted-foreground size-8" />
                  )}
                  <div>
                    <p className="text-sm font-medium">{fileName ?? 'Click to upload tickets'}</p>
                    <p className="text-muted-foreground text-xs">
                      PDF, DOCX, CSV, TXT, or a Jira export
                    </p>
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.csv,.txt,.md"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file) void handleFile(file);
                    }}
                  />
                </div>
                {fileError && (
                  <p className="text-destructive mt-2 text-xs">Could not read file: {fileError}</p>
                )}
              </TabsContent>

              <TabsContent value="resume" className="mt-4">
                {hasResume ? (
                  <div className="flex flex-col items-start gap-3 rounded-lg border p-4">
                    <p className="text-sm">
                      Turn the experience, projects, and open-source highlights saved in your master
                      resume into ticket text, then generate stronger points from them.
                    </p>
                    <Button variant="outline" onClick={handleLoadResume}>
                      <FileText className="size-4" />
                      Load work from master resume
                    </Button>
                    <p className="text-muted-foreground text-xs">
                      Read only. The master resume is never changed.
                    </p>
                  </div>
                ) : (
                  <div className="flex flex-col items-start gap-3 rounded-lg border p-4">
                    <p className="text-sm">No master resume is saved in this browser yet.</p>
                    <Button variant="outline" size="sm" render={<Link href="/app/resume" />}>
                      Open Master Resume
                    </Button>
                  </div>
                )}
              </TabsContent>
            </Tabs>

            <TicketPreview parsed={parsed} />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowContext((value) => !value)}
                className="text-muted-foreground hover:text-foreground underline-offset-4 hover:underline"
              >
                {showContext ? 'Hide context fields' : 'Add context (optional)'}
              </button>
              <span className={overLimit ? 'text-destructive' : 'text-muted-foreground'}>
                {inputText.length.toLocaleString()} / {POINTS_LIMITS.maxInputChars.toLocaleString()}{' '}
                characters
              </span>
            </div>

            {showContext && (
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="points-role">Your role</Label>
                  <Input
                    id="points-role"
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                    placeholder="Backend engineer"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="points-company">Company or domain</Label>
                  <Input
                    id="points-company"
                    value={company}
                    onChange={(event) => setCompany(event.target.value)}
                    placeholder="Payments platform"
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="points-target">Target role</Label>
                  <Input
                    id="points-target"
                    value={targetRole}
                    onChange={(event) => setTargetRole(event.target.value)}
                    placeholder="Senior backend engineer"
                  />
                </div>
              </div>
            )}

            <PointsSettingsBar
              settings={settings}
              onChange={updateSettings}
              disabled={generating}
            />

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => void generate()} disabled={!canGenerate}>
                {generating ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Play className="size-4" />
                )}
                {generating ? 'Generating points…' : 'Generate points'}
              </Button>
              {generating && (
                <Button variant="outline" onClick={cancel}>
                  <Square className="size-4" />
                  Cancel
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setInputText(EXAMPLE_TICKETS);
                  setMode('paste');
                }}
              >
                <Sparkles className="size-4" />
                Load example
              </Button>
              {overLimit && (
                <span className="text-destructive text-xs">
                  Input is over the {POINTS_LIMITS.maxInputChars.toLocaleString()} character limit.
                  Split it into smaller batches.
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {(points.length > 0 || generating) && (
          <Card>
            <CardHeader className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <ListChecks className="size-4" />
                Points
                <Badge variant="secondary">{points.length}</Badge>
              </CardTitle>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCopyAll()}
                  disabled={points.length === 0}
                >
                  <Copy className="size-4" />
                  Copy all
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setEditing((value) => !value)}>
                  {editing ? 'Done editing' : 'Edit points'}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {generating ? (
                <div className="flex flex-col gap-3" aria-busy="true">
                  <p className="text-muted-foreground flex items-center gap-2 text-sm">
                    <Sparkles className="size-4 animate-pulse" />
                    Shortlisting the highest-impact work…
                  </p>
                  <Skeleton className="h-16 w-full" />
                  <Skeleton className="h-16 w-5/6" />
                  <Skeleton className="h-16 w-11/12" />
                </div>
              ) : !editing ? (
                <div className="flex flex-col gap-2">
                  <Textarea
                    readOnly
                    value={plainText}
                    rows={Math.min(16, Math.max(6, points.length + 2))}
                    aria-label="All points as plain text"
                    className="resize-y font-mono text-sm"
                  />
                  <p className="text-muted-foreground text-xs">
                    Copy the text above. Choose Edit points to adjust wording, refine a point, or
                    answer a gap question.
                  </p>
                </div>
              ) : (
                points.map((point) => (
                  <PointCard
                    key={point.id}
                    point={point}
                    refining={refiningId === point.id}
                    maxLength={settings.maxLength}
                    onTextChange={(text) => updatePointText(point.id, text)}
                    onBlur={() => normalizePointText(point.id)}
                    onRefine={(answer) => {
                      void refinePoint(point.id, answer).then((ok) => {
                        if (ok) toast.success('Point strengthened');
                      });
                    }}
                    onDelete={() => deletePoint(point.id)}
                  />
                ))
              )}

              {!generating && editing && (
                <p className="text-muted-foreground text-xs">
                  Numbers are checked against your ticket text and context. Numbers flagged in amber
                  were not found in the source. Review every point before using it.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {points.length === 0 && !generating && (
          <div className="text-muted-foreground flex flex-col items-center gap-2 rounded-xl border border-dashed py-12 text-center">
            <ListChecks className="size-6 opacity-50" />
            <p className="text-sm">Your strongest 3 to 5 points will appear here.</p>
            <p className="max-w-md text-xs">
              Paste tickets above, then generate. RoleCraft picks the highest-impact work, not one
              point per ticket, and keeps every point grounded in the ticket text.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
