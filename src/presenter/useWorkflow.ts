import { useState, useEffect, useCallback, useMemo } from "react";
import type { WorkflowPreset, WorkflowRule } from "./types";

interface UseWorkflowOptions {
  /** Total number of slides available. */
  totalSlides: number;
  /** Callback to navigate to a 0-based slide index. */
  goTo: (index: number, forceRefresh?: boolean) => void;
}

export interface UseWorkflowReturn {
  workflows: WorkflowPreset[];
  activeWorkflowId: string;
  activeWorkflowIndex: number;
  rules: WorkflowRule[];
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
  importWorkflows: (imported: WorkflowPreset[]) => number;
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
}

export function serializeWorkflowsToJson(
  workflows: WorkflowPreset[],
  activeWorkflowId: string,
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
  return JSON.stringify(payload, null, 2);
}

export function parseWorkflowsFromJson(
  rawText: string,
  totalSlides: number,
): WorkflowPreset[] {
  const parsed: unknown = JSON.parse(rawText);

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

  return sanitized;
}

/**
 * Manages multiple named automation workflows (each with slide rules,
 * per-slide duration, and repeat counts) and drives continuous looping playback.
 */
export function useWorkflow({
  totalSlides,
  goTo,
}: UseWorkflowOptions): UseWorkflowReturn {
  const [workflows, setWorkflows] = useState<WorkflowPreset[]>(() => [
    { id: "wf-default-1", name: "Automation 1", rules: [] },
  ]);
  const [activeWorkflowId, setActiveWorkflowId] = useState("wf-default-1");
  const [isPlaying, setIsPlaying] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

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

  const importWorkflows = useCallback((imported: WorkflowPreset[]): number => {
    if (imported.length === 0) return 0;
    setWorkflows((prev) => {
      const onlyEmptyDefault =
        prev.length === 1 && prev[0].rules.length === 0;
      const next = onlyEmptyDefault ? imported : [...prev, ...imported];
      setActiveWorkflowId(imported[0].id);
      setIsPlaying(false);
      setStepIndex(0);
      return next;
    });
    return imported.length;
  }, []);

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
    importWorkflows,
    togglePlay,
    stop,
  };
}
