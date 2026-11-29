import type { DisplayTarget } from "./types";

export interface StickerLayerSnapshot {
  canvas: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
  opacity: number;
}

export interface LogoStripItemSnapshot {
  image: HTMLImageElement;
  left: number;
  top: number;
  width: number;
  height: number;
  opacity: number;
  filter: string;
}

export interface LogoStripSnapshot {
  left: number;
  top: number;
  width: number;
  height: number;
  opacity: number;
  fadeOutWidth: number;
  items: LogoStripItemSnapshot[];
}

export interface DomVisualSignature {
  key: string;
  hasVisibleCanvas: boolean;
}

export interface ExportStageBridge {
  ready: boolean;
  setSlide: (slideIndex: number, refreshKey: number) => Promise<void>;
  step: (deltaMs: number) => void;
  waitForAssets: () => Promise<void>;
  getStageElement: () => HTMLElement | null;
  getBackgroundColor: () => string;
  getBackgroundCanvases: () => {
    canvas: HTMLCanvasElement;
    left: number;
    top: number;
    width: number;
    height: number;
  }[];
  getLogoStrips: () => LogoStripSnapshot[];
  getStickerLayers: () => StickerLayerSnapshot[];
  getDomVisualSignature: () => DomVisualSignature;
}

declare global {
  interface Window {
    __EXPORT_BRIDGE__?: ExportStageBridge;
  }
}

export interface ExportStageParams {
  baseWidth: number;
  baseHeight: number;
  scale: number;
  displayTarget: DisplayTarget;
}

export function isExportStageMode(): boolean {
  if (typeof window === "undefined") return false;
  return new URLSearchParams(window.location.search).get("exportStage") === "1";
}

export function getExportStageParams(): ExportStageParams {
  if (typeof window === "undefined") {
    return {
      baseWidth: 1920,
      baseHeight: 1080,
      scale: 1,
      displayTarget: "landscape",
    };
  }
  const params = new URLSearchParams(window.location.search);
  const w = Number(params.get("w"));
  const h = Number(params.get("h"));
  const s = Number(params.get("scale"));
  const displayTarget: DisplayTarget =
    params.get("display") === "portrait" ? "portrait" : "landscape";
  return {
    baseWidth: Number.isFinite(w) && w >= 64 ? Math.round(w) : 1920,
    baseHeight: Number.isFinite(h) && h >= 64 ? Math.round(h) : 1080,
    scale: Number.isFinite(s) && s > 0 && s <= 4 ? s : 1,
    displayTarget,
  };
}

interface VirtualTimer {
  id: number;
  callback: (...args: unknown[]) => void;
  args: unknown[];
  triggerAt: number;
  interval: number | null;
}

interface TrackedAnimation {
  originVirtualTime: number;
}

interface VirtualClockController {
  step: (deltaMs: number) => void;
  flushDueTimers: () => void;
  resetClock: () => void;
  nativeSetTimeout: typeof window.setTimeout;
  nativeClearTimeout: typeof window.clearTimeout;
}

let activeClockController: VirtualClockController | null = null;

export function getVirtualClockController(): VirtualClockController | null {
  return activeClockController;
}

/**
 * Installs a deterministic virtual clock and WebGL/viewport patches inside the
 * isolated `?exportStage=1` iframe. Must be called synchronously BEFORE React,
 * GSAP, Framer Motion, or slide components are imported.
 */
