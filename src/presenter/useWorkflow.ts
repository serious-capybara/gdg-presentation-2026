import { useState, useEffect, useCallback, useMemo } from "react";
import type {
  StickyKeyBinding,
  StickyKeyBindings,
  WorkflowPreset,
  WorkflowRule,
} from "./types";

const STICKY_STORAGE_KEY = "gdg-presenter-sticky-keys";

interface UseWorkflowOptions {
  /** Total number of slides available. */
  totalSlides: number;
  /** Callback to navigate to a 0-based slide index. */
  goTo: (index: number, forceRefresh?: boolean) => void;
}

export interface StickyBindingResult {
  ok: boolean;
  error?: string;
}

export interface UseWorkflowReturn {
  workflows: WorkflowPreset[];
  activeWorkflowId: string;
  activeWorkflowIndex: number;
  rules: WorkflowRule[];
  stickyBindings: StickyKeyBindings;
  isPlaying: boolean;
  canPlay: boolean;
  addWorkflow: () => void;
  renameWorkflow: (id: string, name: string) => void;
  removeWorkflow: (id: string) => void;
  selectWorkflow: (id: string) => void;
  switchWorkflowByIndex: (index: number, autoPlay?: boolean) => void;
  addRule: (slideIndices: number[], durationSec?: number, repeat?: number) => void;
  updateRule: (id: string, patch: Partial<Omit<WorkflowRule, "id">>) => void;
  moveRule: (id: string, direction: "up" | "down") => void;
  removeRule: (id: string) => void;
  addStickyBinding: (
    kind: "slides" | "workflows",
    code: string,
    targetId: string,
  ) => StickyBindingResult;
  removeStickyBinding: (kind: "slides" | "workflows", id: string) => void;
  importWorkflows: (
    imported: WorkflowPreset[],
    importedSticky?: StickyKeyBindings,
  ) => number;
  togglePlay: () => void;
  stop: () => void;
}

interface PlaybackStep {
  slideIndex: number;
  durationSec: number;
}

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createWorkflowPreset(index: number): WorkflowPreset {
  return {
    id: createId("wf"),
    name: `Automation ${index}`,
    rules: [],
  };
}

function loadStickyBindings(): StickyKeyBindings {
  if (typeof window === "undefined") {
    return { slides: [], workflows: [] };
  }
  try {
    const raw = window.localStorage.getItem(STICKY_STORAGE_KEY);
    if (!raw) return { slides: [], workflows: [] };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") {
      return { slides: [], workflows: [] };
    }
    const obj = parsed as { slides?: unknown; workflows?: unknown };
    const sanitizeList = (list: unknown): StickyKeyBinding[] => {
      if (!Array.isArray(list)) return [];
      const seenCodes = new Set<string>();
      const out: StickyKeyBinding[] = [];
      for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const rec = item as { id?: unknown; code?: unknown; targetId?: unknown };
        const code = typeof rec.code === "string" ? rec.code.trim() : "";
        const targetId =
          typeof rec.targetId === "string" ? rec.targetId.trim() : "";
        if (!/^\d{1,6}$/.test(code) || !targetId || seenCodes.has(code)) {
          continue;
        }
        seenCodes.add(code);
        out.push({
          id:
            typeof rec.id === "string" && rec.id.trim().length > 0
              ? rec.id
              : createId("sticky"),
          code,
          targetId,
        });
      }
      return out;
    };
    return {
      slides: sanitizeList(obj.slides),
      workflows: sanitizeList(obj.workflows),
    };
  } catch {
    return { slides: [], workflows: [] };
  }
}

export interface ExportedWorkflowPayload {
  version: 1;
  exportedAt: string;
  activeWorkflowIndex: number;
  workflows: {
    name: string;
    rules: {
      slideIndices: number[];
      durationSec: number;
      repeat: number;
    }[];
  }[];
  stickyBindings?: {
    slides: { code: string; targetId: string }[];
    workflows: { code: string; workflowIndex: number }[];
  };
}

