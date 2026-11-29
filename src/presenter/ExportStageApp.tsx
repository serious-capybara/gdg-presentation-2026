import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import "glisse/styles.css";
import { SlideRefreshContext } from "./slideRefreshContext";
import { slideEntriesByDisplay } from "./slides";
import {
  getExportStageParams,
  getVirtualClockController,
} from "./exportVirtualClock";
import type {
  DomVisualSignature,
  ExportStageBridge,
  LogoStripItemSnapshot,
  LogoStripSnapshot,
  StickerLayerSnapshot,
} from "./exportVirtualClock";

// Ensure GSAP never drops or clamps frames under offline virtual-clock stepping
gsap.ticker.lagSmoothing(0);

interface ActiveSlideState {
  slideIndex: number;
  refreshKey: number;
}

function isHiddenByInlineStyle(el: HTMLElement): boolean {
  const s = el.style;
  if (!s) return false;
  if (s.display === "none" || s.visibility === "hidden") return true;
  if (s.opacity === "0" || s.opacity === "0.000" || s.opacity === "0.00") {
    return true;
  }
  return false;
}

function isExcludedLayer(el: Element): boolean {
  return (
    el.getAttribute("data-export-bg") === "true" ||
    el.getAttribute("data-export-stickers") === "true" ||
    el.getAttribute("data-export-strip") === "true"
  );
}

