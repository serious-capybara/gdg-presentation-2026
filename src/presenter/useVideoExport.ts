import { useCallback, useEffect, useRef, useState } from "react";
import type { Context as ScreenshotContext } from "modern-screenshot";
import type {
  ExportStageBridge,
  LogoStripSnapshot,
} from "./exportVirtualClock";
import type {
  AspectRatioMode,
  DisplayTarget,
  WorkflowPreset,
} from "./types";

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
  const shortSide = spec.height & ~1;
  const scale = shortSide / BASE_STAGE_HEIGHT;
  const bitrate =
    fps === 60
      ? spec.bitrate60
      : fps === 24
        ? spec.bitrate24
        : spec.bitrate30;

  if (ratio === "9:16" || ratio === "3:4") {
    const portraitRatio = ratio === "9:16" ? 16 / 9 : 4 / 3;
    const baseWidth = BASE_STAGE_HEIGHT;
    const baseHeight = Math.round(BASE_STAGE_HEIGHT * portraitRatio) & ~1;
    const width = shortSide;
    const height = Math.round(shortSide * portraitRatio) & ~1;
    return { width, height, baseWidth, baseHeight, scale, bitrate, fps };
  }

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
  const height = shortSide;
  const width = Math.max(2, Math.round(height * aspect) & ~1);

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

const MP4_SUPPORTED_PRIMARIES = new Set<VideoColorPrimaries>([
  "bt709",
  "bt470bg",
  "smpte170m",
]);
const MP4_SUPPORTED_TRANSFERS = new Set<VideoTransferCharacteristics>([
  "bt709",
  "smpte170m",
  "iec61966-2-1",
]);
const MP4_SUPPORTED_MATRICES = new Set<VideoMatrixCoefficients>([
  "bt709",
  "bt470bg",
  "smpte170m",
]);

function sanitizeMp4ColorSpace(
  cs?: VideoColorSpaceInit | null,
): VideoColorSpaceInit {
  const primaries =
    cs?.primaries && MP4_SUPPORTED_PRIMARIES.has(cs.primaries)
      ? cs.primaries
      : "bt709";
  const transfer =
    cs?.transfer && MP4_SUPPORTED_TRANSFERS.has(cs.transfer)
      ? cs.transfer
      : "bt709";
  const matrix =
    cs?.matrix && MP4_SUPPORTED_MATRICES.has(cs.matrix) ? cs.matrix : "bt709";
  return {
    primaries,
    transfer,
    matrix,
    fullRange: false,
  };
}

function toUint8Array(data: AllowSharedBufferSource): Uint8Array {
  if (data instanceof Uint8Array) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  if (ArrayBuffer.isView(data)) {
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  }
  return new Uint8Array(data);
}

/**
 * Selects the minimum compliant H.264 levels (ITU-T H.264 Table A-1) for the
 * target dimensions & frame rate. Avoids oversized levels (like 6.2 / 0x3e)
 * that Windows Media Player / Movies & TV and macOS QuickTime reject.
 */