export interface ParsedWorkflowImport {
  workflows: WorkflowPreset[];
  stickyBindings?: StickyKeyBindings;
}

export function serializeWorkflowsToJson(
  workflows: WorkflowPreset[],
  activeWorkflowId: string,
  stickyBindings?: StickyKeyBindings,
): string {
  const activeIdx = Math.max(
    0,
    workflows.findIndex((w) => w.id === activeWorkflowId),
  );
  const payload: ExportedWorkflowPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    activeWorkflowIndex: activeIdx,
    workflows: workflows.map((wf) => ({
      name: wf.name.trim() || "Untitled Automation",
      rules: wf.rules.map((r) => ({
        slideIndices: [...r.slideIndices],
        durationSec: r.durationSec,
        repeat: r.repeat,
      })),
    })),
  };

  if (stickyBindings) {
    const slideEntries = stickyBindings.slides.map((b) => ({
      code: b.code,
      targetId: b.targetId,
    }));
    const workflowEntries: { code: string; workflowIndex: number }[] = [];
    for (const b of stickyBindings.workflows) {
      const wfIdx = workflows.findIndex((w) => w.id === b.targetId);
      if (wfIdx >= 0) {
        workflowEntries.push({ code: b.code, workflowIndex: wfIdx });
      }
    }
    if (slideEntries.length > 0 || workflowEntries.length > 0) {
      payload.stickyBindings = {
        slides: slideEntries,
        workflows: workflowEntries,
      };
    }
  }

  return JSON.stringify(payload, null, 2);
}

export function parseWorkflowsFromJson(
  rawText: string,
  totalSlides: number,
): ParsedWorkflowImport {
  const cleaned = rawText.replace(/^\uFEFF/, "").trim();
  const parsed: unknown = JSON.parse(cleaned);

  let rawList: unknown[];
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    "workflows" in parsed &&
    Array.isArray((parsed as { workflows: unknown }).workflows)
  ) {
    rawList = (parsed as { workflows: unknown[] }).workflows;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    "rules" in parsed &&
    Array.isArray((parsed as { rules: unknown }).rules)
  ) {
    rawList = [parsed];
  } else {
    throw new Error("Invalid workflow JSON structure.");
  }

  const sanitized: WorkflowPreset[] = [];
  for (let i = 0; i < rawList.length; i++) {
    const item = rawList[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as { name?: unknown; rules?: unknown };
    const name =
      typeof obj.name === "string" && obj.name.trim().length > 0
        ? obj.name.trim()
        : `Imported ${i + 1}`;
    const rawRules = Array.isArray(obj.rules) ? obj.rules : [];
    const rules: WorkflowRule[] = [];

    for (const rawRule of rawRules) {
      if (!rawRule || typeof rawRule !== "object") continue;
      const r = rawRule as {
        slideIndices?: unknown;
        durationSec?: unknown;
        repeat?: unknown;
      };
      if (!Array.isArray(r.slideIndices)) continue;
      const validIndices = r.slideIndices
        .map((n) => Math.floor(Number(n)))
        .filter(
          (idx) =>
            Number.isFinite(idx) &&
            idx >= 0 &&
            (totalSlides === 0 || idx < totalSlides),
        );
      if (validIndices.length === 0) continue;

      rules.push({
        id: createId("rule"),
        slideIndices: validIndices,
        durationSec: Math.max(1, Number(r.durationSec) || 3),
        repeat: Math.max(1, Math.floor(Number(r.repeat) || 1)),
      });
    }

    sanitized.push({
      id: createId("wf"),
      name,
      rules,
    });
  }

  if (sanitized.length === 0) {
    throw new Error("No valid workflows found in the selected JSON file.");
  }

  let stickyBindings: StickyKeyBindings | undefined;
  if (
    parsed &&
    typeof parsed === "object" &&
    "stickyBindings" in parsed &&
    parsed.stickyBindings &&
    typeof parsed.stickyBindings === "object"
  ) {
    const rawSticky = parsed.stickyBindings as {
      slides?: unknown;
      workflows?: unknown;
    };
    const slidesOut: StickyKeyBinding[] = [];
    const workflowsOut: StickyKeyBinding[] = [];

    if (Array.isArray(rawSticky.slides)) {
      const seen = new Set<string>();
      for (const entry of rawSticky.slides) {
        if (!entry || typeof entry !== "object") continue;
        const e = entry as { code?: unknown; targetId?: unknown };
        const code = typeof e.code === "string" ? e.code.trim() : "";
        const targetId =
          typeof e.targetId === "string" ? e.targetId.trim() : "";
        if (!/^\d{1,6}$/.test(code) || !targetId || seen.has(code)) continue;
        seen.add(code);
        slidesOut.push({ id: createId("sticky"), code, targetId });
      }
    }

    if (Array.isArray(rawSticky.workflows)) {
      const seen = new Set<string>();
      for (const entry of rawSticky.workflows) {
        if (!entry || typeof entry !== "object") continue;
        const e = entry as { code?: unknown; workflowIndex?: unknown };
        const code = typeof e.code === "string" ? e.code.trim() : "";
        const wfIdx = Math.floor(Number(e.workflowIndex));
        if (
          !/^\d{1,6}$/.test(code) ||
          !Number.isFinite(wfIdx) ||
          wfIdx < 0 ||
          wfIdx >= sanitized.length ||
          seen.has(code)
        ) {
          continue;
        }
        seen.add(code);
        workflowsOut.push({
          id: createId("sticky"),
          code,
          targetId: sanitized[wfIdx].id,
        });
      }
    }

    if (slidesOut.length > 0 || workflowsOut.length > 0) {
      stickyBindings = { slides: slidesOut, workflows: workflowsOut };
    }
  }

  return { workflows: sanitized, stickyBindings };
}

