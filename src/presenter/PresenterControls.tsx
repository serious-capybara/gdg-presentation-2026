import {
  lazy,
  Suspense,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { Button, Glass } from "glisse";
import {
  CaretLeftIcon,
  CaretRightIcon,
  PauseIcon,
  PlayIcon,
} from "@coolicons/react/fill";
import {
  AspectRatioIcon,
  FullscreenIcon,
  MonitorIcon,
  SettingsIcon,
  TvIcon,
} from "@coolicons/react/line";
import { useWorkflow } from "./useWorkflow";
import { useVideoExport } from "./useVideoExport";
import { useKeyboardNav, type ResolvedStickyTarget } from "./useKeyboardNav";
import type {
  AspectRatioMode,
  DisplayTarget,
  Slide,
  UsePresenterReturn,
} from "./types";

const SettingsModal = lazy(() =>
  import("./SettingsModal").then((m) => ({ default: m.SettingsModal })),
);
const ExportModal = lazy(() =>
  import("./ExportModal").then((m) => ({ default: m.ExportModal })),
);

interface PresenterControlsProps {
  presenter: UsePresenterReturn;
  slides?: Slide[];
  displayTarget?: DisplayTarget;
  displayCounts?: Record<DisplayTarget, number>;
  onDisplayTargetChange?: (target: DisplayTarget) => void;
  className?: string;
  onExportBusyChange?: (busy: boolean) => void;
}

const ASPECT_OPTIONS_BY_DISPLAY: Record<
  DisplayTarget,
  { value: AspectRatioMode; label: string }[]
> = {
  landscape: [
    { value: "auto", label: "Auto (Fill)" },
    { value: "16:9", label: "16:9 (Widescreen)" },
    { value: "4:3", label: "4:3 (Standard)" },
  ],
  portrait: [
    { value: "auto", label: "Auto (Fill)" },
    { value: "9:16", label: "9:16 (Vertical)" },
    { value: "3:4", label: "3:4 (Standard)" },
  ],
};

const DISPLAY_OPTIONS: {
  value: DisplayTarget;
  label: string;
  subtitle: string;
}[] = [
  { value: "landscape", label: "Landscape", subtitle: "Horizontal" },
  { value: "portrait", label: "Portrait", subtitle: "Vertical" },
];

export function PresenterControls({
  presenter,
  slides = [],
  displayTarget = "landscape",
  displayCounts,
  onDisplayTargetChange,
  className = "fixed bottom-8 right-8 z-50",
  onExportBusyChange,
}: PresenterControlsProps) {
  const {
    current,
    prev,
    next,
    goTo,
    aspectRatio,
    setAspectRatio,
    isFirst,
    isLast,
  } = presenter;
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [aspectMenuOpen, setAspectMenuOpen] = useState(false);
  const [displayMenuOpen, setDisplayMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(
    () => typeof document !== "undefined" && Boolean(document.fullscreenElement),
  );

  const workflow = useWorkflow({
    totalSlides: slides.length,
    goTo,
  });

  const videoExport = useVideoExport({
    totalSlides: slides.length,
    displayTarget,
    stopWorkflow: workflow.stop,
  });

  const isExportBusy =
    videoExport.status === "preparing" ||
    videoExport.status === "rendering" ||
    videoExport.status === "processing";

  useEffect(() => {
    onExportBusyChange?.(isExportBusy);
    return () => {
      onExportBusyChange?.(false);
    };
  }, [isExportBusy, onExportBusyChange]);

  const handleJumpSlide = useCallback(
    (index: number) => {
      if (index < 0 || index >= slides.length) return;
      workflow.stop();
      goTo(index, true);
    },
    [slides.length, workflow, goTo],
  );

  const handleJumpWorkflow = useCallback(
    (index: number) => {
      workflow.switchWorkflowByIndex(index, true);
    },
    [workflow],
  );

  const slideStickyTargets = useMemo<ResolvedStickyTarget[]>(() => {
    const out: ResolvedStickyTarget[] = [];
    for (const binding of workflow.stickyBindings.slides) {
      const idx = slides.findIndex(
        (slide, i) => (slide.id ?? String(i)) === binding.targetId,
      );
      if (idx >= 0) {
        out.push({ code: binding.code, index: idx });
      }
    }
    return out;
  }, [slides, workflow.stickyBindings.slides]);

  const workflowStickyTargets = useMemo<ResolvedStickyTarget[]>(() => {
    const out: ResolvedStickyTarget[] = [];
    for (const binding of workflow.stickyBindings.workflows) {
      const idx = workflow.workflows.findIndex(
        (wf) => wf.id === binding.targetId,
      );
      if (idx >= 0) {
        out.push({ code: binding.code, index: idx });
      }
    }
    return out;
  }, [workflow.workflows, workflow.stickyBindings.workflows]);

  useKeyboardNav({
    next,
    prev,
    onJumpSlide: handleJumpSlide,
    onJumpWorkflow: handleJumpWorkflow,
    slideStickyTargets,
    workflowStickyTargets,
    stickyTimeoutMs: 5000,
  });

  // Sync with browser fullscreen state (e.g. when exited via Esc)
  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  // Close floating popovers on outside click or Escape
  useEffect(() => {
    if (!aspectMenuOpen && !displayMenuOpen) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setAspectMenuOpen(false);
        setDisplayMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAspectMenuOpen(false);
        setDisplayMenuOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [aspectMenuOpen, displayMenuOpen]);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        setSettingsOpen(false);
        setExportOpen(false);
        setAspectMenuOpen(false);
        setDisplayMenuOpen(false);
        await document.documentElement.requestFullscreen();
        goTo(current, true);
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Blocked by browser fullscreen policy
    }
  }, [current, goTo]);

  const handlePlayToggle = useCallback(async () => {
    if (!workflow.canPlay) return;
    if (!workflow.isPlaying && !document.fullscreenElement) {
      setSettingsOpen(false);
      setExportOpen(false);
      setAspectMenuOpen(false);
      setDisplayMenuOpen(false);
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // Blocked by browser fullscreen policy
      }
    }
    workflow.togglePlay();
  }, [workflow]);

  // Hide controls & overlays during fullscreen so only clean slides are visible
  if (isFullscreen) {
    return null;
  }

  return (
    <>
      <nav ref={navRef} aria-label="Presentation controls" className={className}>
        {/* Floating upward orientation switcher menu (Landscape vs Portrait) */}
        {displayMenuOpen && (
          <Glass
            role="menu"
            aria-label="Screen orientation options"
            className="absolute bottom-full right-0 mb-3 min-w-[228px] rounded-2xl p-2 flex flex-col gap-1.5 z-50"
          >
            {DISPLAY_OPTIONS.map((opt) => {
              const isSelected = displayTarget === opt.value;
              const count = displayCounts?.[opt.value];
              return (
                <Button
                  key={opt.value}
                  role="menuitemradio"
                  aria-checked={isSelected}
                  variant={isSelected ? "filled" : "glass"}
                  icon={
                    opt.value === "portrait" ? (
                      <TvIcon width={18} height={18} aria-hidden="true" />
                    ) : (
                      <MonitorIcon width={18} height={18} aria-hidden="true" />
                    )
                  }
                  onClick={() => {
                    workflow.stop();
                    onDisplayTargetChange?.(opt.value);
                    setDisplayMenuOpen(false);
                  }}
                  className="w-full justify-between text-left text-sm cursor-pointer"
                >
                  <span className="flex-1 flex items-center justify-between gap-3">
                    <span>{opt.label}</span>
                    <span className="text-[11px] opacity-75">
                      {count !== undefined
                        ? `${opt.subtitle} · ${count}`
                        : opt.subtitle}
                    </span>
                  </span>
                </Button>
              );
            })}
          </Glass>
        )}

        {/* Floating upward aspect-ratio menu (filtered by Landscape / Portrait orientation) */}
        {aspectMenuOpen && (
          <Glass
            role="menu"
            aria-label="Aspect ratio options"
            className="absolute bottom-full right-0 mb-3 min-w-[200px] rounded-2xl p-2 flex flex-col gap-1.5 z-50"
          >
            {ASPECT_OPTIONS_BY_DISPLAY[displayTarget].map((opt) => (
              <Button
                key={opt.value}
                role="menuitemradio"
                aria-checked={aspectRatio === opt.value}
                variant={aspectRatio === opt.value ? "filled" : "glass"}
                onClick={() => {
                  setAspectRatio(opt.value);
                  setAspectMenuOpen(false);
                }}
                className="w-full justify-start text-left text-sm cursor-pointer"
              >
                {opt.label}
              </Button>
            ))}
          </Glass>
        )}

        <Glass className="inline-flex items-center gap-1.5 rounded-full p-1.5">
          <Button
            variant="glass"
            icon={<CaretLeftIcon width={20} height={20} aria-hidden="true" />}
            onClick={prev}
            disabled={isFirst || slides.length === 0}
            aria-label="Previous slide"
            title="Previous (←)"
            className="cursor-pointer"
          />

          <Button
            variant={
              settingsOpen || workflow.rules.length > 0 ? "filled" : "glass"
            }
            icon={<SettingsIcon width={20} height={20} aria-hidden="true" />}
            onClick={() => {
              setAspectMenuOpen(false);
              setDisplayMenuOpen(false);
              setExportOpen(false);
              setSettingsOpen((v) => !v);
            }}
            aria-pressed={settingsOpen}
            aria-label="Open presentation settings"
            title="Settings & Automations"
            className="cursor-pointer"
          />

          <Button
            variant={workflow.isPlaying ? "filled" : "glass"}
            icon={
              workflow.isPlaying ? (
                <PauseIcon width={20} height={20} aria-hidden="true" />
              ) : (
                <PlayIcon width={20} height={20} aria-hidden="true" />
              )
            }
            onClick={handlePlayToggle}
            disabled={!workflow.canPlay}
            aria-pressed={workflow.isPlaying}
            aria-label={
              workflow.isPlaying ? "Pause automation" : "Play automation"
            }
            title={workflow.isPlaying ? "Pause automation" : "Play automation"}
            className="cursor-pointer"
          />

          <Button
            variant={
              displayMenuOpen || displayTarget === "portrait"
                ? "filled"
                : "glass"
            }
            icon={<MonitorIcon width={20} height={20} aria-hidden="true" />}
            onClick={() => {
              setAspectMenuOpen(false);
              setDisplayMenuOpen((v) => !v);
            }}
            aria-expanded={displayMenuOpen}
            aria-haspopup="menu"
            aria-label="Switch screen orientation (Landscape / Portrait)"
            title={
              displayTarget === "portrait"
                ? "Orientation: Portrait"
                : "Orientation: Landscape"
            }
            className="cursor-pointer"
          />

          <Button
            variant={
              aspectMenuOpen || aspectRatio !== "auto" ? "filled" : "glass"
            }
            icon={<AspectRatioIcon width={20} height={20} aria-hidden="true" />}
            onClick={() => {
              setDisplayMenuOpen(false);
              setAspectMenuOpen((v) => !v);
            }}
            aria-expanded={aspectMenuOpen}
            aria-haspopup="menu"
            aria-label="Aspect ratio"
            title="Aspect ratio"
            className="cursor-pointer"
          />

          <Button
            variant="glass"
            icon={<FullscreenIcon width={20} height={20} aria-hidden="true" />}
            onClick={toggleFullscreen}
            aria-label="Enter fullscreen"
            title="Enter fullscreen"
            className="cursor-pointer"
          />

          <Button
            variant="glass"
            icon={<CaretRightIcon width={20} height={20} aria-hidden="true" />}
            onClick={next}
            disabled={isLast || slides.length === 0}
            aria-label="Next slide"
            title="Next (→)"
            className="cursor-pointer"
          />
        </Glass>
      </nav>

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            onOpenExport={() => setExportOpen(true)}
            slides={slides}
            workflows={workflow.workflows}
            activeWorkflowId={workflow.activeWorkflowId}
            rules={workflow.rules}
            stickyBindings={workflow.stickyBindings}
            onAddWorkflow={workflow.addWorkflow}
            onRenameWorkflow={workflow.renameWorkflow}
            onRemoveWorkflow={workflow.removeWorkflow}
            onSelectWorkflow={workflow.selectWorkflow}
            onAddRule={workflow.addRule}
            onUpdateRule={workflow.updateRule}
            onMoveRule={workflow.moveRule}
            onRemoveRule={workflow.removeRule}
            onAddStickyBinding={workflow.addStickyBinding}
            onRemoveStickyBinding={workflow.removeStickyBinding}
            onImportWorkflows={workflow.importWorkflows}
          />
        </Suspense>
      )}

      {exportOpen && (
        <Suspense fallback={null}>
          <ExportModal
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            onOpenSettings={() => setSettingsOpen(true)}
            workflows={workflow.workflows}
            activeWorkflowId={workflow.activeWorkflowId}
            currentAspectRatio={aspectRatio}
            displayTarget={displayTarget}
            totalSlides={slides.length}
            exportState={videoExport}
          />
        </Suspense>
      )}
    </>
  );
}
