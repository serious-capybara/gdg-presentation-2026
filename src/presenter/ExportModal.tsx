import { useEffect, useState } from "react";
import { Button, Glass } from "glisse";
import { CloseIcon, DownloadIcon, SettingsIcon } from "@coolicons/react/line";
import { flattenWorkflowSteps, getExportDimensions } from "./useVideoExport";
import type {
  ExportFps,
  ExportOptions,
  ExportQuality,
  ExportSpeedMode,
  ExportStatus,
} from "./useVideoExport";
import type {
  AspectRatioMode,
  DisplayTarget,
  WorkflowPreset,
} from "./types";

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  workflows: WorkflowPreset[];
  activeWorkflowId: string;
  currentAspectRatio: AspectRatioMode;
  displayTarget?: DisplayTarget;
  totalSlides: number;
  exportState: {
    status: ExportStatus;
    progress: number;
    currentFrame: number;
    totalFrames: number;
    currentStepIndex: number;
    totalSteps: number;
    etaSec: number | null;
    previewUrl: string | null;
    error: string | null;
    downloadUrl: string | null;
    fileName: string;
    startExport: (options: ExportOptions) => void;
    cancelExport: () => void;
    triggerDownload: () => void;
    resetExport: () => void;
  };
}

const QUALITY_OPTIONS: { value: ExportQuality; label: string }[] = [
  { value: "1080p", label: "1080p" },
  { value: "2k", label: "2K" },
  { value: "4k", label: "4K" },
];

const FPS_OPTIONS: { value: ExportFps; label: string }[] = [
  { value: 24, label: "24 fps" },
  { value: 30, label: "30 fps" },
  { value: 60, label: "60 fps" },
];

const SPEED_OPTIONS: { value: ExportSpeedMode; label: string }[] = [
  { value: "fast", label: "Fast" },
  { value: "maximum", label: "Maximum" },
];

const RATIO_OPTIONS_BY_DISPLAY: Record<
  DisplayTarget,
  { value: AspectRatioMode; label: string }[]
> = {
  landscape: [
    { value: "auto", label: "Auto" },
    { value: "16:9", label: "16:9" },
    { value: "4:3", label: "4:3" },
  ],
  portrait: [
    { value: "auto", label: "Auto" },
    { value: "9:16", label: "9:16" },
    { value: "3:4", label: "3:4" },
  ],
};

function formatEta(seconds: number | null): string {
  if (seconds === null) return "";
  if (seconds < 60) return `~${seconds}s left`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return `~${mins}m ${rem}s left`;
}