/**
 * Manages multiple named automation workflows (each with slide rules,
 * per-slide duration, and repeat counts), custom sticky key bindings,
 * and drives continuous looping playback.
 */
export function useWorkflow({
  totalSlides,
  goTo,
}: UseWorkflowOptions): UseWorkflowReturn {
  const [workflows, setWorkflows] = useState<WorkflowPreset[]>(() => [
    { id: "wf-default-1", name: "Automation 1", rules: [] },
  ]);
  const [activeWorkflowId, setActiveWorkflowId] = useState("wf-default-1");
  const [stickyBindings, setStickyBindings] = useState<StickyKeyBindings>(() =>
    loadStickyBindings(),
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STICKY_STORAGE_KEY,
        JSON.stringify(stickyBindings),
      );
    } catch {
      // Ignore storage quota or private-mode restrictions
    }
  }, [stickyBindings]);

  const activeWorkflowIndex = useMemo(() => {
    const idx = workflows.findIndex((w) => w.id === activeWorkflowId);
    return idx >= 0 ? idx : 0;
  }, [workflows, activeWorkflowId]);

  const activeWorkflow = workflows[activeWorkflowIndex] ?? workflows[0];
  const rules = useMemo(() => activeWorkflow?.rules ?? [], [activeWorkflow]);

  // Flatten active workflow rules into an ordered list of timed steps
  const steps = useMemo<PlaybackStep[]>(() => {
    const out: PlaybackStep[] = [];
    for (const rule of rules) {
      const validIndices = rule.slideIndices.filter(
        (idx) => idx >= 0 && idx < totalSlides,
      );
      if (validIndices.length === 0) continue;

      const repeats = Math.max(1, Math.floor(rule.repeat || 1));
      const duration = Math.max(1, Number(rule.durationSec) || 3);

      for (let r = 0; r < repeats; r++) {
        for (const slideIndex of validIndices) {
          out.push({ slideIndex, durationSec: duration });
        }
      }
    }
    return out;
  }, [rules, totalSlides]);

  const canPlay = steps.length > 0;
  const activePlaying = isPlaying && canPlay;

  // Drive continuous looping playback timer
  useEffect(() => {
    if (!activePlaying) return;

    const currentStep = steps[stepIndex % steps.length];
    if (!currentStep) return;

    goTo(currentStep.slideIndex, true);

    const timer = window.setTimeout(() => {
      setStepIndex((prev) => prev + 1);
    }, currentStep.durationSec * 1000);

    return () => window.clearTimeout(timer);
  }, [activePlaying, stepIndex, steps, goTo]);

  const addWorkflow = useCallback(() => {
    setWorkflows((prev) => {
      const next = createWorkflowPreset(prev.length + 1);
      setActiveWorkflowId(next.id);
      setIsPlaying(false);
      setStepIndex(0);
      return [...prev, next];
    });
  }, []);

  const renameWorkflow = useCallback((id: string, name: string) => {
    setWorkflows((prev) =>
      prev.map((wf) => (wf.id === id ? { ...wf, name } : wf)),
    );
  }, []);

  const removeWorkflow = useCallback(
    (id: string) => {
      setWorkflows((prev) => {
        if (prev.length <= 1) return prev;
        const next = prev.filter((wf) => wf.id !== id);
        if (activeWorkflow?.id === id) {
          setActiveWorkflowId(next[0].id);
          setIsPlaying(false);
          setStepIndex(0);
        }
        return next;
      });
      setStickyBindings((prev) => ({
        ...prev,
        workflows: prev.workflows.filter((b) => b.targetId !== id),
      }));
    },
    [activeWorkflow],
  );

  const selectWorkflow = useCallback((id: string) => {
    setActiveWorkflowId(id);
    setIsPlaying(false);
    setStepIndex(0);
  }, []);

  const switchWorkflowByIndex = useCallback(
    (index: number, autoPlay = true) => {
      const target = workflows[index];
      if (!target) return;
      setActiveWorkflowId(target.id);
      setStepIndex(0);
      setIsPlaying(autoPlay && target.rules.length > 0);
    },
    [workflows],
  );

  const addRule = useCallback(
    (slideIndices: number[], durationSec = 3, repeat = 1) => {
      if (slideIndices.length === 0 || !activeWorkflow) return;
      const sorted = [...new Set(slideIndices)].sort((a, b) => a - b);
      const newRule: WorkflowRule = {
        id: createId("rule"),
        slideIndices: sorted,
        durationSec,
        repeat,
      };
      setWorkflows((prev) =>
        prev.map((wf) =>
          wf.id === activeWorkflow.id
            ? { ...wf, rules: [...wf.rules, newRule] }
            : wf,
        ),
      );
    },
    [activeWorkflow],
  );

  const updateRule = useCallback(
    (id: string, patch: Partial<Omit<WorkflowRule, "id">>) => {
      if (!activeWorkflow) return;
      setWorkflows((prev) =>
        prev.map((wf) =>
          wf.id === activeWorkflow.id
            ? {
                ...wf,
                rules: wf.rules.map((rule) =>
                  rule.id === id ? { ...rule, ...patch } : rule,
                ),
              }
            : wf,
        ),
      );
    },
    [activeWorkflow],
  );

  const moveRule = useCallback(
    (id: string, direction: "up" | "down") => {
      if (!activeWorkflow) return;
      setWorkflows((prev) =>
        prev.map((wf) => {
          if (wf.id !== activeWorkflow.id) return wf;
          const idx = wf.rules.findIndex((r) => r.id === id);
          if (idx < 0) return wf;
          const targetIdx = direction === "up" ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= wf.rules.length) return wf;
          const nextRules = [...wf.rules];
          const [moved] = nextRules.splice(idx, 1);
          nextRules.splice(targetIdx, 0, moved);
          return { ...wf, rules: nextRules };
        }),
      );
    },
    [activeWorkflow],
  );

  const removeRule = useCallback(
    (id: string) => {
      if (!activeWorkflow) return;
      setWorkflows((prev) =>
        prev.map((wf) => {
          if (wf.id !== activeWorkflow.id) return wf;
          const nextRules = wf.rules.filter((rule) => rule.id !== id);
          if (nextRules.length === 0) {
            setIsPlaying(false);
            setStepIndex(0);
          }
          return { ...wf, rules: nextRules };
        }),
      );
    },
    [activeWorkflow],
  );

  const addStickyBinding = useCallback(
    (
      kind: "slides" | "workflows",
      rawCode: string,
      targetId: string,
    ): StickyBindingResult => {
      const code = rawCode.trim();
      if (!/^\d{1,6}$/.test(code)) {
        return {
          ok: false,
          error: "Enter a number between 1 and 6 digits.",
        };
      }
      if (!targetId.trim()) {
        return {
          ok: false,
          error: "Select a target first.",
        };
      }
      const existing = stickyBindings[kind];
      if (existing.some((b) => b.code === code)) {
        return {
          ok: false,
          error: `Number "${code}" is already assigned.`,
        };
      }
      const nextBinding: StickyKeyBinding = {
        id: createId("sticky"),
        code,
        targetId,
      };
      setStickyBindings((prev) => ({
        ...prev,
        [kind]: [...prev[kind], nextBinding],
      }));
      return { ok: true };
    },
    [stickyBindings],
  );

  const removeStickyBinding = useCallback(
    (kind: "slides" | "workflows", id: string) => {
      setStickyBindings((prev) => ({
        ...prev,
        [kind]: prev[kind].filter((b) => b.id !== id),
      }));
    },
    [],
  );

  const importWorkflows = useCallback(
    (
      imported: WorkflowPreset[],
      importedSticky?: StickyKeyBindings,
    ): number => {
      if (imported.length === 0) return 0;
      setWorkflows((prev) => {
        const onlyEmptyDefault =
          prev.length === 1 && prev[0].rules.length === 0;
        return onlyEmptyDefault ? imported : [...prev, ...imported];
      });
      if (importedSticky) {
        setStickyBindings((prev) => {
          const mergeByCode = (
            current: StickyKeyBinding[],
            incoming: StickyKeyBinding[],
          ) => {
            if (incoming.length === 0) return current;
            const incomingCodes = new Set(incoming.map((b) => b.code));
            return [
              ...current.filter((b) => !incomingCodes.has(b.code)),
              ...incoming,
            ];
          };
          return {
            slides: mergeByCode(prev.slides, importedSticky.slides),
            workflows: mergeByCode(prev.workflows, importedSticky.workflows),
          };
        });
      }
      setActiveWorkflowId(imported[0].id);
      setIsPlaying(false);
      setStepIndex(0);
      return imported.length;
    },
    [],
  );

  const togglePlay = useCallback(() => {
    if (!canPlay) return;
    setIsPlaying((prev) => {
      if (!prev) {
        setStepIndex(0);
      }
      return !prev;
    });
  }, [canPlay]);

  const stop = useCallback(() => {
    setIsPlaying(false);
    setStepIndex(0);
  }, []);

  return {
    workflows,
    activeWorkflowId: activeWorkflow?.id ?? activeWorkflowId,
    activeWorkflowIndex,
    rules,
    stickyBindings,
    isPlaying: activePlaying,
    canPlay,
    addWorkflow,
    renameWorkflow,
    removeWorkflow,
    selectWorkflow,
    switchWorkflowByIndex,
    addRule,
    updateRule,
    moveRule,
    removeRule,
    addStickyBinding,
    removeStickyBinding,
    importWorkflows,
    togglePlay,
    stop,
  };
}