function getCompliantAvcLevels(
  width: number,
  height: number,
  fps: ExportFps,
): string[] {
  const macroblocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const mbPerSec = macroblocks * fps;

  // Ordered from lowest valid level up so every OS hardware & software decoder accepts it
  const table: { hex: string; maxFs: number; maxMbps: number }[] = [
    { hex: "28", maxFs: 8_192, maxMbps: 245_760 }, // Level 4.0 (1080p @ 24/30fps)
    { hex: "29", maxFs: 8_192, maxMbps: 245_760 }, // Level 4.1 (1080p @ 24/30fps, 50 Mbps)
    { hex: "2a", maxFs: 8_704, maxMbps: 522_240 }, // Level 4.2 (1080p @ 60fps)
    { hex: "32", maxFs: 22_080, maxMbps: 589_824 }, // Level 5.0 (2K @ 24/30fps)
    { hex: "33", maxFs: 36_864, maxMbps: 983_040 }, // Level 5.1 (2K @ 60fps, 4K @ 24/30fps)
    { hex: "34", maxFs: 36_864, maxMbps: 2_073_600 }, // Level 5.2 (4K @ 60fps)
    { hex: "3c", maxFs: 139_264, maxMbps: 4_177_920 }, // Level 6.0 (above 4K)
  ];

  const matching = table
    .filter((entry) => macroblocks <= entry.maxFs && mbPerSec <= entry.maxMbps)
    .map((entry) => entry.hex);

  return matching.length > 0 ? matching.slice(0, 3) : ["34", "3c"];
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

  const levels = getCompliantAvcLevels(width, height, fps);

  // Constrained Baseline (42e0) & Baseline (4200) guarantee 8-bit 4:2:0 with
  // zero B-frames (strictly monotonic DTS) and universal native playback on
  // Windows (Media Player / Movies & TV), macOS (QuickTime), and Linux (VLC/mpv).
  const avcAttempts: VideoEncoderConfig[] = [];

  for (const level of levels) {
    for (const profile of ["42e0", "4200"]) {
      for (const latencyMode of ["quality", "realtime"] as const) {
        for (const hardwareAcceleration of [
          "no-preference",
          "prefer-software",
        ] as const) {
          avcAttempts.push({
            codec: `avc1.${profile}${level}`,
            width,
            height,
            bitrate,
            bitrateMode: "variable",
            framerate: fps,
            latencyMode,
            hardwareAcceleration,
            avc: { format: "avc" },
          });
        }
      }
    }
  }

  // Fallback to Main (4d40) / High (6400) with realtime latencyMode so B-frame
  // reordering is suppressed while keeping universal Windows/macOS/Linux decode.
  for (const level of levels) {
    for (const profile of ["4d40", "6400"]) {
      for (const hardwareAcceleration of [
        "no-preference",
        "prefer-software",
      ] as const) {
        avcAttempts.push({
          codec: `avc1.${profile}${level}`,
          width,
          height,
          bitrate,
          bitrateMode: "variable",
          framerate: fps,
          latencyMode: "realtime",
          hardwareAcceleration,
          avc: { format: "avc" },
        });
      }
    }
  }

  for (const config of avcAttempts) {
    try {
      const res = await VideoEncoder.isConfigSupported(config);
      if (res.supported) {
        return {
          muxerCodec: "avc",
          encoderConfig: res.config ?? config,
        };
      }
    } catch {
      /* try next H.264 profile/level */
    }
  }

  // Last-resort fallback only if browser has zero H.264 encoder support
  const vp9Candidates = ["vp09.00.41.08", "vp09.00.51.08", "vp09.00.60.08"];
  for (const codec of vp9Candidates) {
    const config: VideoEncoderConfig = {
      codec,
      width,
      height,
      bitrate,
      framerate: fps,
      latencyMode: "realtime",
    };
    try {
      const res = await VideoEncoder.isConfigSupported(config);
      if (res.supported) {
        return { muxerCodec: "vp9", encoderConfig: res.config ?? config };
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

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timerId = window.setTimeout(() => {
      reject(new Error(`Timed out waiting for ${label}.`));
    }, timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(timerId);
        resolve(value);
      },
      (err) => {
        window.clearTimeout(timerId);
        reject(err);
      },
    );
  });
}

function releaseCanvasMemory(canvas: HTMLCanvasElement | null) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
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
  displayTarget?: DisplayTarget;
  stopWorkflow: () => void;
}

