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
  removeRule: (id: string) => void;
  togglePlay: () => void;
  stop: () => void;
}

interface PlaybackStep {
  slideIndex: number;
  durationSec: number;
}

function createWorkflowPreset(index: number): WorkflowPreset {
  return {
    id: `wf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Automation ${index}`,
    rules: [],
  };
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
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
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
    removeRule,
    togglePlay,
    stop,
  };
}
