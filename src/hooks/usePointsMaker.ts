'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointsSettings, ResumePoint, SavedPointSet } from '@/types';
import {
  createChatCompletion,
  extractJsonFromLLMResponse,
  RESUME_POINTS_PROMPT,
  RESUME_POINT_REFINE_PROMPT,
} from '@/lib/ai';
import { describePipelineError } from '@/lib/ai/error-copy';
import {
  clearPointsDraft,
  getExtractionJson,
  getModel,
  getPointsDraft,
  getPointsLibrary,
  getProvider,
  getProviderApiKey,
  setPointsDraft,
  setPointsLibrary,
} from '@/lib/storage';
import { DEFAULT_POINTS_SETTINGS, POINTS_LIMITS } from '@/lib/points/constants';
import {
  buildAllowedNumbers,
  extractNumberTokens,
  groundPointText,
  normalizeNumber,
} from '@/lib/points/grounding';
import { cleanPointText, hasWeakOpener } from '@/lib/points/format';
import { buildPointsInputFromResume } from '@/lib/points/resume-source';
import { parseTickets } from '@/lib/points/tickets';
import { buildPointsFromDrafts, parsePointDrafts } from '@/lib/points/validate';
import { uid } from '@/lib/utils';

export type PointsStatus = 'idle' | 'generating' | 'done' | 'error';

function isAbort(err: unknown): boolean {
  return err instanceof Error && err.name === 'AbortError';
}

function pointsErrorCopy(err: unknown): string {
  const friendly = describePipelineError(err);
  if (!friendly.startsWith('Pipeline failed')) return friendly;
  return err instanceof Error && err.message
    ? err.message
    : 'Could not generate resume points. Try again.';
}

const SETTINGS_DEFAULTS = DEFAULT_POINTS_SETTINGS;