export function ExportModal({
  open,
  onClose,
  onOpenSettings,
  workflows,
  activeWorkflowId,
  currentAspectRatio,
  displayTarget = "landscape",
  totalSlides,
  exportState,
}: ExportModalProps) {
  const ratioOptions = RATIO_OPTIONS_BY_DISPLAY[displayTarget];
  const readyWorkflows = workflows.filter(
    (wf) => flattenWorkflowSteps(wf, totalSlides).length > 0,
  );
  const [selectedId, setSelectedId] = useState<string>(activeWorkflowId);
  const [quality, setQuality] = useState<ExportQuality>("1080p");
  const [fps, setFps] = useState<ExportFps>(30);
  const [speedMode, setSpeedMode] = useState<ExportSpeedMode>("fast");
  const [ratio, setRatio] = useState<AspectRatioMode>(() =>
    ratioOptions.some((opt) => opt.value === currentAspectRatio)
      ? currentAspectRatio
      : ratioOptions[0].value,
  );

  const selectedWorkflow =
    readyWorkflows.find((w) => w.id === selectedId) ??
    readyWorkflows.find((w) => w.id === activeWorkflowId) ??
    readyWorkflows[0] ??
    null;

  const isBusy =
    exportState.status === "preparing" ||
    exportState.status === "rendering" ||
    exportState.status === "processing";

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isBusy) {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, isBusy]);

  if (!open) return null;

  const dims = getExportDimensions(quality, ratio, fps);
  const selectedSteps = selectedWorkflow
    ? flattenWorkflowSteps(selectedWorkflow, totalSlides)
    : [];
  const selectedTotalSec = selectedSteps.reduce(
    (acc, s) => acc + s.durationSec,
    0,
  );
  const estFrames = Math.round(selectedTotalSec * fps);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/35 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Export workflow to MP4 video"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <Glass
        className="w-[640px] max-w-[92vw] rounded-3xl p-6 flex flex-col gap-5 overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.5)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              Export MP4 Video
            </h2>
            <p className="text-xs text-white/65 mt-0.5">
              Renders presentation slides directly frame-by-frame — no screen
              recording, tabs, or bookmarks captured.
            </p>
          </div>
          <Button
            variant="glass"
            icon={<CloseIcon width={18} height={18} aria-hidden="true" />}
            onClick={onClose}
            disabled={isBusy}
            aria-label="Close export window"
            title="Close (Esc)"
            className="cursor-pointer shrink-0"
          />
        </div>

        {/* Body */}
        {readyWorkflows.length === 0 ? (
          <Glass className="rounded-2xl p-5 flex flex-col items-center text-center gap-3">
            <p className="text-base font-medium text-white">
              No automation workflow created yet
            </p>
            <p className="text-sm text-white/65">
              Add at least one slide to an automation workflow in Settings
              before exporting to video.
            </p>
            <Button
              variant="filled"
              icon={<SettingsIcon width={18} height={18} aria-hidden="true" />}
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="cursor-pointer mt-1"
            >
              Open Settings &amp; Make Workflow
            </Button>
          </Glass>
        ) : (
          <>
            {/* Workflow selector */}
            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-white/70">
                Choose Workflow
              </span>
              <div className="flex flex-col gap-2 max-h-[130px] overflow-y-auto pr-1">
                {readyWorkflows.map((wf) => {
                  const steps = flattenWorkflowSteps(wf, totalSlides);
                  const totalSec = steps.reduce(
                    (acc, s) => acc + s.durationSec,
                    0,
                  );
                  const isSelected = selectedWorkflow?.id === wf.id;

                  return (
                    <button
                      key={wf.id}
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        setSelectedId(wf.id);
                        if (exportState.status === "done") {
                          exportState.resetExport();
                        }
                      }}
                      className={`w-full text-left rounded-2xl px-4 py-2.5 border transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60 ${
                        isSelected
                          ? "border-white/40 bg-white/15"
                          : "border-white/10 bg-white/5 hover:bg-white/10"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {wf.name}
                        </p>
                        <p className="text-xs text-white/60">
                          {steps.length} {steps.length === 1 ? "step" : "steps"}{" "}
                          · {totalSec}s total
                        </p>
                      </div>
                      <span
                        className={`h-3.5 w-3.5 rounded-full border shrink-0 ${
                          isSelected
                            ? "border-white bg-white"
                            : "border-white/40"
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Resolution, Frame Rate, Render Speed & Aspect Ratio */}
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-white/70">
                    Resolution
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {QUALITY_OPTIONS.map((opt) => (
                      <Button
                        key={opt.value}
                        variant={quality === opt.value ? "filled" : "glass"}
                        disabled={isBusy}
                        onClick={() => setQuality(opt.value)}
                        className="cursor-pointer text-xs font-semibold"
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-white/70">
                    Frame Rate
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {FPS_OPTIONS.map((opt) => (
                      <Button
                        key={opt.value}
                        variant={fps === opt.value ? "filled" : "glass"}
                        disabled={isBusy}
                        onClick={() => setFps(opt.value)}
                        className="cursor-pointer text-xs font-semibold"
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-white/70">
                    Aspect Ratio
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ratioOptions.map((opt) => (
                      <Button
                        key={opt.value}
                        variant={ratio === opt.value ? "filled" : "glass"}
                        disabled={isBusy}
                        onClick={() => setRatio(opt.value)}
                        className="cursor-pointer text-xs font-semibold"
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <span className="text-xs font-medium text-white/70">
                    Render Speed
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    {SPEED_OPTIONS.map((opt) => (
                      <Button
                        key={opt.value}
                        variant={speedMode === opt.value ? "filled" : "glass"}
                        disabled={isBusy}
                        onClick={() => setSpeedMode(opt.value)}
                        className="cursor-pointer text-xs font-semibold"
                      >
                        {opt.label}
                      </Button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-white/55 font-mono -mt-2">
              Output: {dims.width} × {dims.height} MP4 @ {fps}fps ·{" "}
              {(dims.bitrate / 1_000_000).toFixed(0)} Mbps · {estFrames} frames
              {speedMode === "fast" ? " · Fast Turbo" : " · Pixel-Exact"}
            </p>

            {/* Live Offline Rendering Progress + Preview */}
            {(isBusy || exportState.status === "done") && (
              <div className="flex flex-col gap-3 rounded-2xl p-3.5 border border-white/10 bg-white/5">
                <div className="flex items-center gap-3.5">
                  {exportState.previewUrl && (
                    <img
                      src={exportState.previewUrl}
                      alt="Rendered slide frame preview"
                      className="w-28 aspect-video rounded-xl object-cover border border-white/15 bg-[#060a14] shrink-0"
                    />
                  )}
                  <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-white/85">
                      <span className="truncate font-medium">
                        {exportState.status === "preparing"
                          ? "Initializing offline stage…"
                          : exportState.status === "rendering"
                            ? `Slide ${exportState.currentStepIndex + 1}/${exportState.totalSteps} · Frame ${exportState.currentFrame}/${exportState.totalFrames}`
                            : exportState.status === "processing"
                              ? "Finalizing MP4 file…"
                              : `Exported ${exportState.fileName}`}
                      </span>
                      <span className="font-mono font-semibold shrink-0">
                        {exportState.progress}%
                      </span>
                    </div>

                    <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-white transition-all duration-150"
                        style={{ width: `${exportState.progress}%` }}
                      />
                    </div>

                    {exportState.status === "rendering" &&
                      exportState.etaSec !== null && (
                        <span className="text-[11px] text-white/55 font-mono">
                          {formatEta(exportState.etaSec)} · Locked {fps}fps
                          offline render
                        </span>
                      )}
                  </div>
                </div>
              </div>
            )}

            {exportState.error && (
              <p className="text-xs text-red-400">{exportState.error}</p>
            )}

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-1">
              {isBusy && (
                <Button
                  variant="glass"
                  onClick={exportState.cancelExport}
                  className="cursor-pointer"
                >
                  Cancel Export
                </Button>
              )}

              {exportState.status === "done" && exportState.downloadUrl && (
                <Button
                  variant="glass"
                  icon={
                    <DownloadIcon width={18} height={18} aria-hidden="true" />
                  }
                  onClick={exportState.triggerDownload}
                  className="cursor-pointer"
                >
                  Download MP4
                </Button>
              )}

              <Button
                variant="filled"
                icon={
                  <DownloadIcon width={18} height={18} aria-hidden="true" />
                }
                disabled={!selectedWorkflow || isBusy}
                onClick={() => {
                  if (selectedWorkflow) {
                    exportState.startExport({
                      workflow: selectedWorkflow,
                      quality,
                      ratio,
                      fps,
                      speedMode,
                    });
                  }
                }}
                className="cursor-pointer"
              >
                {isBusy
                  ? "Rendering…"
                  : exportState.status === "done"
                    ? "Export Again"
                    : "Export & Download MP4"}
              </Button>
            </div>
          </>
        )}
      </Glass>
    </div>
  );
}
