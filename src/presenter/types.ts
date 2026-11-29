import type { ReactNode } from "react";

/** A single slide in the presentation. */
export interface Slide {
  /** Unique key for React reconciliation (defaults to index if omitted). */
  id?: string;
  /** Optional display label in the workflow builder (defaults to "1", "2", ...). */
  title?: string;
  /** Default duration (seconds) when added to the automation workflow. */
  defaultDuration?: number;
  /** The content rendered for this slide — a full-screen React element. */
  content: ReactNode;
}

/** A single automation step or batch loop in the workflow. */
export interface WorkflowRule {
  /** Unique rule identifier. */
  id: string;
  /** 0-based slide indices included in this step/batch (in playback order). */
  slideIndices: number[];
  /** Seconds to stay on each slide before advancing (default 3). */
  durationSec: number;
  /** How many times to play this slide or batch before moving to the next rule (default 1). */
  repeat: number;
}

/** A named automation workflow preset containing an ordered list of rules. */
export interface WorkflowPreset {
  /** Unique workflow identifier. */
  id: string;
  /** Display name (e.g. "Automation 1"). */
  name: string;
  /** Rules executed in sequence when this workflow runs. */
  rules: WorkflowRule[];
}

/** Custom numeric sticky key binding triggered after activating Ctrl+Shift or Ctrl+Alt. */
export interface StickyKeyBinding {
  /** Unique binding identifier. */
  id: string;
  /** Digit sequence (e.g. "11", "12", "100") typed within 5 seconds. */
  code: string;
  /** Target slide ID/index (for slides) or workflow ID (for workflows). */
  targetId: string;
}

/** Collection of custom sticky key bindings for slides and workflows. */
export interface StickyKeyBindings {
  slides: StickyKeyBinding[];
  workflows: StickyKeyBinding[];
}

/** Supported presentation stage aspect ratios. */
export type AspectRatioMode = "auto" | "16:9" | "4:3" | "9:16" | "3:4";

/** Target display orientation (landscape vs portrait). */
export type DisplayTarget = "landscape" | "portrait";

/** Options accepted by the `usePresenter` hook. */
export interface UsePresenterOptions {
  /** Total number of slides. */
  total: number;
  /** Start on this index (default `0`). */
  startIndex?: number;
  /** When true, Next on the last slide wraps to 0, Prev on 0 wraps to last. */
  loop?: boolean;
}

/** Values returned by the `usePresenter` hook. */
export interface UsePresenterReturn {
  /** Current slide index (0-based). */
  current: number;
  /** Increments when an automation step forces a slide replay. */
  refreshKey: number;
  /** Go to the next slide. */
  next: () => void;
  /** Go to the previous slide. */
  prev: () => void;
  /** Jump to a specific index. Pass `forceRefresh` to remount the slide. */
  goTo: (index: number, forceRefresh?: boolean) => void;
  /** Whether looping is currently enabled. */
  loop: boolean;
  /** Toggle looping on / off. */
  toggleLoop: () => void;
  /** Current stage aspect ratio mode. */
  aspectRatio: AspectRatioMode;
  /** Change the stage aspect ratio mode. */
  setAspectRatio: (ratio: AspectRatioMode) => void;
  /** True when on the first slide (and loop is off). */
  isFirst: boolean;
  /** True when on the last slide (and loop is off). */
  isLast: boolean;
}