export function usePointsMaker() {
  const [inputText, setInputText] = useState('');
  const [role, setRole] = useState('');
  const [company, setCompany] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [settings, setSettings] = useState<PointsSettings>({ ...SETTINGS_DEFAULTS });
  const [points, setPoints] = useState<ResumePoint[]>([]);
  const [status, setStatus] = useState<PointsStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [refiningId, setRefiningId] = useState<string | null>(null);
  const [library, setLibrary] = useState<SavedPointSet[]>([]);
  const [hasResume, setHasResume] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const controllerRef = useRef<AbortController | null>(null);
  const refineControllerRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const mountedRef = useRef(true);
  const extraAllowedRef = useRef<Set<string>>(new Set());

  const current = useCallback((runId: number) => {
    return mountedRef.current && runIdRef.current === runId;
  }, []);

  const parsed = useMemo(() => parseTickets(inputText), [inputText]);

  // ─── Hydrate draft and library ────────────────────────────
  /* eslint-disable react-hooks/set-state-in-effect -- draft and saved library live in localStorage, so they can only be read after mount */
  useEffect(() => {
    mountedRef.current = true;
    const draft = getPointsDraft();
    if (draft) {
      if (typeof draft.inputText === 'string') setInputText(draft.inputText);
      if (typeof draft.role === 'string') setRole(draft.role);
      if (typeof draft.company === 'string') setCompany(draft.company);
      if (typeof draft.targetRole === 'string') setTargetRole(draft.targetRole);
      if (draft.settings) setSettings({ ...SETTINGS_DEFAULTS, ...draft.settings });
      if (Array.isArray(draft.points) && draft.points.length > 0) {
        setPoints(draft.points);
        setStatus('done');
      }
    }
    setHasResume(getExtractionJson() !== null);
    setLibrary(getPointsLibrary());
    setHydrated(true);

    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
      refineControllerRef.current?.abort();
    };
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  // ─── Draft autosave ───────────────────────────────────────
  useEffect(() => {
    if (!hydrated) return;
    const timer = setTimeout(() => {
      setPointsDraft({
        inputText,
        role,
        company,
        targetRole,
        settings,
        points,
        updatedAt: new Date().toISOString(),
      });
    }, POINTS_LIMITS.draftSaveDelayMs);
    return () => clearTimeout(timer);
  }, [hydrated, inputText, role, company, targetRole, settings, points]);

  const ticketTexts = useMemo(
    () =>
      parsed.tickets.flatMap((ticket) => [
        ticket.key,
        ticket.title,
        ticket.description,
        ticket.workDone,
        ticket.epic,
        ticket.labels.join(' '),
      ]),
    [parsed.tickets]
  );

  const allowedFor = useCallback(
    (extra: string[] = []): Set<string> => {
      const allowed = buildAllowedNumbers([...ticketTexts, role, company, targetRole, ...extra]);
      for (const value of extraAllowedRef.current) allowed.add(value);
      return allowed;
    },
    [ticketTexts, role, company, targetRole]
  );

  // ─── Generate ─────────────────────────────────────────────
  const generate = useCallback(async (): Promise<boolean> => {
    const tickets = parsed.tickets;
    if (tickets.length === 0) {
      setError('Paste at least one ticket before generating points.');
      setStatus('error');
      return false;
    }

    const provider = getProvider();
    const apiKey = getProviderApiKey(provider);
    if (!apiKey) {
      setError('Set your AI provider API key in Settings before generating points.');
      setStatus('error');
      return false;
    }

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    setStatus('generating');
    setError(null);

    try {
      const payload = tickets.map((ticket) => ({
        key: ticket.key,
        title: ticket.title,
        description: ticket.description,
        workDone: ticket.workDone,
        epic: ticket.epic,
        labels: ticket.labels,
      }));

      const result = await createChatCompletion({
        provider,
        model: getModel(),
        apiKey,
        messages: [
          { role: 'system', content: RESUME_POINTS_PROMPT },
          {
            role: 'user',
            content: [
              `<tickets>\n${JSON.stringify(payload)}\n</tickets>`,
              `<settings>\n${JSON.stringify({
                variant: settings.variant,
                groupByTheme: settings.groupByTheme,
                includeLowSignal: settings.includeLowSignal,
                maxLength: settings.maxLength,
              })}\n</settings>`,
              `<context>\n${JSON.stringify({ role, company, targetRole })}\n</context>`,
            ].join('\n\n'),
          },
        ],
        temperature: 0.3,
        maxTokens: 8192,
        signal: controller.signal,
      });

      if (!current(runId)) return false;

      const drafts = parsePointDrafts(extractJsonFromLLMResponse(result.content));
      const next = buildPointsFromDrafts(drafts, {
        variant: settings.variant,
        allowedNumbers: allowedFor(),
        maxLength: settings.maxLength,
      });

      if (next.length === 0) {
        throw new Error(
          'The model returned no usable points. Add more detail to the tickets and try again.'
        );
      }

      setPoints(next);
      setStatus('done');
      return true;
    } catch (err) {
      if (controller.signal.aborted || isAbort(err) || !current(runId)) return false;
      setError(pointsErrorCopy(err));
      setStatus('error');
      return false;
    }
  }, [parsed.tickets, settings, role, company, targetRole, allowedFor, current]);

  const cancel = useCallback(() => {
    runIdRef.current += 1;
    controllerRef.current?.abort();
    refineControllerRef.current?.abort();
    controllerRef.current = null;
    refineControllerRef.current = null;
    setRefiningId(null);
    setStatus((previous) => {
      if (previous === 'generating' || previous === 'error') {
        return points.length > 0 ? 'done' : 'idle';
      }
      return previous;
    });
  }, [points.length]);

  // ─── Refine one point with a user answer ──────────────────
  const refinePoint = useCallback(
    async (pointId: string, answer: string): Promise<boolean> => {
      const point = points.find((item) => item.id === pointId);
      const cleanAnswer = answer.trim();
      if (!point || !cleanAnswer || refiningId) return false;

      const provider = getProvider();
      const apiKey = getProviderApiKey(provider);
      if (!apiKey) {
        setError('Set your AI provider API key in Settings before refining points.');
        return false;
      }

      refineControllerRef.current?.abort();
      const controller = new AbortController();
      refineControllerRef.current = controller;
      const runId = runIdRef.current;
      setRefiningId(pointId);
      setError(null);

      try {
        const related = parsed.tickets.filter(
          (ticket) => ticket.key && point.ticketKeys.includes(ticket.key)
        );
        const contextTickets = related.length > 0 ? related : parsed.tickets;
        const payload = contextTickets.slice(0, 12).map((ticket) => ({
          key: ticket.key,
          title: ticket.title,
          description: ticket.description,
          workDone: ticket.workDone,
        }));

        const result = await createChatCompletion({
          provider,
          model: getModel(),
          apiKey,
          messages: [
            { role: 'system', content: RESUME_POINT_REFINE_PROMPT },
            {
              role: 'user',
              content: [
                `<point>\n${JSON.stringify({
                  text: point.text,
                  impact: point.impact,
                  metric: point.metric,
                  method: point.method,
                  theme: point.theme,
                  ticketKeys: point.ticketKeys,
                  signal: point.signal,
                  gaps: point.gaps,
                })}\n</point>`,
                `<answer>\n${cleanAnswer}\n</answer>`,
                `<tickets>\n${JSON.stringify(payload)}\n</tickets>`,
              ].join('\n\n'),
            },
          ],
          temperature: 0.2,
          maxTokens: 2048,
          signal: controller.signal,
        });

        if (!current(runId)) return false;

        for (const token of extractNumberTokens(cleanAnswer)) {
          extraAllowedRef.current.add(normalizeNumber(token));
        }

        const drafts = parsePointDrafts(extractJsonFromLLMResponse(result.content));
        const built = buildPointsFromDrafts(drafts, {
          variant: settings.variant,
          allowedNumbers: allowedFor([cleanAnswer]),
          maxLength: settings.maxLength,
        })[0];

        if (!built) throw new Error('The model did not return a usable point.');

        setPoints((previous) =>
          previous.map((item) =>
            item.id === pointId
              ? {
                  ...built,
                  id: item.id,
                  edited: true,
                  theme: built.theme ?? item.theme,
                  ticketKeys: built.ticketKeys.length > 0 ? built.ticketKeys : item.ticketKeys,
                  gaps: built.gaps.filter((gap) => gap.question.trim().length > 0),
                }
              : item
          )
        );
        return true;
      } catch (err) {
        if (controller.signal.aborted || isAbort(err) || !current(runId)) return false;
        setError(pointsErrorCopy(err));
        return false;
      } finally {
        if (mountedRef.current) setRefiningId(null);
      }
    },
    [points, refiningId, parsed.tickets, settings, allowedFor, current]
  );

  // ─── Local edits ──────────────────────────────────────────
  const updatePointText = useCallback(
    (pointId: string, text: string) => {
      for (const token of extractNumberTokens(text)) {
        extraAllowedRef.current.add(normalizeNumber(token));
      }
      setPoints((previous) =>
        previous.map((point) =>
          point.id === pointId
            ? {
                ...point,
                text,
                edited: true,
                grounding: groundPointText(text, allowedFor([text])),
                weakOpener: hasWeakOpener(text),
              }
            : point
        )
      );
    },
    [allowedFor]
  );

  const normalizePointText = useCallback(
    (pointId: string) => {
      setPoints((previous) =>
        previous.map((point) => {
          if (point.id !== pointId) return point;
          const text = cleanPointText(point.text, settings.maxLength);
          return {
            ...point,
            text,
            grounding: groundPointText(text, allowedFor([text])),
            weakOpener: hasWeakOpener(text),
          };
        })
      );
    },
    [settings.maxLength, allowedFor]
  );

  const deletePoint = useCallback((pointId: string) => {
    setPoints((previous) => previous.filter((point) => point.id !== pointId));
  }, []);

  const updateSettings = useCallback((patch: Partial<PointsSettings>) => {
    setSettings((previous) => ({ ...previous, ...patch }));
  }, []);

  // ─── Master resume import ─────────────────────────────────
  const loadResumeSource = useCallback((): boolean => {
    const text = buildPointsInputFromResume(getExtractionJson());
    if (!text) return false;
    setInputText(text);
    setPoints([]);
    setStatus('idle');
    setError(null);
    return true;
  }, []);

  // ─── Library ──────────────────────────────────────────────
  const saveCurrent = useCallback(
    (name: string): boolean => {
      if (points.length === 0) return false;
      const entry: SavedPointSet = {
        id: uid(),
        name: name.trim().slice(0, POINTS_LIMITS.maxSavedNameChars) || 'Untitled points',
        createdAt: new Date().toISOString(),
        points,
        settings,
      };
      const next = [entry, ...getPointsLibrary()].slice(0, POINTS_LIMITS.maxSavedSets);
      setPointsLibrary(next);
      setLibrary(next);
      return true;
    },
    [points, settings]
  );

  const deleteSaved = useCallback((id: string) => {
    const next = getPointsLibrary().filter((item) => item.id !== id);
    setPointsLibrary(next);
    setLibrary(next);
  }, []);

  const loadSaved = useCallback((id: string): boolean => {
    const saved = getPointsLibrary().find((item) => item.id === id);
    if (!saved) return false;
    setPoints(saved.points);
    setSettings({ ...SETTINGS_DEFAULTS, ...saved.settings });
    setStatus('done');
    setError(null);
    return true;
  }, []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    refineControllerRef.current?.abort();
    runIdRef.current += 1;
    extraAllowedRef.current.clear();
    setInputText('');
    setRole('');
    setCompany('');
    setTargetRole('');
    setSettings({ ...SETTINGS_DEFAULTS });
    setPoints([]);
    setStatus('idle');
    setError(null);
    clearPointsDraft();
  }, []);

  return {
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
  };
}
