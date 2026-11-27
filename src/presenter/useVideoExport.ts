import { useCallback, useEffect, useRef, useState } from "react";
import { createContext, destroyContext, domToCanvas } from "modern-screenshot";
import type { Context as ScreenshotContext } from "modern-screenshot";
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type {
  ExportStageBridge,
  LogoStripSnapshot,
} from "./exportVirtualClock";
import type { AspectRatioMode, WorkflowPreset } from "./types";

export type ExportStatus =
  | "idle"
  | "preparing"
  | "rendering"
  | "processing"
  | "done"
  | "error";

export type ExportQuality = "1080p" | "2k" | "4k";
export type ExportFps = 24 | 30 | 60;
export type ExportSpeedMode = "fast" | "maximum";

export interface ExportOptions {
  workflow: WorkflowPreset;
  quality: ExportQuality;
  ratio: AspectRatioMode;
  fps: ExportFps;
  speedMode: ExportSpeedMode;
}

export interface ExportDimensions {
  width: number;
  height: number;
  baseWidth: number;
  baseHeight: number;
  scale: number;
  bitrate: number;
  fps: ExportFps;
}

interface ExportStep {
  slideIndex: number;
  durationSec: number;
}

const BASE_STAGE_HEIGHT = 1080;

const QUALITY_SPEC: Record<
  ExportQuality,
  {
    height: number;
    bitrate24: number;
    bitrate30: number;
    bitrate60: number;
    label: string;
  }
> = {
  "1080p": {
    height: 1080,
    bitrate24: 8_000_000,
    bitrate30: 10_000_000,
    bitrate60: 14_000_000,
    label: "1080p Full HD",
  },
  "2k": {
    height: 1440,
    bitrate24: 15_000_000,
    bitrate30: 18_000_000,
    bitrate60: 26_000_000,
    label: "2K QHD (1440p)",
  },
  "4k": {
    height: 2160,
    bitrate24: 26_000_000,
    bitrate30: 32_000_000,
    bitrate60: 48_000_000,
    label: "4K UHD (2160p)",
  },
};

export function getExportDimensions(
  quality: ExportQuality,
  ratio: AspectRatioMode,
  fps: ExportFps = 30,
): ExportDimensions {
  const spec = QUALITY_SPEC[quality];
  const height = spec.height & ~1;
  const scale = height / BASE_STAGE_HEIGHT;

  let aspect: number;
  if (ratio === "16:9") {
    aspect = 16 / 9;
  } else if (ratio === "4:3") {
    aspect = 4 / 3;
  } else {
    const winW = typeof window !== "undefined" ? window.innerWidth : 1920;
    const winH = typeof window !== "undefined" ? window.innerHeight : 1080;
    aspect = winW / Math.max(1, winH);
  }

  const baseHeight = BASE_STAGE_HEIGHT;
  const baseWidth = Math.max(2, Math.round(baseHeight * aspect) & ~1);
  const width = Math.max(2, Math.round(height * aspect) & ~1);
  const bitrate =
    fps === 60
      ? spec.bitrate60
      : fps === 24
        ? spec.bitrate24
        : spec.bitrate30;

  return { width, height, baseWidth, baseHeight, scale, bitrate, fps };
}

export function flattenWorkflowSteps(
  workflow: WorkflowPreset,
  totalSlides: number,
): ExportStep[] {
  const steps: ExportStep[] = [];
  for (const rule of workflow.rules) {
    const valid = rule.slideIndices.filter(
      (idx) => idx >= 0 && idx < totalSlides,
    );
    if (valid.length === 0) continue;
    const repeats = Math.max(1, Math.floor(rule.repeat || 1));
    const duration = Math.max(1, Number(rule.durationSec) || 3);
    for (let r = 0; r < repeats; r++) {
      for (const slideIndex of valid) {
        steps.push({ slideIndex, durationSec: duration });
      }
    }
  }
  return steps;
}