export function useVideoExport({
  totalSlides,
  displayTarget = "landscape",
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
      let destroyMsContext:
        | ((ctx: ScreenshotContext<HTMLElement>) => void)
        | null = null;
      let encoder: VideoEncoder | null = null;
      const immediate = createImmediateYield();

      try {
        const [
          wcConfig,
          { createContext, destroyContext, domToCanvas },
          { ArrayBufferTarget, Muxer },
        ] = await Promise.all([
          pickWebCodecsConfig(encW, encH, bitrate, fps),
          import("modern-screenshot"),
          import("mp4-muxer"),
        ]);
        destroyMsContext = destroyContext;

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
        stageUrl.searchParams.set("display", displayTarget);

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
        const frameDurationUs = Math.round(1_000_000 / fps);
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
              if (chunk.byteLength === 0) return;

              const rawData = new Uint8Array(chunk.byteLength);
              chunk.copyTo(rawData);

              const safeColorSpace = sanitizeMp4ColorSpace(
                meta?.decoderConfig?.colorSpace,
              );

              let decoderConfig: VideoDecoderConfig | undefined;
              if (meta?.decoderConfig) {
                decoderConfig = {
                  ...meta.decoderConfig,
                  colorSpace: safeColorSpace,
                  ...(meta.decoderConfig.description
                    ? {
                        description: toUint8Array(
                          meta.decoderConfig.description,
                        ),
                      }
                    : {}),
                };
              } else if (chunkCount === 0) {
                decoderConfig = {
                  codec: wcConfig.encoderConfig.codec,
                  codedWidth: encW,
                  codedHeight: encH,
                  colorSpace: safeColorSpace,
                };
              }

              const chunkTs = Math.max(0, Math.round(chunk.timestamp));
              const safeTimestamp =
                lastMuxedTimestamp < 0
                  ? chunkTs
                  : Math.max(lastMuxedTimestamp + 1, chunkTs);
              lastMuxedTimestamp = safeTimestamp;

              const safeDuration =
                typeof chunk.duration === "number" &&
                Number.isFinite(chunk.duration) &&
                chunk.duration > 0
                  ? Math.round(chunk.duration)
                  : frameDurationUs;

              const cleanMeta: EncodedVideoChunkMetadata | undefined =
                decoderConfig
                  ? { ...(meta ?? {}), decoderConfig }
                  : meta;

              muxer.addVideoChunkRaw(
                rawData,
                chunk.type,
                safeTimestamp,
                safeDuration,
                cleanMeta,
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

        let currentSlideHasBgCanvas = false;
        let frozenFontCss: string | null = null;

        const buildScreenshotContext = async (): Promise<
          ScreenshotContext<HTMLElement>
        > => {
          if (msContext) {
            try {
              destroyContext(msContext);
            } catch {
              /* ignore */
            }
            msContext = null;
          }
          const created = await createContext(stageEl, {
            width: baseWidth,
            height: baseHeight,
            scale: domScale,
            backgroundColor: null,
            timeout: 5000,
            ...(frozenFontCss ? { font: { cssText: frozenFontCss } } : {}),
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
              const slideRoot =
                stageClone.firstElementChild as HTMLElement | null;
              if (slideRoot) {
                slideRoot.style.backgroundColor = "transparent";
              }
            },
          });
          msContext = created;
          return created;
        };

        setStatus("rendering");

        const frameDeltaMs = 1000 / fps;
        const keyframeInterval = fps * 2;
        const scaleX = encW / baseWidth;
        const scaleY = encH / baseHeight;
        const previewStride = Math.max(2, Math.round(fps / 5));

        let globalFrame = 0;
        let lastUiUpdateMs = performance.now();
        const renderStartMs = performance.now();

        // 4. Deterministic step-by-step, frame-by-frame offline render loop
        for (let stepIdx = 0; stepIdx < steps.length; stepIdx++) {
          if (cancelledRef.current || encodeError) break;

          const step = steps[stepIdx];
          const stepFrames = stepFrameCounts[stepIdx];
          setCurrentStepIndex(stepIdx);

          // Flush pending encoded frames before tearing down/mounting slides
          // so GPU/encoder queues never back up across multi-slide workflows.
          if (
            stepIdx > 0 &&
            encoder.state === "configured" &&
            encoder.encodeQueueSize > 0
          ) {
            await withTimeout(encoder.flush(), 10_000, "video encoder flush");
            if (cancelledRef.current || encodeError) break;
          }

          await withTimeout(
            bridge.setSlide(step.slideIndex, stepIdx + 1),
            8_000,
            `slide ${step.slideIndex + 1} mount`,
          );
          if (cancelledRef.current || encodeError) break;

          await withTimeout(
            bridge.waitForAssets(),
            10_000,
            `slide ${step.slideIndex + 1} assets`,
          );
          if (cancelledRef.current || encodeError) break;

          // Fresh modern-screenshot context per slide prevents stale image/DOM
          // cache leaks across slide transitions while reusing frozen font CSS.
          let activeMsContext = await buildScreenshotContext();
          if (cancelledRef.current || encodeError) break;

          // Warm up initial WebGL shaders & layout effects for Frame 0 of this slide
          bridge.step(1);
          await immediate.yieldTick();
          bridge.step(1);
          await immediate.yieldTick();

          // Reset Layer 2A static-DOM cache for each new slide step
          let lastDomSigKey = "";
          let cachedDomCanvas: HTMLCanvasElement | null = null;
          let staticCanvasStreak = 0;

          try {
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
                try {
                  const domCanvas = await withTimeout(
                    domToCanvas(activeMsContext),
                    8_000,
                    `slide ${step.slideIndex + 1} frame ${f + 1} capture`,
                  );
                  if (cancelledRef.current || encodeError) {
                    releaseCanvasMemory(domCanvas);
                    break;
                  }
                  releaseCanvasMemory(cachedDomCanvas);
                  cachedDomCanvas = domCanvas;
                  lastDomSigKey = domSig.key;

                  // Freeze embedded @font-face CSS once after first capture so
                  // modern-screenshot skips scanning document stylesheets on all future frames.
                  if (!frozenFontCss && activeMsContext.fontCssTexts.size > 0) {
                    const combinedFontCss = Array.from(
                      activeMsContext.fontCssTexts.values(),
                    ).join("\n");
                    if (combinedFontCss.trim().length > 0) {
                      frozenFontCss = combinedFontCss;
                      activeMsContext.font = { cssText: combinedFontCss };
                    }
                  }
                } catch {
                  // If a single frame capture ever times out, reuse the last valid
                  // DOM frame instead of stalling the entire export.
                  if (!cachedDomCanvas) {
                    activeMsContext = await buildScreenshotContext();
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
                outputCtx.globalAlpha = Math.max(
                  0,
                  Math.min(1, sticker.opacity),
                );
                outputCtx.drawImage(
                  sticker.canvas,
                  sticker.left * scaleX,
                  sticker.top * scaleY,
                  sticker.width * scaleX,
                  sticker.height * scaleY,
                );
                outputCtx.restore();
              }

              // Backpressure guard with stall detection so encoder never deadlocks
              let queueWaitStartMs = 0;
              while (
                encoder.state === "configured" &&
                encoder.encodeQueueSize >= 4
              ) {
                if (queueWaitStartMs === 0) {
                  queueWaitStartMs = performance.now();
                } else if (performance.now() - queueWaitStartMs > 4_000) {
                  await withTimeout(
                    encoder.flush(),
                    10_000,
                    "stalled encoder drain",
                  );
                  queueWaitStartMs = 0;
                  break;
                }
                await sleep(6);
                if (cancelledRef.current || encodeError) break;
              }
              if (cancelledRef.current || encodeError) break;

              if (encoder.state !== "configured") {
                throw new Error(
                  "Video encoder stopped unexpectedly while rendering.",
                );
              }

              const timestampUs = Math.round((globalFrame * 1_000_000) / fps);
              // Force a clean keyframe on frame 0 of every slide and every 2 seconds
              const keyFrame =
                f === 0 || globalFrame % keyframeInterval === 0;
              const vf = new VideoFrame(outputCanvas, {
                timestamp: timestampUs,
                duration: frameDurationUs,
              });
              try {
                encoder.encode(vf, { keyFrame });
              } finally {
                vf.close();
              }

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
                const avgSecPerFrame =
                  elapsedWallSec / Math.max(1, globalFrame);
                const remainingSec = Math.max(
                  0,
                  Math.round(
                    avgSecPerFrame * (grandTotalFrames - globalFrame),
                  ),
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
          } finally {
            releaseCanvasMemory(cachedDomCanvas);
            cachedDomCanvas = null;
          }
        }

        if (cancelledRef.current) return;
        if (encodeError) throw encodeError;

        // 5. Flush encoder & finalize MP4
        setStatus("processing");
        if (encoder.state === "configured") {
          await withTimeout(encoder.flush(), 15_000, "final MP4 flush");
          encoder.close();
          encoder = null;
        }

        if (encodeError) throw encodeError;
        if (chunkCount === 0) {
          throw new Error("No video frames were encoded.");
        }

        muxer.finalize();
        releaseCanvasMemory(outputCanvas);
        releaseCanvasMemory(stripScratchCanvas);
        releaseCanvasMemory(previewCanvas);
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
        if (msContext && destroyMsContext) {
          try {
            destroyMsContext(msContext);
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
    [totalSlides, displayTarget, stopWorkflow, removeExportIframe, restoreTitle],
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