export default function ExportStageApp() {
  const { baseWidth, baseHeight, displayTarget } = getExportStageParams();
  const displayEntries = slideEntriesByDisplay[displayTarget];
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [active, setActive] = useState<ActiveSlideState | null>(null);

  const activeRef = useRef<ActiveSlideState | null>(null);
  const pendingResolveRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    activeRef.current = active;
    if (pendingResolveRef.current) {
      const resolve = pendingResolveRef.current;
      pendingResolveRef.current = null;
      const clock = getVirtualClockController();
      if (clock) {
        clock.nativeSetTimeout(resolve, 16);
      } else {
        resolve();
      }
    }
  }, [active]);

  useEffect(() => {
    const clock = getVirtualClockController();

    const waitNativeMs = (ms: number) =>
      new Promise<void>((resolve) => {
        if (clock) {
          clock.nativeSetTimeout(resolve, ms);
        } else {
          resolve();
        }
      });

    const withNativeTimeout = <T,>(
      promise: Promise<T>,
      timeoutMs: number,
    ): Promise<void> =>
      new Promise<void>((resolve) => {
        let settled = false;
        let timerId: number | undefined;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (timerId !== undefined && clock) {
            clock.nativeClearTimeout(timerId);
          }
          resolve();
        };
        if (clock) {
          timerId = clock.nativeSetTimeout(finish, timeoutMs);
        }
        promise.then(finish, finish);
      });

    const waitForAssets = async () => {
      if (document.fonts?.ready) {
        await withNativeTimeout(document.fonts.ready, 2000);
      }

      const stage = stageRef.current;
      if (!stage) return;

      const imgs = Array.from(stage.querySelectorAll("img"));
      await Promise.all(
        imgs.map(async (img) => {
          // Force eager loading so off-screen marquee/carousel images inside
          // the hidden export iframe never stall img.decode() indefinitely.
          if (img.loading === "lazy") {
            img.loading = "eager";
          }
          if (!img.complete) {
            await new Promise<void>((resolve) => {
              let settled = false;
              let timerId: number | undefined;
              const done = () => {
                if (settled) return;
                settled = true;
                if (timerId !== undefined && clock) {
                  clock.nativeClearTimeout(timerId);
                }
                img.removeEventListener("load", done);
                img.removeEventListener("error", done);
                resolve();
              };
              img.addEventListener("load", done, { once: true });
              img.addEventListener("error", done, { once: true });
              if (clock) {
                timerId = clock.nativeSetTimeout(done, 3500);
              }
            });
          }
          if (
            img.complete &&
            img.naturalWidth > 0 &&
            typeof img.decode === "function"
          ) {
            await withNativeTimeout(img.decode(), 1500);
          }
        }),
      );

      // Give ResizeObserver / WebGL initialization a brief real-clock tick to attach canvases
      await waitNativeMs(24);
    };

    const getBackgroundColor = (): string => {
      const stage = stageRef.current;
      const firstSlideRoot = stage?.firstElementChild as HTMLElement | null;
      if (!firstSlideRoot) return "#060a14";
      const bg = window.getComputedStyle(firstSlideRoot).backgroundColor;
      if (!bg || bg === "rgba(0, 0, 0, 0)" || bg === "transparent") {
        return "#060a14";
      }
      return bg;
    };

    const getBackgroundCanvases = () => {
      const stage = stageRef.current;
      if (!stage) return [];
      const stageRect = stage.getBoundingClientRect();
      const canvases = Array.from(
        stage.querySelectorAll<HTMLCanvasElement>(
          '[data-export-bg="true"] canvas',
        ),
      );
      return canvases
        .map((canvas) => {
          const rect = canvas.getBoundingClientRect();
          return {
            canvas,
            left: rect.left - stageRect.left,
            top: rect.top - stageRect.top,
            width: rect.width,
            height: rect.height,
          };
        })
        .filter((item) => item.width > 0 && item.height > 0);
    };

    const getLogoStrips = (): LogoStripSnapshot[] => {
      const stage = stageRef.current;
      if (!stage) return [];
      const stageRect = stage.getBoundingClientRect();
      const strips = Array.from(
        stage.querySelectorAll<HTMLElement>('[data-export-strip="true"]'),
      );
      const result: LogoStripSnapshot[] = [];

      for (const strip of strips) {
        const stripRect = strip.getBoundingClientRect();
        if (stripRect.width < 1 || stripRect.height < 1) continue;

        // Compute ancestor opacity (e.g. Slide 2/3 motion.div fade-in wrapper)
        let stripOpacity = 1;
        let cur: HTMLElement | null = strip;
        while (cur && cur !== stage) {
          const op = Number.parseFloat(window.getComputedStyle(cur).opacity);
          if (Number.isFinite(op)) stripOpacity *= op;
          cur = cur.parentElement;
        }
        if (stripOpacity <= 0.004) continue;

        const fadeOutWidth = Number.parseFloat(
          strip.getAttribute("data-export-fade") ?? "0",
        );

        const imgs = Array.from(strip.querySelectorAll<HTMLImageElement>("img"));
        const items: LogoStripItemSnapshot[] = [];

        for (const img of imgs) {
          if (!img.complete || img.naturalWidth === 0 || img.naturalHeight === 0) {
            continue;
          }
          const rect = img.getBoundingClientRect();
          // Skip off-screen logos outside the strip's horizontal bounds
          if (
            rect.width < 1 ||
            rect.height < 1 ||
            rect.right <= stripRect.left ||
            rect.left >= stripRect.right
          ) {
            continue;
          }

          let itemOpacity = 1;
          let filter = "none";
          let node: HTMLElement | null = img;
          while (node && node !== strip) {
            const cs = window.getComputedStyle(node);
            const op = Number.parseFloat(cs.opacity);
            if (Number.isFinite(op)) itemOpacity *= op;
            if (filter === "none" && cs.filter && cs.filter !== "none") {
              filter = cs.filter;
            }
            node = node.parentElement;
          }
          if (itemOpacity <= 0.004) continue;

          items.push({
            image: img,
            left: rect.left - stripRect.left,
            top: rect.top - stripRect.top,
            width: rect.width,
            height: rect.height,
            opacity: itemOpacity,
            filter,
          });
        }

        result.push({
          left: stripRect.left - stageRect.left,
          top: stripRect.top - stageRect.top,
          width: stripRect.width,
          height: stripRect.height,
          opacity: stripOpacity,
          fadeOutWidth: Number.isFinite(fadeOutWidth) ? fadeOutWidth : 0,
          items,
        });
      }

      return result;
    };

    const getStickerLayers = (): StickerLayerSnapshot[] => {
      const stage = stageRef.current;
      if (!stage) return [];
      const stageRect = stage.getBoundingClientRect();
      const stickerRoot = stage.querySelector<HTMLElement>(
        '[data-export-stickers="true"]',
      );
      if (!stickerRoot) return [];

      const canvases = Array.from(
        stickerRoot.querySelectorAll<HTMLCanvasElement>("canvas"),
      );
      const layers: StickerLayerSnapshot[] = [];

      for (const canvas of canvases) {
        if (canvas.width === 0 || canvas.height === 0) continue;
        const rect = canvas.getBoundingClientRect();
        if (rect.width < 1 || rect.height < 1) continue;

        let opacity = 1;
        let cur: HTMLElement | null = canvas;
        while (cur && cur !== stage) {
          const op = Number.parseFloat(window.getComputedStyle(cur).opacity);
          if (Number.isFinite(op)) opacity *= op;
          cur = cur.parentElement;
        }
        if (opacity <= 0.004) continue;

        layers.push({
          canvas,
          left: rect.left - stageRect.left,
          top: rect.top - stageRect.top,
          width: rect.width,
          height: rect.height,
          opacity,
        });
      }

      return layers;
    };

    const getDomVisualSignature = (): DomVisualSignature => {
      const stage = stageRef.current;
      if (!stage) return { key: "", hasVisibleCanvas: false };

      let hash = 2166136261;
      const mix = (str: string) => {
        for (let i = 0; i < str.length; i++) {
          hash ^= str.charCodeAt(i);
          hash = Math.imul(hash, 16777619);
        }
      };

      let nodeCount = 0;
      let hasVisibleCanvas = false;

      const walk = (el: Element) => {
        if (isExcludedLayer(el)) return;
        const htmlEl = el as HTMLElement;
        if (isHiddenByInlineStyle(htmlEl)) return;

        nodeCount += 1;
        if (el.tagName === "CANVAS") {
          hasVisibleCanvas = true;
        }
        const css = htmlEl.style?.cssText;
        if (css) {
          mix(css);
          mix("|");
        }
        if (el.tagName === "IMG") {
          mix((el as HTMLImageElement).currentSrc || (el as HTMLImageElement).src);
        }

        const children = el.children;
        for (let i = 0; i < children.length; i++) {
          walk(children[i]);
        }
      };

      walk(stage);

      // Include active WAAPI/CSS animation timestamps on Layer 2A elements
      if (typeof document.getAnimations === "function") {
        const anims = document.getAnimations();
        for (const anim of anims) {
          if (anim.playState === "finished" || anim.playState === "idle") {
            continue;
          }
          const target = (anim.effect as KeyframeEffect | null)?.target;
          if (target instanceof Element) {
            if (
              target.closest(
                '[data-export-bg="true"],[data-export-stickers="true"],[data-export-strip="true"]',
              )
            ) {
              continue;
            }
          }
          const t =
            typeof anim.currentTime === "number"
              ? Math.round(anim.currentTime)
              : 0;
          mix(`a:${t};`);
        }
      }

      // Include text length so text swaps always invalidate cache
      mix(`#n:${nodeCount};t:${stage.textContent?.length ?? 0}`);

      return {
        key: `${nodeCount}:${hash >>> 0}`,
        hasVisibleCanvas,
      };
    };

    const commitActiveState = (next: ActiveSlideState | null) =>
      new Promise<void>((resolve) => {
        let settled = false;
        let safetyTimer: number | undefined;
        const finish = () => {
          if (settled) return;
          settled = true;
          if (safetyTimer !== undefined && clock) {
            clock.nativeClearTimeout(safetyTimer);
          }
          resolve();
        };
        if (clock) {
          safetyTimer = clock.nativeSetTimeout(finish, 2500);
        }
        pendingResolveRef.current = finish;
        setActive(next);
      });

    const bridge: ExportStageBridge = {
      ready: true,
      setSlide: async (slideIndex: number, refreshKey: number) => {
        // Unmount the outgoing slide first and flush due virtual cleanup timers
        // so all outgoing WebGL2 contexts (GradientWaves, StickerPeel, Grainient)
        // are released BEFORE mounting the incoming slide.
        if (activeRef.current !== null) {
          await commitActiveState(null);
          clock?.flushDueTimers();
          await waitNativeMs(16);
        }
        clock?.resetClock();
        await commitActiveState({ slideIndex, refreshKey });
      },
      step: (deltaMs: number) => {
        clock?.step(deltaMs);
      },
      waitForAssets,
      getStageElement: () => stageRef.current,
      getBackgroundColor,
      getBackgroundCanvases,
      getLogoStrips,
      getStickerLayers,
      getDomVisualSignature,
    };

    window.__EXPORT_BRIDGE__ = bridge;
    return () => {
      delete window.__EXPORT_BRIDGE__;
    };
  }, []);

  const entry = active
    ? (displayEntries[active.slideIndex] ?? displayEntries[0])
    : null;
  const SlideComponent = entry?.Component;

  return (
    <SlideRefreshContext.Provider value={active?.refreshKey ?? 0}>
      <div
        ref={stageRef}
        data-export-stage="true"
        style={{
          position: "fixed",
          left: 0,
          top: 0,
          width: `${baseWidth}px`,
          height: `${baseHeight}px`,
          containerType: "size",
          overflow: "hidden",
          backgroundColor: "#060a14",
        }}
      >
        {SlideComponent && active && entry ? (
          <SlideComponent key={`${entry.id}-${active.refreshKey}`} />
        ) : null}
      </div>
    </SlideRefreshContext.Provider>
  );
}
