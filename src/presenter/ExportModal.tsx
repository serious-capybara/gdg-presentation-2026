import { useEffect, useState } from "react";
import { Button, Glass } from "glisse";
import { CloseIcon, DownloadIcon, SettingsIcon } from "@coolicons/react/line";
import { flattenWorkflowSteps, getExportDimensions } from "./useVideoExport";
import type {
  ExportOptions,
  ExportQuality,
  ExportStatus,
} from "./useVideoExport";
import type { AspectRatioMode, WorkflowPreset } from "./types";

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  workflows: WorkflowPreset[];
  activeWorkflowId: string;
  currentAspectRatio: AspectRatioMode;
  totalSlides: number;
  exportState: {
    status: ExportStatus;
    progress: number;
    elapsedSec: number;
    totalSec: number;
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
  { value: "3k", label: "3K" },
  { value: "4k", label: "4K" },
  { value: "8k", label: "8K" },
];

const RATIO_OPTIONS: { value: AspectRatioMode; label: string }[] = [
  { value: "auto", label: "Default" },
  { value: "16:9", label: "16:9" },
  { value: "4:3", label: "4:3" },
];

export function ExportModal({
  open,
  onClose,
  onOpenSettings,
  workflows,
  activeWorkflowId,
  currentAspectRatio,
  totalSlides,
  exportState,
}: ExportModalProps) {
  const readyWorkflows = workflows.filter(
    (wf) => flattenWorkflowSteps(wf, totalSlides).length > 0,
  );
  const [selectedId, setSelectedId] = useState<string>(activeWorkflowId);
  const [quality, setQuality] = useState<ExportQuality>("1080p");
  const [ratio, setRatio] = useState<AspectRatioMode>(currentAspectRatio);

  const selectedWorkflow =
    readyWorkflows.find((w) => w.id === selectedId) ??
    readyWorkflows.find((w) => w.id === activeWorkflowId) ??
    readyWorkflows[0] ??
    null;

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && exportState.status !== "recording") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, exportState.status]);

  // Hide modal while recording so it doesn't cover the recorded slides
  if (!open || exportState.status === "recording") return null;

  const isBusy =
    exportState.status === "preparing" || exportState.status === "processing";

  const dims = getExportDimensions(quality, ratio);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/30 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Export workflow to MP4 video"
      onClick={() => {
        if (!isBusy) onClose();
      }}
    >
      <Glass
        className="w-[620px] max-w-[92vw] rounded-3xl p-6 flex flex-col gap-5 overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.5)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              Export MP4 Video
            </h2>
            <p className="text-xs text-white/65 mt-0.5">
              Choose a workflow, output resolution, and aspect ratio to export.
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
              <div className="flex flex-col gap-2 max-h-[160px] overflow-y-auto pr-1">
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
                      className={`w-full text-left rounded-2xl px-4 py-2.5 border transition-colors flex items-center justify-between gap-3 cursor-pointer ${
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

            {/* Quality & Aspect Ratio selectors */}
            <div className="flex flex-col gap-3">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-white/70">
                  Quality
                </span>
                <div className="grid grid-cols-5 gap-1.5">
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
                  Aspect Ratio
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {RATIO_OPTIONS.map((opt) => (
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
            </div>

            <p className="text-[11px] text-white/55 font-mono -mt-2">
              Output: {dims.width} × {dims.height} MP4 @ 60fps ·{" "}
              {(dims.bitrate / 1_000_000).toFixed(0)} Mbps
            </p>

            {/* Live Progress Bar */}
            {(exportState.status === "preparing" ||
              exportState.status === "processing" ||
              exportState.status === "done") && (
              <div className="flex flex-col gap-2 rounded-2xl p-3.5 border border-white/10 bg-white/5">
                <div className="flex items-center justify-between text-xs text-white/80">
                  <span>
                    {exportState.status === "preparing"
                      ? "Select this browser tab to start recording…"
                      : exportState.status === "processing"
                        ? "Encoding & finalizing MP4…"
                        : `Exported ${exportState.fileName}`}
                  </span>
                  <span className="font-mono font-semibold">
                    {exportState.progress}%
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-white/15 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-white transition-all duration-150"
                    style={{ width: `${exportState.progress}%` }}
                  />
                </div>
              </div>
            )}

            {exportState.error && (
              <p className="text-xs text-red-400">{exportState.error}</p>
            )}

            {/* Action buttons */}
            <div className="flex items-center justify-end gap-2.5 pt-1">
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
                    });
                  }
                }}
                className="cursor-pointer"
              >
                {exportState.status === "done"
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
