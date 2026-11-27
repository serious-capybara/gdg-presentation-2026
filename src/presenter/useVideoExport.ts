import { useCallback, useEffect, useRef, useState } from "react";
import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import type { AspectRatioMode, WorkflowPreset } from "./types";

export type ExportStatus =
  | "idle"
  | "preparing"
  | "recording"
  | "processing"
  | "done"
  | "error";

export type ExportQuality = "1080p" | "2k" | "3k" | "4k" | "8k";

export interface ExportOptions {
  workflow: WorkflowPreset;
  quality: ExportQuality;
  ratio: AspectRatioMode;
}

interface ExportStep {
  slideIndex: number;
  durationSec: number;
}

const QUALITY_SPEC: Record<
  ExportQuality,
  { height: number; bitrate: number; label: string }
> = {
  "1080p": { height: 1080, bitrate: 12_000_000, label: "1080p Full HD" },
  "2k": { height: 1440, bitrate: 22_000_000, label: "2K QHD (1440p)" },
  "3k": { height: 1728, bitrate: 35_000_000, label: "3K Ultra HD" },
  "4k": { height: 2160, bitrate: 55_000_000, label: "4K UHD (2160p)" },
  "8k": { height: 4320, bitrate: 100_000_000, label: "8K UHD (4320p)" },
};