async function pickWebCodecsConfig(
  width: number,
  height: number,
  bitrate: number,
  fps: ExportFps,
): Promise<{
  muxerCodec: "avc" | "vp9";
  encoderConfig: VideoEncoderConfig;
} | null> {
  if (typeof VideoEncoder === "undefined") return null;

  const candidates: {
    muxerCodec: "avc" | "vp9";
    codec: string;
  }[] = [
    // Constrained Baseline / Baseline profiles never emit B-frames (monotonic DTS)
    { muxerCodec: "avc", codec: "avc1.42e03e" },
    { muxerCodec: "avc", codec: "avc1.42003e" },
    { muxerCodec: "avc", codec: "avc1.42e03c" },
    { muxerCodec: "avc", codec: "avc1.42003c" },
    { muxerCodec: "avc", codec: "avc1.42e033" },
    { muxerCodec: "avc", codec: "avc1.420033" },
    { muxerCodec: "avc", codec: "avc1.42e02a" },
    { muxerCodec: "avc", codec: "avc1.42002a" },
    { muxerCodec: "avc", codec: "avc1.42e028" },
    { muxerCodec: "avc", codec: "avc1.420028" },
    { muxerCodec: "avc", codec: "avc1.4d003e" },
    { muxerCodec: "avc", codec: "avc1.4d003c" },
    { muxerCodec: "avc", codec: "avc1.4d0033" },
    { muxerCodec: "avc", codec: "avc1.4d002a" },
    { muxerCodec: "avc", codec: "avc1.64003e" },
    { muxerCodec: "avc", codec: "avc1.64003c" },
    { muxerCodec: "avc", codec: "avc1.640033" },
    { muxerCodec: "avc", codec: "avc1.64002a" },
    { muxerCodec: "vp9", codec: "vp09.00.61.08" },
    { muxerCodec: "vp9", codec: "vp09.00.60.08" },
    { muxerCodec: "vp9", codec: "vp09.00.51.08" },
    { muxerCodec: "vp9", codec: "vp09.00.41.08" },
    { muxerCodec: "vp9", codec: "vp09.00.10.08" },
  ];

  for (const cand of candidates) {
    const config: VideoEncoderConfig = {
      codec: cand.codec,
      width,
      height,
      bitrate,
      framerate: fps,
      latencyMode: "realtime",
      ...(cand.muxerCodec === "avc" ? { avc: { format: "avc" as const } } : {}),
    };
    try {
      const res = await VideoEncoder.isConfigSupported(config);
      if (res.supported) {
        return { muxerCodec: cand.muxerCodec, encoderConfig: config };
      }
    } catch {
      /* try next codec */
    }
  }
  return null;
}

