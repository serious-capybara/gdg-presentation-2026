import { useState, useEffect, useCallback, useMemo } from "react";
import type { WorkflowRule } from "./types";

interface UseWorkflowOptions {
  /** Total number of slides available. */
  totalSlides: number;
  /** Callback to navigate to a 0-based slide index. */
  goTo: (index: number, forceRefresh?: boolean) => void;
}

export interface UseWorkflowReturn {
  rules: WorkflowRule[];
  isPlaying: boolean;
  canPlay: boolean;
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

/**
 * Manages slide automation rules (single slides or batch ranges with
 * per-slide duration and repeat counts) and drives timed playback.
 */
export function useWorkflow({
  totalSlides,
  goTo,
}: UseWorkflowOptions): UseWorkflowReturn {
  const [rules, setRules] = useState<WorkflowRule[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);

  // Flatten all rules into an ordered list of timed steps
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
  const activePlaying = isPlaying && canPlay && stepIndex < steps.length;

  // Drive playback timer
  useEffect(() => {
    if (!activePlaying) return;

    const currentStep = steps[stepIndex];
    if (!currentStep) return;

    goTo(currentStep.slideIndex, true);

    const timer = window.setTimeout(() => {
      if (stepIndex + 1 < steps.length) {
        setStepIndex((prev) => prev + 1);
      } else {
        setIsPlaying(false);
        setStepIndex(0);
        goTo(steps[0]?.slideIndex ?? 0, true);
      }
    }, currentStep.durationSec * 1000);

    return () => window.clearTimeout(timer);
  }, [activePlaying, stepIndex, steps, goTo]);

  const addRule = useCallback(
    (slideIndices: number[], durationSec = 3, repeat = 1) => {
      if (slideIndices.length === 0) return;
      const sorted = [...new Set(slideIndices)].sort((a, b) => a - b);
      setRules((prev) => [
        ...prev,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          slideIndices: sorted,
          durationSec,
          repeat,
        },
      ]);
    },
    [],
  );

  const updateRule = useCallback(
    (id: string, patch: Partial<Omit<WorkflowRule, "id">>) => {
      setRules((prev) =>
        prev.map((rule) => (rule.id === id ? { ...rule, ...patch } : rule)),
      );
    },
    [],
  );

  const removeRule = useCallback((id: string) => {
    setRules((prev) => {
      const next = prev.filter((rule) => rule.id !== id);
      if (next.length === 0) {
        setIsPlaying(false);
        setStepIndex(0);
      }
      return next;
    });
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
    rules,
    isPlaying: activePlaying,
    canPlay,
    addRule,
    updateRule,
    removeRule,
    togglePlay,
    stop,
  };
}