export function getExportDimensions(
  quality: ExportQuality,
  ratio: AspectRatioMode,
): { width: number; height: number; bitrate: number } {
  const spec = QUALITY_SPEC[quality];
  const h = spec.height;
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
  const width = Math.max(2, Math.round(h * aspect) & ~1);
  const height = Math.max(2, h & ~1);
  return { width, height, bitrate: spec.bitrate };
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

function pickNativeMp4MimeType(): string | null {
  if (typeof MediaRecorder === "undefined") return null;
  const candidates = [
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4;codecs=avc1",
    "video/mp4;codecs=h264",
    "video/mp4",
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return null;
}

async function pickWebCodecsConfig(
  width: number,
  height: number,
  bitrate: number,
): Promise<{
  muxerCodec: "avc" | "vp9";
  encoderConfig: VideoEncoderConfig;
} | null> {
  if (typeof VideoEncoder === "undefined") return null;

  const candidates: {
    muxerCodec: "avc" | "vp9";
    codec: string;
  }[] = [
    // Constrained Baseline / Baseline profiles never emit B-frames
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
      framerate: 60,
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

interface UseVideoExportOptions {
  totalSlides: number;
  goTo: (index: number, forceRefresh?: boolean) => void;
  stopWorkflow: () => void;
  aspectRatio: AspectRatioMode;
  setAspectRatio: (ratio: AspectRatioMode) => void;
}

export function useVideoExport({
  totalSlides,
  goTo,
  stopWorkflow,
  aspectRatio,
  setAspectRatio,
}: UseVideoExportOptions) {
  const [status, setStatus] = useState<ExportStatus>("idle");
  const [progress, setProgress] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [totalSec, setTotalSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState("presentation.mp4");

  const streamRef = useRef<MediaStream | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const stopCaptureRef = useRef<(() => void) | null>(null);
  const timersRef = useRef<number[]>([]);
  const intervalRef = useRef<number | null>(null);
  const frameTimerRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const urlRef = useRef<string | null>(null);
  const prevRatioRef = useRef<AspectRatioMode | null>(null);
  const prevTitleRef = useRef<string | null>(null);

  const restoreTitle = useCallback(() => {
    if (prevTitleRef.current !== null && typeof document !== "undefined") {
      document.title = prevTitleRef.current;
      prevTitleRef.current = null;
    }
  }, []);

  const restoreRatio = useCallback(() => {
    if (prevRatioRef.current !== null) {
      setAspectRatio(prevRatioRef.current);
      prevRatioRef.current = null;
    }
  }, [setAspectRatio]);

  const cleanupTimersAndMedia = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    if (frameTimerRef.current !== null) {
      window.clearInterval(frameTimerRef.current);
      frameTimerRef.current = null;
    }
    if (videoElRef.current) {
      videoElRef.current.pause();
      videoElRef.current.srcObject = null;
      videoElRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
    stopCaptureRef.current = null;
    restoreRatio();
    restoreTitle();
  }, [restoreRatio, restoreTitle]);

  useEffect(() => {
    return () => {
      cleanupTimersAndMedia();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, [cleanupTimersAndMedia]);

  const cancelExport = useCallback(() => {
    cancelledRef.current = true;
    stopCaptureRef.current?.();
    cleanupTimersAndMedia();
    setStatus("idle");
    setProgress(0);
    setElapsedSec(0);
  }, [cleanupTimersAndMedia]);

  const startExport = useCallback(
    async ({ workflow, quality, ratio }: ExportOptions) => {
      const steps = flattenWorkflowSteps(workflow, totalSlides);
      if (steps.length === 0) {
        setError("Selected workflow has no slides to export.");
        setStatus("error");
        return;
      }

      if (!navigator.mediaDevices?.getDisplayMedia) {
        setError("Screen/tab recording is not supported in this browser.");
        setStatus("error");
        return;
      }

      const hasVideoEncoder = typeof VideoEncoder !== "undefined";
      const nativeMp4Mime = pickNativeMp4MimeType();

      if (!hasVideoEncoder && !nativeMp4Mime) {
        setError("MP4 export is not supported in this browser.");
        setStatus("error");
        return;
      }

      cancelledRef.current = false;
      setError(null);
      setProgress(0);
      setElapsedSec(0);

      const durationTotal = steps.reduce((acc, s) => acc + s.durationSec, 0);
      setTotalSec(durationTotal);

      const { width: encW, height: encH, bitrate } = getExportDimensions(
        quality,
        ratio,
      );

      const safeName =
        workflow.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "presentation";
      const outName = `${safeName}-${quality}.mp4`;
      setFileName(outName);

      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
        setDownloadUrl(null);
      }

      setStatus("preparing");
      stopWorkflow();

      // Switch stage to the requested export aspect ratio during recording
      prevRatioRef.current = aspectRatio;
      setAspectRatio(ratio);

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getDisplayMedia({
          video: {
            width: { ideal: encW },
            height: { ideal: encH },
            frameRate: { ideal: 60 },
          },
          audio: false,
          preferCurrentTab: true,
        } as MediaStreamConstraints);
      } catch {
        restoreRatio();
        setStatus("idle");
        return;
      }

      if (cancelledRef.current) {
        for (const track of stream.getTracks()) track.stop();
        restoreRatio();
        return;
      }

      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];

      const finishWithBlob = (blob: Blob) => {
        if (cancelledRef.current) return;
        const url = URL.createObjectURL(blob);
        urlRef.current = url;
        setDownloadUrl(url);
        setProgress(100);
        setElapsedSec(durationTotal);
        setStatus("done");
        triggerFileDownload(url, outName);
        cleanupTimersAndMedia();
      };

      const startTimerSchedule = (onDone: () => void) => {
        setStatus("recording");
        if (typeof document !== "undefined" && prevTitleRef.current === null) {
          prevTitleRef.current = document.title;
        }
        const startedAt = performance.now();
        intervalRef.current = window.setInterval(() => {
          const elapsed = (performance.now() - startedAt) / 1000;
          const clamped = Math.min(durationTotal, elapsed);
          const pct = Math.min(99, Math.round((clamped / durationTotal) * 100));
          setElapsedSec(clamped);
          setProgress(pct);
          if (typeof document !== "undefined") {
            const filled = Math.round((pct / 100) * 8);
            const bar = "▰".repeat(filled) + "▱".repeat(8 - filled);
            document.title = `${bar} ${pct}% · Exporting MP4`;
          }
        }, 100);

        let offsetMs = 0;
        for (const step of steps) {
          const tId = window.setTimeout(() => {
            if (!cancelledRef.current) {
              goTo(step.slideIndex, true);
            }
          }, offsetMs);
          timersRef.current.push(tId);
          offsetMs += step.durationSec * 1000;
        }

        const endTimer = window.setTimeout(() => {
          if (!cancelledRef.current) {
            onDone();
          }
        }, offsetMs + 200);
        timersRef.current.push(endTimer);
      };

      if (videoTrack) {
        videoTrack.onended = () => {
          if (!cancelledRef.current) {
            cancelledRef.current = true;
            stopCaptureRef.current?.();
            cleanupTimersAndMedia();
            setStatus("idle");
            setProgress(0);
          }
        };
      }

      // Prefer WebCodecs + mp4-muxer via a live <video> element so exact resolution, ratio crop, and high bitrate work reliably
      if (hasVideoEncoder && videoTrack) {
        const wcConfig = await pickWebCodecsConfig(encW, encH, bitrate);
        if (wcConfig) {
          const videoEl = document.createElement("video");
          videoEl.muted = true;
          videoEl.playsInline = true;
          videoEl.srcObject = stream;
          videoElRef.current = videoEl;

          try {
            await videoEl.play();
          } catch {
            /* continue; readyState check handles availability */
          }

          let chunkCount = 0;
          let lastMuxedTimestamp = -1;
          let muxError: Error | null = null;
          const target = new ArrayBufferTarget();
          const muxer = new Muxer({
            target,
            video: {
              codec: wcConfig.muxerCodec,
              width: encW,
              height: encH,
              frameRate: 60,
            },
            firstTimestampBehavior: "offset",
            fastStart: "in-memory",
          });

          const encoder = new VideoEncoder({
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
                if (!muxError) {
                  muxError =
                    err instanceof Error
                      ? err
                      : new Error("Failed to mux video chunk.");
                }
              }
            },
            error: (err) => {
              if (!cancelledRef.current) {
                cancelledRef.current = true;
                cleanupTimersAndMedia();
                setError(
                  err instanceof Error && err.message
                    ? err.message
                    : "Video encoding failed.",
                );
                setStatus("error");
              }
            },
          });
          encoder.configure(wcConfig.encoderConfig);

          const canvas = new OffscreenCanvas(encW, encH);
          const ctx = canvas.getContext("2d");
          if (ctx) {
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = "high";
          }

          let capturing = true;
          let frameIndex = 0;
          let lastTimestampUs = -1;
          const captureStartMs = performance.now();
          const targetAspect = encW / encH;

          stopCaptureRef.current = () => {
            capturing = false;
            if (frameTimerRef.current !== null) {
              window.clearInterval(frameTimerRef.current);
              frameTimerRef.current = null;
            }
          };

          const captureFrame = () => {
            if (!capturing || cancelledRef.current || !ctx) return;
            if (
              videoEl.readyState < 2 ||
              videoEl.videoWidth === 0 ||
              videoEl.videoHeight === 0
            ) {
              return;
            }
            if (
              encoder.state !== "configured" ||
              encoder.encodeQueueSize > 4
            ) {
              return;
            }

            const vw = videoEl.videoWidth;
            const vh = videoEl.videoHeight;
            const frameAspect = vw / Math.max(1, vh);
            let sx = 0;
            let sy = 0;
            let sw = vw;
            let sh = vh;

            if (ratio !== "auto") {
              if (frameAspect > targetAspect) {
                sw = vh * targetAspect;
                sx = (vw - sw) / 2;
              } else if (frameAspect < targetAspect) {
                sh = vw / targetAspect;
                sy = (vh - sh) / 2;
              }
            }

            ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, encW, encH);

            const elapsedUs =
              frameIndex === 0
                ? 0
                : Math.round((performance.now() - captureStartMs) * 1000);
            const timestamp =
              frameIndex === 0 ? 0 : Math.max(lastTimestampUs + 1, elapsedUs);
            lastTimestampUs = timestamp;

            const keyFrame = frameIndex % 120 === 0;
            frameIndex += 1;

            const vf = new VideoFrame(canvas, {
              timestamp,
              duration: Math.round(1_000_000 / 60),
            });
            encoder.encode(vf, { keyFrame });
            vf.close();
          };

          frameTimerRef.current = window.setInterval(
            captureFrame,
            Math.round(1000 / 60),
          );

          startTimerSchedule(async () => {
            capturing = false;
            if (frameTimerRef.current !== null) {
              window.clearInterval(frameTimerRef.current);
              frameTimerRef.current = null;
            }
            setStatus("processing");
            try {
              if (encoder.state === "configured") {
                await encoder.flush();
                encoder.close();
              }
              if (muxError) {
                throw muxError;
              }
              if (chunkCount === 0) {
                throw new Error(
                  "No video frames were captured. Please ensure the tab is visible while exporting.",
                );
              }
              muxer.finalize();
              finishWithBlob(
                new Blob([target.buffer], { type: "video/mp4" }),
              );
            } catch (err) {
              if (!cancelledRef.current) {
                cleanupTimersAndMedia();
                const msg =
                  err instanceof Error && err.message
                    ? err.message
                    : "Failed to finalize MP4 file.";
                setError(msg);
                setStatus("error");
              }
            }
          });
          return;
        }
      }

      // Fallback: Native MediaRecorder MP4 with high bitrate
      if (!nativeMp4Mime) {
        cleanupTimersAndMedia();
        setError("No supported MP4 video encoder found in this browser.");
        setStatus("error");
        return;
      }

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream, {
        mimeType: nativeMp4Mime,
        videoBitsPerSecond: bitrate,
      });

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunks.push(e.data);
      };

      recorder.onstop = () => {
        if (cancelledRef.current) return;
        setStatus("processing");
        finishWithBlob(new Blob(chunks, { type: "video/mp4" }));
      };

      stopCaptureRef.current = () => {
        if (recorder.state !== "inactive") {
          try {
            recorder.stop();
          } catch {
            /* noop */
          }
        }
      };

      recorder.start(250);
      startTimerSchedule(() => {
        if (recorder.state !== "inactive") recorder.stop();
      });
    },
    [
      totalSlides,
      stopWorkflow,
      goTo,
      aspectRatio,
      setAspectRatio,
      restoreRatio,
      cleanupTimersAndMedia,
    ],
  );

  const triggerDownload = useCallback(() => {
    if (downloadUrl) {
      triggerFileDownload(downloadUrl, fileName);
    }
  }, [downloadUrl, fileName]);

  const resetExport = useCallback(() => {
    setStatus("idle");
    setProgress(0);
    setElapsedSec(0);
    setError(null);
  }, []);

  return {
    status,
    progress,
    elapsedSec,
    totalSec,
    error,
    downloadUrl,
    fileName,
    startExport,
    cancelExport,
    triggerDownload,
    resetExport,
  };
}