function triggerFileDownload(url: string, fileName: string) {
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function createImmediateYield(): { yieldTick: () => Promise<void>; dispose: () => void } {
  if (typeof MessageChannel === "undefined") {
    return { yieldTick: () => sleep(0), dispose: () => {} };
  }
  const channel = new MessageChannel();
  let pendingResolve: (() => void) | null = null;
  channel.port1.onmessage = () => {
    const fn = pendingResolve;
    pendingResolve = null;
    fn?.();
  };
  return {
    yieldTick: () =>
      new Promise<void>((resolve) => {
        pendingResolve = resolve;
        channel.port2.postMessage(null);
      }),
    dispose: () => {
      channel.port1.onmessage = null;
      channel.port1.close();
      channel.port2.close();
    },
  };
}

function isElementNode(node: Node): node is Element {
  return node.nodeType === 1;
}

function isHiddenInlineElement(node: Element): boolean {
  const s = (node as HTMLElement).style;
  if (!s) return false;
  if (s.display === "none" || s.visibility === "hidden") return true;
  if (s.opacity === "0" || s.opacity === "0.000" || s.opacity === "0.00") {
    return true;
  }
  return false;
}

function drawLogoStripLayer(
  outputCtx: CanvasRenderingContext2D,
  strip: LogoStripSnapshot,
  scaleX: number,
  scaleY: number,
  scratchCanvas: HTMLCanvasElement,
  scratchCtx: CanvasRenderingContext2D,
) {
  const pxW = Math.max(1, Math.ceil(strip.width * scaleX));
  const pxH = Math.max(1, Math.ceil(strip.height * scaleY));

  if (scratchCanvas.width !== pxW || scratchCanvas.height !== pxH) {
    scratchCanvas.width = pxW;
    scratchCanvas.height = pxH;
  } else {
    scratchCtx.clearRect(0, 0, pxW, pxH);
  }

  scratchCtx.imageSmoothingEnabled = true;
  scratchCtx.imageSmoothingQuality = "high";

  for (const item of strip.items) {
    scratchCtx.save();
    scratchCtx.globalAlpha = Math.max(0, Math.min(1, item.opacity));
    if (item.filter && item.filter !== "none") {
      scratchCtx.filter = item.filter;
    }
    scratchCtx.drawImage(
      item.image,
      item.left * scaleX,
      item.top * scaleY,
      item.width * scaleX,
      item.height * scaleY,
    );
    scratchCtx.restore();
  }

  // Replicate LogoLoop's horizontal edge fade mask via destination-in gradient
  if (strip.fadeOutWidth > 0 && strip.fadeOutWidth < 0.5) {
    const fade = strip.fadeOutWidth;
    const grad = scratchCtx.createLinearGradient(0, 0, pxW, 0);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(fade * 0.5, "rgba(0,0,0,0.5)");
    grad.addColorStop(fade, "rgba(0,0,0,1)");
    grad.addColorStop(1 - fade, "rgba(0,0,0,1)");
    grad.addColorStop(1 - fade * 0.5, "rgba(0,0,0,0.5)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    scratchCtx.save();
    scratchCtx.globalCompositeOperation = "destination-in";
    scratchCtx.fillStyle = grad;
    scratchCtx.fillRect(0, 0, pxW, pxH);
    scratchCtx.restore();
  }

  outputCtx.save();
  outputCtx.globalAlpha = Math.max(0, Math.min(1, strip.opacity));
  outputCtx.drawImage(
    scratchCanvas,
    strip.left * scaleX,
    strip.top * scaleY,
    strip.width * scaleX,
    strip.height * scaleY,
  );
  outputCtx.restore();
}

interface UseVideoExportOptions {
  totalSlides: number;
  stopWorkflow: () => void;
}

export function useVideoExport({
  totalSlides,
  stopWorkflow,
}: UseVideoExportOptions) {
  const [status, setStatus] = useState<ExportStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [totalFrames, setTotalFrames] = useState(0);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [totalSteps, setTotalSteps] = useState(0);
  const [etaSec, setEtaSec] = useState<number | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState("presentation.mp4");

  const cancelledRef = useRef(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const urlRef = useRef<string | null>(null);
  const prevTitleRef = useRef<string | null>(null);

  const restoreTitle = useCallback(() => {
    if (prevTitleRef.current !== null && typeof document !== "undefined") {
      document.title = prevTitleRef.current;
      prevTitleRef.current = null;
    }
  }, []);

  const removeExportIframe = useCallback(() => {
    if (iframeRef.current) {
      try {
        iframeRef.current.remove();
      } catch {
        /* ignore */
      }
      iframeRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      removeExportIframe();
      restoreTitle();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, [removeExportIframe, restoreTitle]);

  const cancelExport = useCallback(() => {
    cancelledRef.current = true;
    removeExportIframe();
    restoreTitle();
    setStatus("idle");
    setProgress(0);
    setCurrentFrame(0);
    setTotalFrames(0);
    setEtaSec(null);
    setPreviewUrl(null);
  }, [removeExportIframe, restoreTitle]);

  const startExport = useCallback(
    async ({ workflow, quality, ratio, fps, speedMode }: ExportOptions) => {
      const steps = flattenWorkflowSteps(workflow, totalSlides);
      if (steps.length === 0) {
        setError("Selected workflow has no slides to export.");
        setStatus("error");
        return;
      }

      if (typeof VideoEncoder === "undefined") {
        setError(
          "Offline MP4 export requires WebCodecs support (Chrome, Edge, Arc, or Safari 16.4+).",
        );
        setStatus("error");
        return;
      }

      cancelledRef.current = false;
      setError(null);
      setProgress(0);
      setCurrentFrame(0);
      setCurrentStepIndex(0);
      setTotalSteps(steps.length);
      setEtaSec(null);
      setPreviewUrl(null);

      const dims = getExportDimensions(quality, ratio, fps);
      const {
        width: encW,
        height: encH,
        baseWidth,
        baseHeight,
        scale,
        bitrate,
      } = dims;

      // In Fast mode, keep WebGL2 waves, LogoLoop & stickers at full target resolution
      // while capping CPU SVG DOM rasterization at 1.25x for 2.5x–3.5x faster 4K exports.
      const domScale = speedMode === "fast" ? Math.min(scale, 1.25) : scale;
      const staticCanvasStride = speedMode === "fast" ? 3 : 1;

      const stepFrameCounts = steps.map((s) =>
        Math.max(1, Math.round(s.durationSec * fps)),
      );
      const grandTotalFrames = stepFrameCounts.reduce((a, b) => a + b, 0);
      setTotalFrames(grandTotalFrames);

      const safeName =
        workflow.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "presentation";
      const outName = `${safeName}-${quality}-${fps}fps.mp4`;
      setFileName(outName);

      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
        setDownloadUrl(null);
      }

      setStatus("preparing");
      stopWorkflow();

      if (typeof document !== "undefined" && prevTitleRef.current === null) {
        prevTitleRef.current = document.title;
      }

      let msContext: ScreenshotContext<HTMLElement> | null = null;
      let encoder: VideoEncoder | null = null;
      const immediate = createImmediateYield();

      try {
        const wcConfig = await pickWebCodecsConfig(encW, encH, bitrate, fps);
        if (!wcConfig) {
          throw new Error(
            `No supported MP4 video encoder found for ${encW}×${encH} @ ${fps}fps in this browser.`,
          );
        }

        if (cancelledRef.current) return;

        // 1. Mount isolated hidden same-origin export iframe at exact base resolution
        removeExportIframe();
        const stageUrl = new URL(window.location.href);
        stageUrl.searchParams.set("exportStage", "1");
        stageUrl.searchParams.set("w", String(baseWidth));
        stageUrl.searchParams.set("h", String(baseHeight));
        stageUrl.searchParams.set("scale", String(scale));

        const iframe = document.createElement("iframe");
        iframe.src = stageUrl.toString();
        iframe.style.position = "fixed";
        iframe.style.left = "0";
        iframe.style.top = "0";
        iframe.style.width = `${baseWidth}px`;
        iframe.style.height = `${baseHeight}px`;
        iframe.style.border = "0";
        iframe.style.opacity = "0.001";
        iframe.style.pointerEvents = "none";
        iframe.style.zIndex = "-9999";
        iframe.setAttribute("aria-hidden", "true");
        iframe.setAttribute("tabindex", "-1");
        document.body.appendChild(iframe);
        iframeRef.current = iframe;

        // Wait for iframe bridge to initialize
        const bridgeDeadline = performance.now() + 15_000;
        let bridge: ExportStageBridge | undefined;
        while (!cancelledRef.current && performance.now() < bridgeDeadline) {
          try {
            const candidate = iframe.contentWindow?.__EXPORT_BRIDGE__;
            if (candidate?.ready) {
              bridge = candidate;
              break;
            }
          } catch {
            /* wait until same-origin load completes */
          }
          await sleep(25);
        }

        if (cancelledRef.current) return;
        if (!bridge) {
          throw new Error("Timed out initializing offline presentation stage.");
        }

        const stageEl = bridge.getStageElement();
        if (!stageEl) {
          throw new Error("Offline presentation stage element not available.");
        }

        // 2. Configure WebCodecs VideoEncoder + mp4-muxer
        let chunkCount = 0;
        let lastMuxedTimestamp = -1;
        let encodeError: Error | null = null;

        const target = new ArrayBufferTarget();
        const muxer = new Muxer({
          target,
          video: {
            codec: wcConfig.muxerCodec,
            width: encW,
            height: encH,
            frameRate: fps,
          },
          firstTimestampBehavior: "offset",
          fastStart: "in-memory",
        });

        encoder = new VideoEncoder({
          output: (chunk, meta) => {
            try {
              const cs = meta?.decoderConfig?.colorSpace;
              const safeColorSpace: VideoColorSpaceInit = {
                primaries: cs?.primaries ?? "bt709",
                transfer: cs?.transfer ?? "bt709",
                matrix: cs?.matrix ?? "bt709",
                fullRange: cs?.fullRange ?? false,
              };
              const decoderConfig: VideoDecoderConfig | undefined =
                meta?.decoderConfig
                  ? {
                      ...meta.decoderConfig,
                      colorSpace: safeColorSpace,
                    }
                  : chunkCount === 0
                    ? {
                        codec: wcConfig.encoderConfig.codec,
                        codedWidth: encW,
                        codedHeight: encH,
                        colorSpace: safeColorSpace,
                      }
                    : undefined;

              const safeTimestamp =
                lastMuxedTimestamp < 0
                  ? Math.max(0, chunk.timestamp)
                  : Math.max(lastMuxedTimestamp + 1, chunk.timestamp);
              lastMuxedTimestamp = safeTimestamp;

              muxer.addVideoChunk(
                chunk,
                {
                  ...(meta ?? {}),
                  ...(decoderConfig ? { decoderConfig } : {}),
                },
                safeTimestamp,
              );
              chunkCount += 1;
            } catch (err) {
              if (!encodeError) {
                encodeError =
                  err instanceof Error
                    ? err
                    : new Error("Failed to mux video chunk.");
              }
            }
          },
          error: (err) => {
            if (!encodeError) {
              encodeError =
                err instanceof Error && err.message
                  ? err
                  : new Error("Video encoding failed.");
            }
          },
        });
        encoder.configure(wcConfig.encoderConfig);

        // 3. Prepare compositing canvas, LogoLoop strip scratch canvas, and preview canvas
        const outputCanvas = document.createElement("canvas");
        outputCanvas.width = encW;
        outputCanvas.height = encH;
        const outputCtx = outputCanvas.getContext("2d", {
          alpha: false,
          desynchronized: true,
        });
        if (!outputCtx) {
          throw new Error("Could not create 2D compositing context.");
        }
        outputCtx.imageSmoothingEnabled = true;
        outputCtx.imageSmoothingQuality = "high";

        const stripScratchCanvas = document.createElement("canvas");
        const stripScratchCtx = stripScratchCanvas.getContext("2d");

        const previewWidth = 320;
        const previewHeight = Math.max(
          2,
          Math.round((previewWidth * encH) / encW),
        );
        const previewCanvas = document.createElement("canvas");
        previewCanvas.width = previewWidth;
        previewCanvas.height = previewHeight;
        const previewCtx = previewCanvas.getContext("2d");

        // Pre-initialize slide 0 assets before building reusable modern-screenshot context
        await bridge.setSlide(steps[0].slideIndex, 1);
        await bridge.waitForAssets();

        if (cancelledRef.current) return;

        // Reusable modern-screenshot context with scrollbar & SVG-decode overhead disabled
        // and invisible/excluded layers filtered out.
        let currentSlideHasBgCanvas = false;
        msContext = await createContext(stageEl, {
          width: baseWidth,
          height: baseHeight,
          scale: domScale,
          backgroundColor: null,
          features: {
            copyScrollbar: false,
            fixSvgXmlDecode: false,
          },
          filter: (node: Node) => {
            if (!isElementNode(node)) return true;
            if (
              node.getAttribute("data-export-bg") === "true" ||
              node.getAttribute("data-export-stickers") === "true" ||
              node.getAttribute("data-export-strip") === "true"
            ) {
              return false;
            }
            if (isHiddenInlineElement(node)) {
              return false;
            }
            return true;
          },
          onCloneNode: (cloned: Node) => {
            if (!currentSlideHasBgCanvas || !isElementNode(cloned)) return;
            const stageClone = cloned as HTMLElement;
            stageClone.style.backgroundColor = "transparent";
            const slideRoot = stageClone.firstElementChild as HTMLElement | null;
            if (slideRoot) {
              slideRoot.style.backgroundColor = "transparent";
            }
          },
        });

        setStatus("rendering");

        const frameDeltaMs = 1000 / fps;
        const frameDurationUs = Math.round(1_000_000 / fps);
        const keyframeInterval = fps * 2;
        const scaleX = encW / baseWidth;
        const scaleY = encH / baseHeight;
        const previewStride = Math.max(2, Math.round(fps / 5));

        let globalFrame = 0;
        let fontsFrozen = false;
        let lastUiUpdateMs = performance.now();
        const renderStartMs = performance.now();

        // 4. Deterministic step-by-step, frame-by-frame offline render loop
        for (let stepIdx = 0; stepIdx < steps.length; stepIdx++) {
          if (cancelledRef.current || encodeError) break;

          const step = steps[stepIdx];
          const stepFrames = stepFrameCounts[stepIdx];
          setCurrentStepIndex(stepIdx);

          if (stepIdx > 0) {
            await bridge.setSlide(step.slideIndex, stepIdx + 1);
            await bridge.waitForAssets();
          }

          // Warm up initial WebGL shaders & layout effects for Frame 0 of this slide
          bridge.step(1);
          await immediate.yieldTick();
          bridge.step(1);
          await immediate.yieldTick();

          // Reset Layer 2A static-DOM cache for each new slide step
          let lastDomSigKey = "";
          let cachedDomCanvas: HTMLCanvasElement | null = null;
          let staticCanvasStreak = 0;

          for (let f = 0; f < stepFrames; f++) {
            if (cancelledRef.current || encodeError) break;

            if (f > 0) {
              bridge.step(frameDeltaMs);
              await immediate.yieldTick();
            }

            // Layer 1: Slide background color + GPU WebGL2 GradientWaves canvas
            const bgColor = bridge.getBackgroundColor();
            outputCtx.fillStyle = bgColor;
            outputCtx.fillRect(0, 0, encW, encH);

            const bgCanvases = bridge.getBackgroundCanvases();
            currentSlideHasBgCanvas = bgCanvases.length > 0;
            for (const bg of bgCanvases) {
              if (bg.canvas.width > 0 && bg.canvas.height > 0) {
                outputCtx.drawImage(
                  bg.canvas,
                  bg.left * scaleX,
                  bg.top * scaleY,
                  bg.width * scaleX,
                  bg.height * scaleY,
                );
              }
            }

            // Layer 2A: Main foreground DOM with static-frame caching
            const domSig = bridge.getDomVisualSignature();
            const sigUnchanged =
              cachedDomCanvas !== null && domSig.key === lastDomSigKey;

            let canReuseDomCache = false;
            if (sigUnchanged) {
              if (!domSig.hasVisibleCanvas) {
                // Pure static DOM frame (e.g. Slide 2 agenda hold, Slide 4 CardSwap hold)
                canReuseDomCache = true;
              } else {
                // Static DOM with background Grainient shader inside cards (Slide 3 hold)
                staticCanvasStreak += 1;
                if (staticCanvasStreak % staticCanvasStride !== 0) {
                  canReuseDomCache = true;
                }
              }
            } else {
              staticCanvasStreak = 0;
            }

            if (!canReuseDomCache) {
              const domCanvas = await domToCanvas(msContext);
              if (cancelledRef.current || encodeError) break;
              cachedDomCanvas = domCanvas;
              lastDomSigKey = domSig.key;

              // Freeze embedded @font-face CSS once after first capture so modern-screenshot
              // skips scanning all document stylesheets on every subsequent frame.
              if (!fontsFrozen && msContext.fontCssTexts.size > 0) {
                const combinedFontCss = Array.from(
                  msContext.fontCssTexts.values(),
                ).join("\n");
                if (combinedFontCss.trim().length > 0) {
                  msContext.font = { cssText: combinedFontCss };
                  fontsFrozen = true;
                }
              }
            }

            if (cachedDomCanvas) {
              outputCtx.drawImage(cachedDomCanvas, 0, 0, encW, encH);
            }

            // Layer 2B: Native GPU 2D LogoLoop strip compositor (~0.3ms/frame)
            if (stripScratchCtx) {
              const strips = bridge.getLogoStrips();
              for (const strip of strips) {
                drawLogoStripLayer(
                  outputCtx,
                  strip,
                  scaleX,
                  scaleY,
                  stripScratchCanvas,
                  stripScratchCtx,
                );
              }
            }

            // Layer 3: Foreground WebGL2 StickerPeel canvases composited directly with scale & opacity
            const stickerLayers = bridge.getStickerLayers();
            for (const sticker of stickerLayers) {
              outputCtx.save();
              outputCtx.globalAlpha = Math.max(0, Math.min(1, sticker.opacity));
              outputCtx.drawImage(
                sticker.canvas,
                sticker.left * scaleX,
                sticker.top * scaleY,
                sticker.width * scaleX,
                sticker.height * scaleY,
              );
              outputCtx.restore();
            }

            // Backpressure guard so hardware/software encoder never overflows memory
            while (
              encoder.state === "configured" &&
              encoder.encodeQueueSize >= 4
            ) {
              await sleep(6);
              if (cancelledRef.current || encodeError) break;
            }
            if (cancelledRef.current || encodeError) break;

            const timestampUs = Math.round((globalFrame * 1_000_000) / fps);
            const keyFrame = globalFrame % keyframeInterval === 0;
            const vf = new VideoFrame(outputCanvas, {
              timestamp: timestampUs,
              duration: frameDurationUs,
            });
            encoder.encode(vf, { keyFrame });
            vf.close();

            globalFrame += 1;

            const nowMs = performance.now();
            const shouldUpdateUi =
              f === 0 ||
              globalFrame === grandTotalFrames ||
              nowMs - lastUiUpdateMs >= 80;

            if (shouldUpdateUi) {
              lastUiUpdateMs = nowMs;
              const pct = Math.min(
                99,
                Math.round((globalFrame / grandTotalFrames) * 100),
              );
              const elapsedWallSec = (nowMs - renderStartMs) / 1000;
              const avgSecPerFrame = elapsedWallSec / Math.max(1, globalFrame);
              const remainingSec = Math.max(
                0,
                Math.round(avgSecPerFrame * (grandTotalFrames - globalFrame)),
              );

              setCurrentFrame(globalFrame);
              setProgress(pct);
              setEtaSec(remainingSec);

              if (
                previewCtx &&
                (f === 0 ||
                  globalFrame === 1 ||
                  globalFrame % previewStride === 0)
              ) {
                previewCtx.drawImage(
                  outputCanvas,
                  0,
                  0,
                  previewWidth,
                  previewHeight,
                );
                setPreviewUrl(previewCanvas.toDataURL("image/jpeg", 0.72));
              }

              if (typeof document !== "undefined") {
                const filled = Math.round((pct / 100) * 8);
                const bar = "▰".repeat(filled) + "▱".repeat(8 - filled);
                document.title = `${bar} ${pct}% · Rendering MP4`;
              }

              // Yield to browser paint & Cancel button events without 4ms per-frame penalty
              await sleep(0);
            }
          }
        }

        if (cancelledRef.current) return;
        if (encodeError) throw encodeError;

        // 5. Flush encoder & finalize MP4
        setStatus("processing");
        if (encoder.state === "configured") {
          await encoder.flush();
          encoder.close();
          encoder = null;
        }

        if (encodeError) throw encodeError;
        if (chunkCount === 0) {
          throw new Error("No video frames were encoded.");
        }

        muxer.finalize();
        const blob = new Blob([target.buffer], { type: "video/mp4" });
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        setDownloadUrl(url);
        setCurrentFrame(grandTotalFrames);
        setProgress(100);
        setEtaSec(0);
        setStatus("done");
        triggerFileDownload(url, outName);
      } catch (err) {
        if (!cancelledRef.current) {
          const msg =
            err instanceof Error && err.message
              ? err.message
              : "Failed to render MP4 video.";
          setError(msg);
          setStatus("error");
        }
      } finally {
        immediate.dispose();
        if (msContext) {
          try {
            destroyContext(msContext);
          } catch {
            /* ignore */
          }
        }
        if (encoder && encoder.state !== "closed") {
          try {
            encoder.close();
          } catch {
            /* ignore */
          }
        }
        removeExportIframe();
        restoreTitle();
      }
    },
    [totalSlides, stopWorkflow, removeExportIframe, restoreTitle],
  );

  const triggerDownload = useCallback(() => {
    if (downloadUrl) {
      triggerFileDownload(downloadUrl, fileName);
    }
  }, [downloadUrl, fileName]);

  const resetExport = useCallback(() => {
    setStatus("idle");
    setProgress(0);
    setCurrentFrame(0);
    setTotalFrames(0);
    setEtaSec(null);
    setPreviewUrl(null);
    setError(null);
  }, []);

  return {
    status,
    progress,
    currentFrame,
    totalFrames,
    currentStepIndex,
    totalSteps,
    etaSec,
    previewUrl,
    error,
    downloadUrl,
    fileName,
    startExport,
    cancelExport,
    triggerDownload,
    resetExport,
  };
}