export function installExportEnvironment(scale: number): VirtualClockController {
  if (activeClockController) return activeClockController;

  document.documentElement.setAttribute("data-export-mode", "true");

  // 1. Lock devicePixelRatio to the target export scale so WebGL2 canvases
  // (GradientWaves, Grainient, StickerPeel) render at native 1080p / 2K / 4K resolution.
  try {
    Object.defineProperty(window, "devicePixelRatio", {
      configurable: true,
      get: () => scale,
    });
  } catch {
    /* ignore non-configurable environments */
  }

  // 2. Ensure hidden iframe reports visible document state so shader loops stay active.
  try {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      get: () => false,
    });
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => "visible",
    });
  } catch {
    /* ignore */
  }

  // 3. Patch WebGL/WebGL2 contexts to preserveDrawingBuffer so canvases can be
  // composited cleanly via drawImage / toDataURL after every stepped frame.
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function patchedGetContext(
    this: HTMLCanvasElement,
    contextId: string,
    options?: unknown,
  ) {
    if (
      contextId === "webgl" ||
      contextId === "webgl2" ||
      contextId === "experimental-webgl"
    ) {
      const mergedOptions = {
        ...(typeof options === "object" && options !== null ? options : {}),
        preserveDrawingBuffer: true,
      };
      return nativeGetContext.call(
        this,
        contextId as "webgl2",
        mergedOptions as WebGLContextAttributes,
      );
    }
    return nativeGetContext.call(
      this,
      contextId as "2d",
      options as CanvasRenderingContext2DSettings,
    );
  } as typeof HTMLCanvasElement.prototype.getContext;

  // 3b. Fast JPEG encoding for opaque WebGL canvases (e.g. Slide 3 Grainient cards)
  // when cloned via canvas.toDataURL() with no explicit MIME type (~10x faster than PNG).
  const nativeToDataURL = HTMLCanvasElement.prototype.toDataURL;
  HTMLCanvasElement.prototype.toDataURL = function patchedToDataURL(
    this: HTMLCanvasElement,
    type?: string,
    quality?: number,
  ): string {
    if (!type && this.getAttribute("data-export-opaque") === "true") {
      return nativeToDataURL.call(this, "image/jpeg", 0.88);
    }
    return nativeToDataURL.call(this, type, quality);
  };

  // 4. Deterministic virtual clock state
  const nativeDateNow = Date.now.bind(Date);
  const nativeSetTimeout = window.setTimeout.bind(window);
  const nativeClearTimeout = window.clearTimeout.bind(window);

  let virtualNow = 0;
  const baseEpoch = nativeDateNow();
  let nextRafId = 1;
  let nextTimerId = 1;

  const rafQueue = new Map<number, FrameRequestCallback>();
  const timers = new Map<number, VirtualTimer>();
  const trackedAnimations = new WeakMap<Animation, TrackedAnimation>();

  // 5. Patch IntersectionObserver so every observed element immediately reports
  // visible in the hidden export stage.
  class ExportIntersectionObserver implements IntersectionObserver {
    readonly root: Element | Document | null;
    readonly rootMargin: string;
    readonly scrollMargin: string;
    readonly thresholds: ReadonlyArray<number>;
    private readonly callback: IntersectionObserverCallback;
    private readonly targets = new Set<Element>();

    constructor(
      callback: IntersectionObserverCallback,
      options?: IntersectionObserverInit,
    ) {
      this.callback = callback;
      this.root = options?.root ?? null;
      this.rootMargin = options?.rootMargin ?? "0px";
      this.scrollMargin = "0px";
      const t = options?.threshold ?? 0;
      this.thresholds = Array.isArray(t) ? t : [t];
    }

    observe(target: Element): void {
      this.targets.add(target);
      queueMicrotask(() => {
        if (!this.targets.has(target)) return;
        const rect = target.getBoundingClientRect();
        const entry: IntersectionObserverEntry = {
          boundingClientRect: rect,
          intersectionRatio: 1,
          intersectionRect: rect,
          isIntersecting: true,
          rootBounds: null,
          target,
          time: virtualNow,
        };
        try {
          this.callback([entry], this);
        } catch {
          /* ignore observer callback errors */
        }
      });
    }

    unobserve(target: Element): void {
      this.targets.delete(target);
    }

    disconnect(): void {
      this.targets.clear();
    }

    takeRecords(): IntersectionObserverEntry[] {
      return [];
    }
  }

  window.IntersectionObserver = ExportIntersectionObserver;

  // 6. Override clocks & schedulers
  try {
    Object.defineProperty(window.performance, "now", {
      configurable: true,
      writable: true,
      value: () => virtualNow,
    });
  } catch {
    window.performance.now = () => virtualNow;
  }

  Date.now = () => Math.round(baseEpoch + virtualNow);

  window.requestAnimationFrame = (cb: FrameRequestCallback): number => {
    const id = nextRafId++;
    rafQueue.set(id, cb);
    return id;
  };

  window.cancelAnimationFrame = (id: number): void => {
    rafQueue.delete(id);
  };

  const scheduleVirtualTimer = (
    handler: TimerHandler,
    timeout: number | undefined,
    interval: number | null,
    args: unknown[],
  ): number => {
    const id = nextTimerId++;
    const delay = Math.max(0, Number(timeout) || 0);
    const fn: (...cbArgs: unknown[]) => void =
      typeof handler === "function"
        ? (handler as (...cbArgs: unknown[]) => void)
        : () => {
            /* string timers unused */
          };
    timers.set(id, {
      id,
      callback: fn,
      args,
      triggerAt: virtualNow + delay,
      interval,
    });
    return id;
  };

  window.setTimeout = ((
    handler: TimerHandler,
    timeout?: number,
    ...args: unknown[]
  ): number => {
    return scheduleVirtualTimer(handler, timeout, null, args);
  }) as typeof window.setTimeout;

  window.clearTimeout = ((id?: number): void => {
    if (typeof id === "number") timers.delete(id);
  }) as typeof window.clearTimeout;

  window.setInterval = ((
    handler: TimerHandler,
    timeout?: number,
    ...args: unknown[]
  ): number => {
    const delay = Math.max(1, Number(timeout) || 1);
    return scheduleVirtualTimer(handler, delay, delay, args);
  }) as typeof window.setInterval;

  window.clearInterval = ((id?: number): void => {
    if (typeof id === "number") timers.delete(id);
  }) as typeof window.clearInterval;

  const syncDocumentAnimations = () => {
    if (typeof document.getAnimations !== "function") return;
    const animations = document.getAnimations();
    for (const anim of animations) {
      if (anim.playState === "finished" || anim.playState === "idle") {
        continue;
      }

      let tracked = trackedAnimations.get(anim);
      if (!tracked) {
        tracked = { originVirtualTime: virtualNow };
        trackedAnimations.set(anim, tracked);
        try {
          anim.pause();
        } catch {
          /* ignore */
        }
      }

      const elapsed = Math.max(0, virtualNow - tracked.originVirtualTime);
      const timing = anim.effect?.getComputedTiming();
      const endTime =
        typeof timing?.endTime === "number" ? timing.endTime : Infinity;

      try {
        if (Number.isFinite(endTime) && elapsed >= endTime) {
          anim.currentTime = endTime;
          anim.finish();
        } else {
          anim.currentTime = elapsed;
        }
      } catch {
        /* ignore detached/cancelled animation */
      }
    }
  };

  const drainDueTimers = (targetTime: number) => {
    let safety = 0;
    while (safety < 1000) {
      let nextDue: VirtualTimer | null = null;
      for (const timer of timers.values()) {
        if (timer.triggerAt <= targetTime) {
          if (!nextDue || timer.triggerAt < nextDue.triggerAt) {
            nextDue = timer;
          }
        }
      }
      if (!nextDue) break;

      safety += 1;
      virtualNow = Math.max(virtualNow, nextDue.triggerAt);

      if (nextDue.interval !== null) {
        nextDue.triggerAt = virtualNow + nextDue.interval;
      } else {
        timers.delete(nextDue.id);
      }

      try {
        nextDue.callback(...nextDue.args);
      } catch {
        /* keep rendering even if an individual timer throws */
      }
    }
    virtualNow = targetTime;
  };

  const flushAnimationFrames = (timestamp: number) => {
    const entries = Array.from(rafQueue.entries());
    rafQueue.clear();
    for (const [, cb] of entries) {
      try {
        cb(timestamp);
      } catch {
        /* keep rendering even if an individual rAF throws */
      }
    }
  };

  const controller: VirtualClockController = {
    step(deltaMs: number) {
      const targetTime = virtualNow + Math.max(0, deltaMs);
      drainDueTimers(targetTime);
      flushAnimationFrames(virtualNow);
      syncDocumentAnimations();
    },
    flushDueTimers() {
      drainDueTimers(virtualNow);
    },
    resetClock() {
      // Advance slightly to avoid timestamp=0 edge cases on new slides while keeping monotonic virtual time
      virtualNow += 1;
    },
    nativeSetTimeout,
    nativeClearTimeout,
  };

  activeClockController = controller;
  return controller;
}
