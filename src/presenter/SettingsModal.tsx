import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Button, Glass, Input } from "glisse";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  Delete02Icon,
  FileExportIcon,
  FileImportIcon,
  Film01Icon,
  KeyboardIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons";
import { CheckboxCheckedIcon, CheckboxIcon } from "@coolicons/react/line";
import { indexToShortcutKey } from "./useKeyboardNav";
import {
  parseWorkflowsFromJson,
  serializeWorkflowsToJson,
  type StickyBindingResult,
} from "./useWorkflow";
import { Tooltip } from "./Tooltip";
import type {
  Slide,
  StickyKeyBindings,
  WorkflowPreset,
  WorkflowRule,
} from "./types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenExport: () => void;
  slides: Slide[];
  workflows: WorkflowPreset[];
  activeWorkflowId: string;
  rules: WorkflowRule[];
  stickyBindings: StickyKeyBindings;
  onAddWorkflow: () => void;
  onRenameWorkflow: (id: string, name: string) => void;
  onRemoveWorkflow: (id: string) => void;
  onSelectWorkflow: (id: string) => void;
  onAddRule: (
    slideIndices: number[],
    durationSec?: number,
    repeat?: number,
  ) => void;
  onUpdateRule: (
    id: string,
    patch: Partial<Omit<WorkflowRule, "id">>,
  ) => void;
  onMoveRule: (id: string, direction: "up" | "down") => void;
  onRemoveRule: (id: string) => void;
  onAddStickyBinding: (
    kind: "slides" | "workflows",
    code: string,
    targetId: string,
  ) => StickyBindingResult;
  onRemoveStickyBinding: (kind: "slides" | "workflows", id: string) => void;
  onImportWorkflows: (
    imported: WorkflowPreset[],
    importedSticky?: StickyKeyBindings,
  ) => number;
}

interface NoticeState {
  tone: "success" | "error";
  text: string;
}

type SettingsTab = "workflows" | "sticky";

function formatSlideRange(indices: number[], slides: Slide[]): string {
  if (indices.length === 0) return "Empty";
  if (indices.length === 1) {
    const idx = indices[0];
    return slides[idx]?.title ?? `Slide ${idx + 1}`;
  }

  const isContiguous = indices.every(
    (val, i) => i === 0 || val === indices[i - 1] + 1,
  );
  if (isContiguous) {
    const first = slides[indices[0]]?.title ?? `${indices[0] + 1}`;
    const last =
      slides[indices[indices.length - 1]]?.title ??
      `${indices[indices.length - 1] + 1}`;
    return `${first} – ${last}`;
  }

  return indices.map((i) => slides[i]?.title ?? `${i + 1}`).join(", ");
}

function formatDuration(totalSec: number): string {
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const rem = totalSec % 60;
  return rem === 0 ? `${mins}m` : `${mins}m ${rem}s`;
}

interface NumericFieldProps {
  value: number;
  fallback: number;
  min?: number;
  ariaLabel: string;
  onCommit: (next: number) => void;
}

function NumericField({
  value,
  fallback,
  min = 1,
  ariaLabel,
  onCommit,
}: NumericFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const displayValue = draft !== null ? draft : String(value);

  const commitDraft = (raw: string) => {
    const trimmed = raw.trim();
    if (trimmed === "") {
      onCommit(fallback);
      return;
    }
    const parsed = Math.floor(Number(trimmed));
    if (!Number.isFinite(parsed) || parsed < min) {
      onCommit(fallback);
      return;
    }
    onCommit(parsed);
  };

  return (
    <Input
      type="text"
      inputMode="numeric"
      value={displayValue}
      placeholder={String(fallback)}
      onFocus={() => setDraft(String(value))}
      onValueChange={(val) => {
        if (!/^\d*$/.test(val)) return;
        setDraft(val);
        if (val !== "") {
          const parsed = Math.floor(Number(val));
          if (Number.isFinite(parsed) && parsed >= min) {
            onCommit(parsed);
          }
        }
      }}
      onBlur={() => {
        if (draft !== null) {
          commitDraft(draft);
          setDraft(null);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.currentTarget.blur();
        } else if (e.key === "ArrowUp") {
          e.preventDefault();
          const current =
            draft !== null && draft !== "" ? Math.floor(Number(draft)) : value;
          const next = Math.max(
            min,
            (Number.isFinite(current) ? current : fallback) + 1,
          );
          setDraft(String(next));
          onCommit(next);
        } else if (e.key === "ArrowDown") {
          e.preventDefault();
          const current =
            draft !== null && draft !== "" ? Math.floor(Number(draft)) : value;
          const next = Math.max(
            min,
            (Number.isFinite(current) ? current : fallback) - 1,
          );
          setDraft(String(next));
          onCommit(next);
        }
      }}
      aria-label={ariaLabel}
      className="h-7 text-xs font-mono tabular-nums"
    />
  );
}

export function SettingsModal({
  open,
  onClose,
  onOpenExport,
  slides,
  workflows,
  activeWorkflowId,
  rules,
  stickyBindings,
  onAddWorkflow,
  onRenameWorkflow,
  onRemoveWorkflow,
  onSelectWorkflow,
  onAddRule,
  onUpdateRule,
  onMoveRule,
  onRemoveRule,
  onAddStickyBinding,
  onRemoveStickyBinding,
  onImportWorkflows,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("workflows");
  const [rawSelected, setSelected] = useState<number[]>([]);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [slideCodeInput, setSlideCodeInput] = useState("");
  const [slideTargetInput, setSlideTargetInput] = useState("");
  const [workflowCodeInput, setWorkflowCodeInput] = useState("");
  const [workflowTargetInput, setWorkflowTargetInput] = useState("");
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const selected = rawSelected.filter((i) => i < slides.length);
  const activeWorkflow =
    workflows.find((w) => w.id === activeWorkflowId) ?? workflows[0];

  const defaultSlideTarget =
    slides.length > 10
      ? (slides[10]?.id ?? "10")
      : slides.length > 0
        ? (slides[0]?.id ?? "0")
        : "";
  const effectiveSlideTarget =
    slideTargetInput &&
    slides.some((s, i) => (s.id ?? String(i)) === slideTargetInput)
      ? slideTargetInput
      : defaultSlideTarget;

  const defaultWorkflowTarget =
    workflows.length > 10
      ? (workflows[10]?.id ?? "")
      : (workflows[0]?.id ?? "");
  const effectiveWorkflowTarget =
    workflowTargetInput && workflows.some((w) => w.id === workflowTargetInput)
      ? workflowTargetInput
      : defaultWorkflowTarget;

  const totalStickyCount =
    stickyBindings.slides.length + stickyBindings.workflows.length;

  const showNotice = (tone: "success" | "error", text: string) => {
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    setNotice({ tone, text });
    noticeTimerRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimerRef.current = null;
    }, 3400);
  };

  useEffect(() => {
    return () => {
      if (noticeTimerRef.current !== null) {
        window.clearTimeout(noticeTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (shortcutsOpen) {
          setShortcutsOpen(false);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, shortcutsOpen]);

  if (!open) return null;

  const allSelected = slides.length > 0 && selected.length === slides.length;

  const totalSteps = rules.reduce(
    (sum, r) => sum + r.slideIndices.length * Math.max(1, r.repeat),
    0,
  );
  const totalSec = rules.reduce(
    (sum, r) =>
      sum +
      r.slideIndices.length * Math.max(1, r.repeat) * Math.max(1, r.durationSec),
    0,
  );

  const toggleSelectAll = () => {
    setSelected(allSelected ? [] : slides.map((_, i) => i));
  };

  const toggleSlideSelection = (index: number) => {
    setSelected((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index],
    );
  };

  const handleAddSelected = () => {
    if (selected.length === 0) return;
    const defaultDur =
      selected.length === 1 ? (slides[selected[0]]?.defaultDuration ?? 3) : 3;
    onAddRule(selected, defaultDur, 1);
    setSelected([]);
  };

  const handleExportJson = () => {
    try {
      const json = serializeWorkflowsToJson(
        workflows,
        activeWorkflowId,
        stickyBindings,
      );
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const baseName =
        workflows.length === 1 && activeWorkflow?.name
          ? activeWorkflow.name
              .trim()
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, "-")
              .replace(/^-|-$/g, "") || "workflow"
          : "presentation-workflows";
      const a = document.createElement("a");
      a.href = url;
      a.download = `${baseName}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      showNotice(
        "success",
        `Exported ${workflows.length} ${workflows.length === 1 ? "workflow" : "workflows"} as JSON`,
      );
    } catch {
      showNotice("error", "Could not export workflows to JSON.");
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseWorkflowsFromJson(text, slides.length);
      const count = onImportWorkflows(parsed.workflows, parsed.stickyBindings);
      showNotice(
        "success",
        `Imported ${count} ${count === 1 ? "workflow" : "workflows"} from JSON`,
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "Invalid JSON workflow file.";
      showNotice("error", msg);
    } finally {
      input.value = "";
    }
  };

  const handleAddSlideSticky = (e: FormEvent) => {
    e.preventDefault();
    const res = onAddStickyBinding("slides", slideCodeInput, effectiveSlideTarget);
    if (!res.ok) {
      showNotice("error", res.error ?? "Could not add sticky key.");
      return;
    }
    setSlideCodeInput("");
    showNotice("success", `Assigned Ctrl+Shift → ${slideCodeInput.trim()}`);
  };

  const handleAddWorkflowSticky = (e: FormEvent) => {
    e.preventDefault();
    const res = onAddStickyBinding(
      "workflows",
      workflowCodeInput,
      effectiveWorkflowTarget,
    );
    if (!res.ok) {
      showNotice("error", res.error ?? "Could not add sticky key.");
      return;
    }
    setWorkflowCodeInput("");
    showNotice("success", `Assigned Ctrl+Alt → ${workflowCodeInput.trim()}`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/40 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Presentation settings"
      onClick={onClose}
    >
      <Glass
        className="relative w-[920px] max-w-[94vw] h-[610px] max-h-[86vh] rounded-3xl flex flex-col overflow-hidden shadow-[0_28px_72px_rgba(0,0,0,0.58)]"
        onClick={(e) => {
          e.stopPropagation();
          if (shortcutsOpen) setShortcutsOpen(false);
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onClick={(e) => e.stopPropagation()}
          onChange={handleImportFile}
          className="hidden"
          aria-hidden="true"
        />

        {/* Top Header Bar: Title + Section Switcher + Grouped Action Toolbar */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <h2 className="text-lg font-semibold tracking-tight text-white whitespace-nowrap">
              Presentation Settings
            </h2>

            <div
              role="tablist"
              aria-label="Settings sections"
              className="inline-flex items-center rounded-lg bg-white/[0.06] border border-white/10 p-0.5 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "workflows"}
                onClick={() => setActiveTab("workflows")}
                className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === "workflows"
                    ? "bg-white text-[#090d18] shadow-sm"
                    : "text-white/65 hover:text-white"
                }`}
              >
                Workflows
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "sticky"}
                onClick={() => setActiveTab("sticky")}
                className={`h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === "sticky"
                    ? "bg-white text-[#090d18] shadow-sm"
                    : "text-white/65 hover:text-white"
                }`}
              >
                <span>Sticky Keys</span>
                {totalStickyCount > 0 && (
                  <span
                    className={`font-mono text-[11px] tabular-nums ${
                      activeTab === "sticky"
                        ? "text-[#090d18]/65"
                        : "text-white/45"
                    }`}
                  >
                    {totalStickyCount}
                  </span>
                )}
              </button>
            </div>

            {notice && (
              <span
                role="status"
                className={`inline-flex items-center gap-1.5 text-xs font-medium truncate ${
                  notice.tone === "success"
                    ? "text-emerald-300"
                    : "text-red-300"
                }`}
              >
                {notice.tone === "success" && (
                  <HugeiconsIcon
                    icon={Tick02Icon}
                    size={14}
                    strokeWidth={2.2}
                  />
                )}
                <span className="truncate">{notice.text}</span>
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* JSON Import / Export group */}
            <Tooltip content="Import workflows & sticky keys (JSON)" side="bottom">
              <Button
                variant="glass"
                icon={
                  <HugeiconsIcon
                    icon={FileImportIcon}
                    size={17}
                    strokeWidth={1.8}
                  />
                }
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
                aria-label="Import workflows from JSON"
                className="cursor-pointer h-9 w-9 p-0"
              />
            </Tooltip>

            <Tooltip content="Export workflows & sticky keys (JSON)" side="bottom">
              <Button
                variant="glass"
                icon={
                  <HugeiconsIcon
                    icon={FileExportIcon}
                    size={17}
                    strokeWidth={1.8}
                  />
                }
                onClick={handleExportJson}
                aria-label="Export workflows to JSON"
                className="cursor-pointer h-9 w-9 p-0"
              />
            </Tooltip>

            <div className="h-5 w-px bg-white/12 mx-1" aria-hidden="true" />

            {/* Video Export & Keyboard Shortcuts */}
            <Tooltip content="Render & download MP4 video" side="bottom">
              <Button
                variant="filled"
                icon={
                  <HugeiconsIcon
                    icon={Film01Icon}
                    size={16}
                    strokeWidth={1.9}
                  />
                }
                onClick={() => {
                  onClose();
                  onOpenExport();
                }}
                className="cursor-pointer h-9 px-3.5 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                Export MP4
              </Button>
            </Tooltip>

            <div className="relative">
              <Tooltip content="Keyboard shortcuts" side="bottom">
                <Button
                  variant={shortcutsOpen ? "filled" : "glass"}
                  icon={
                    <HugeiconsIcon
                      icon={KeyboardIcon}
                      size={17}
                      strokeWidth={1.8}
                    />
                  }
                  onClick={(e) => {
                    e.stopPropagation();
                    setShortcutsOpen((v) => !v);
                  }}
                  aria-expanded={shortcutsOpen}
                  aria-label="View keyboard shortcuts"
                  className="cursor-pointer h-9 w-9 p-0"
                />
              </Tooltip>

              {shortcutsOpen && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-full mt-2 w-80 rounded-2xl bg-[#0c111d]/95 border border-white/15 p-3.5 shadow-[0_18px_48px_rgba(0,0,0,0.65)] backdrop-blur-xl z-50 flex flex-col gap-2.5"
                >
                  <p className="text-xs font-semibold text-white">
                    Keyboard Shortcuts
                  </p>
                  <div className="flex flex-col gap-2 text-xs">
                    <div className="flex items-center justify-between gap-2 text-white/75">
                      <span>Previous / Next slide</span>
                      <kbd className="font-mono text-[11px] text-white/90 bg-white/10 px-1.5 py-0.5 rounded">
                        ← / →
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-white/75">
                      <span>Jump to slide (1–10)</span>
                      <kbd className="font-mono text-[11px] text-white/90 bg-white/10 px-1.5 py-0.5 rounded">
                        Ctrl+Shift+1–0
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-white/75">
                      <span>Run workflow (1–10)</span>
                      <kbd className="font-mono text-[11px] text-white/90 bg-white/10 px-1.5 py-0.5 rounded">
                        Ctrl+Alt+1–0
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-white/75">
                      <span>Sticky slide jump (5s)</span>
                      <kbd className="font-mono text-[11px] text-white/90 bg-white/10 px-1.5 py-0.5 rounded">
                        Ctrl+Shift → #
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-white/75">
                      <span>Sticky workflow run (5s)</span>
                      <kbd className="font-mono text-[11px] text-white/90 bg-white/10 px-1.5 py-0.5 rounded">
                        Ctrl+Alt → #
                      </kbd>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-white/75">
                      <span>Close modal</span>
                      <kbd className="font-mono text-[11px] text-white/90 bg-white/10 px-1.5 py-0.5 rounded">
                        Esc
                      </kbd>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="h-5 w-px bg-white/12 mx-1" aria-hidden="true" />

            <Tooltip content="Close" shortcut="Esc" side="bottom">
              <Button
                variant="glass"
                icon={
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    size={17}
                    strokeWidth={1.9}
                  />
                }
                onClick={onClose}
                aria-label="Close settings window"
                className="cursor-pointer h-9 w-9 p-0"
              />
            </Tooltip>
          </div>
        </div>

        {activeTab === "workflows" ? (
          <>
            {/* Workflow Presets Bar */}
            <div className="px-6 py-2.5 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
                {workflows.map((wf, idx) => {
                  const isSelected = wf.id === activeWorkflowId;
                  const directKey = indexToShortcutKey(idx);
                  const stickyForWf = stickyBindings.workflows.find(
                    (b) => b.targetId === wf.id,
                  );
                  const shortcut = directKey
                    ? `Ctrl+Alt+${directKey}`
                    : stickyForWf
                      ? `Ctrl+Alt → ${stickyForWf.code}`
                      : undefined;
                  const tipText = shortcut
                    ? `Switch to ${wf.name}`
                    : `Switch to ${wf.name} (assign sticky key in Sticky Keys)`;

                  return (
                    <Tooltip
                      key={wf.id}
                      content={tipText}
                      shortcut={shortcut}
                      side="bottom"
                    >
                      <button
                        type="button"
                        onClick={() => onSelectWorkflow(wf.id)}
                        className={`h-8 px-3 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-white text-[#090d18] shadow-sm"
                            : "text-white/70 hover:text-white hover:bg-white/10"
                        }`}
                      >
                        <span className="inline-block truncate max-w-[140px] align-bottom">
                          {wf.name || "Untitled"}
                        </span>
                      </button>
                    </Tooltip>
                  );
                })}

                <Tooltip content="New workflow preset" side="bottom">
                  <button
                    type="button"
                    onClick={onAddWorkflow}
                    aria-label="New automation workflow"
                    className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-white/65 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                  >
                    <HugeiconsIcon icon={Add01Icon} size={15} strokeWidth={2} />
                  </button>
                </Tooltip>
              </div>

              {/* Quiet tabular metadata summary (no pills) */}
              <div className="flex items-center gap-2 text-xs text-white/55 tabular-nums whitespace-nowrap shrink-0">
                <span>
                  {totalSteps} {totalSteps === 1 ? "step" : "steps"}
                </span>
                <span aria-hidden="true">·</span>
                <span>{formatDuration(totalSec)} total</span>
              </div>
            </div>

            {/* Main 2-Column Single-Elevation Workspace */}
            <div className="grid grid-cols-1 md:grid-cols-[1fr_1.28fr] divide-y md:divide-y-0 md:divide-x divide-white/10 flex-1 min-h-0 overflow-hidden">
              {/* Left Column: Slide Library */}
              <section className="flex flex-col min-h-0 overflow-hidden">
                <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between gap-2 shrink-0">
                  <div className="flex items-center gap-2.5">
                    <Tooltip
                      content={
                        allSelected
                          ? "Deselect all slides"
                          : "Select all slides"
                      }
                    >
                      <button
                        type="button"
                        onClick={toggleSelectAll}
                        disabled={slides.length === 0}
                        aria-label={
                          allSelected
                            ? "Deselect all slides"
                            : "Select all slides"
                        }
                        className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 disabled:opacity-40 transition-colors cursor-pointer"
                      >
                        {allSelected ? (
                          <CheckboxCheckedIcon
                            width={17}
                            height={17}
                            aria-hidden="true"
                          />
                        ) : (
                          <CheckboxIcon
                            width={17}
                            height={17}
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </Tooltip>

                    <span className="text-xs font-semibold text-white/90">
                      Slides
                    </span>
                    <span className="text-xs text-white/45 tabular-nums">
                      {slides.length}
                    </span>
                  </div>

                  {selected.length > 0 && (
                    <Tooltip content="Add selected slides as a batch loop">
                      <Button
                        variant="filled"
                        icon={
                          <HugeiconsIcon
                            icon={Add01Icon}
                            size={14}
                            strokeWidth={2.2}
                          />
                        }
                        onClick={handleAddSelected}
                        className="cursor-pointer h-7 px-2.5 text-xs font-semibold whitespace-nowrap"
                      >
                        Add Batch ({selected.length})
                      </Button>
                    </Tooltip>
                  )}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-3 flex flex-col gap-1.5">
                  {slides.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
                      <p className="text-sm font-medium text-white">
                        No slides found
                      </p>
                      <p className="text-xs text-white/55 mt-1">
                        Add pages inside{" "}
                        <code className="font-mono text-white/75">
                          src/pages/
                        </code>
                      </p>
                    </div>
                  ) : (
                    slides.map((slide, index) => {
                      const isChecked = selected.includes(index);
                      const label = slide.title ?? `Slide ${index + 1}`;
                      const slideKeyId = slide.id ?? String(index);
                      const directKey = indexToShortcutKey(index);
                      const stickyForSlide = stickyBindings.slides.find(
                        (b) => b.targetId === slideKeyId,
                      );
                      const jumpKey = directKey
                        ? `Ctrl+Shift+${directKey}`
                        : stickyForSlide
                          ? `Ctrl+Shift → ${stickyForSlide.code}`
                          : undefined;

                      return (
                        <div
                          key={slideKeyId}
                          onClick={() => toggleSlideSelection(index)}
                          className={`group flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 border transition-colors cursor-pointer ${
                            isChecked
                              ? "border-white/25 bg-white/10"
                              : "border-transparent bg-white/[0.03] hover:bg-white/[0.06] hover:border-white/10"
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <span className="text-white/75 shrink-0 inline-flex items-center">
                              {isChecked ? (
                                <CheckboxCheckedIcon
                                  width={16}
                                  height={16}
                                  aria-hidden="true"
                                />
                              ) : (
                                <CheckboxIcon
                                  width={16}
                                  height={16}
                                  aria-hidden="true"
                                />
                              )}
                            </span>

                            <Tooltip
                              content={
                                jumpKey
                                  ? "Jump to slide"
                                  : "Assign sticky key in Sticky Keys tab"
                              }
                              shortcut={jumpKey}
                            >
                              <span className="text-sm font-medium text-white/95 truncate max-w-[220px]">
                                {label}
                              </span>
                            </Tooltip>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {slide.defaultDuration ? (
                              <Tooltip content="Default slide duration">
                                <span className="text-[11px] font-mono tabular-nums text-white/45">
                                  {slide.defaultDuration}s
                                </span>
                              </Tooltip>
                            ) : null}

                            <Tooltip content={`Add "${label}" to queue`}>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onAddRule(
                                    [index],
                                    slide.defaultDuration ?? 3,
                                    1,
                                  );
                                }}
                                aria-label={`Add slide ${label} to workflow`}
                                className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-white/70 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                              >
                                <HugeiconsIcon
                                  icon={Add01Icon}
                                  size={15}
                                  strokeWidth={2}
                                />
                              </button>
                            </Tooltip>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Right Column: Active Workflow Queue */}
              <section className="flex flex-col min-h-0 overflow-hidden bg-white/[0.015]">
                <div className="px-5 py-2.5 border-b border-white/8 flex items-center justify-between gap-2.5 shrink-0">
                  <div className="flex-1 min-w-0">
                    <Tooltip content="Rename workflow" className="w-full">
                      <div className="w-full">
                        <Input
                          value={activeWorkflow?.name ?? ""}
                          onValueChange={(val) => {
                            if (activeWorkflow) {
                              onRenameWorkflow(activeWorkflow.id, val);
                            }
                          }}
                          aria-label="Automation name"
                          className="text-sm font-medium h-8 w-full"
                        />
                      </div>
                    </Tooltip>
                  </div>

                  {workflows.length > 1 && activeWorkflow && (
                    <Tooltip content={`Delete "${activeWorkflow.name}"`}>
                      <button
                        type="button"
                        onClick={() => onRemoveWorkflow(activeWorkflow.id)}
                        aria-label={`Delete ${activeWorkflow.name}`}
                        className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-white/55 hover:text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer shrink-0"
                      >
                        <HugeiconsIcon
                          icon={Delete02Icon}
                          size={16}
                          strokeWidth={1.8}
                        />
                      </button>
                    </Tooltip>
                  )}
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto p-4 flex flex-col gap-2">
                  {rules.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
                      <p className="text-sm font-medium text-white">
                        No steps in this workflow
                      </p>
                      <p className="text-xs text-white/55 mt-1 max-w-[260px]">
                        Click + next to any slide on the left, or import a saved
                        JSON workflow from the toolbar.
                      </p>
                    </div>
                  ) : (
                    rules.map((rule, ruleIdx) => {
                      const ruleTotal =
                        rule.slideIndices.length *
                        Math.max(1, rule.repeat) *
                        Math.max(1, rule.durationSec);

                      return (
                        <div
                          key={rule.id}
                          className="flex flex-col gap-2.5 rounded-xl px-3.5 py-3 border border-white/10 bg-white/[0.03] hover:bg-white/[0.05] transition-colors"
                        >
                          {/* Step Header */}
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="text-[11px] font-mono tabular-nums text-white/40 shrink-0">
                                {String(ruleIdx + 1).padStart(2, "0")}
                              </span>
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-white truncate">
                                  {formatSlideRange(rule.slideIndices, slides)}
                                </p>
                                {rule.slideIndices.length > 1 && (
                                  <p className="text-[11px] text-white/50">
                                    Batch loop · {rule.slideIndices.length}{" "}
                                    slides
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <Tooltip content="Move step up">
                                <button
                                  type="button"
                                  disabled={ruleIdx === 0}
                                  onClick={() => onMoveRule(rule.id, "up")}
                                  aria-label="Move step up"
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                                >
                                  <HugeiconsIcon
                                    icon={ArrowUp01Icon}
                                    size={15}
                                    strokeWidth={2}
                                  />
                                </button>
                              </Tooltip>

                              <Tooltip content="Move step down">
                                <button
                                  type="button"
                                  disabled={ruleIdx === rules.length - 1}
                                  onClick={() => onMoveRule(rule.id, "down")}
                                  aria-label="Move step down"
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-white/55 hover:text-white hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                                >
                                  <HugeiconsIcon
                                    icon={ArrowDown01Icon}
                                    size={15}
                                    strokeWidth={2}
                                  />
                                </button>
                              </Tooltip>

                              <Tooltip content="Remove step">
                                <button
                                  type="button"
                                  onClick={() => onRemoveRule(rule.id)}
                                  aria-label="Remove automation rule"
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-white/55 hover:text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer"
                                >
                                  <HugeiconsIcon
                                    icon={Delete02Icon}
                                    size={15}
                                    strokeWidth={1.8}
                                  />
                                </button>
                              </Tooltip>
                            </div>
                          </div>

                          {/* Compact Inline Timing Controls */}
                          <div className="flex items-center justify-between gap-3 pt-0.5">
                            <div className="flex items-center gap-3">
                              <Tooltip content="Seconds to display each slide">
                                <label className="inline-flex items-center gap-1.5 text-xs text-white/60">
                                  <span>Delay</span>
                                  <div className="w-[74px]">
                                    <NumericField
                                      value={rule.durationSec}
                                      fallback={
                                        rule.slideIndices.length === 1
                                          ? (slides[rule.slideIndices[0]]
                                              ?.defaultDuration ?? 3)
                                          : 3
                                      }
                                      min={1}
                                      ariaLabel="Seconds per slide"
                                      onCommit={(next) =>
                                        onUpdateRule(rule.id, {
                                          durationSec: next,
                                        })
                                      }
                                    />
                                  </div>
                                  <span className="text-white/45">s</span>
                                </label>
                              </Tooltip>

                              <Tooltip content="Times to repeat this step">
                                <label className="inline-flex items-center gap-1.5 text-xs text-white/60">
                                  <span>Loops</span>
                                  <div className="w-[66px]">
                                    <NumericField
                                      value={rule.repeat}
                                      fallback={1}
                                      min={1}
                                      ariaLabel="Number of loops"
                                      onCommit={(next) =>
                                        onUpdateRule(rule.id, { repeat: next })
                                      }
                                    />
                                  </div>
                                  <span className="text-white/45">×</span>
                                </label>
                              </Tooltip>
                            </div>

                            <Tooltip content="Step total duration">
                              <span className="text-xs font-mono tabular-nums text-white/50">
                                {formatDuration(ruleTotal)}
                              </span>
                            </Tooltip>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
          </>
        ) : (
          <>
            {/* Sticky Keys Sub-Bar */}
            <div className="px-6 py-2.5 border-b border-white/10 bg-white/[0.02] flex items-center justify-between gap-4 shrink-0">
              <p className="text-xs text-white/65 truncate">
                Tap &amp; release{" "}
                <kbd className="font-mono text-[11px] text-white/90 bg-white/10 px-1.5 py-0.5 rounded">
                  Ctrl+Shift
                </kbd>{" "}
                or{" "}
                <kbd className="font-mono text-[11px] text-white/90 bg-white/10 px-1.5 py-0.5 rounded">
                  Ctrl+Alt
                </kbd>
                , then type a bound number silently within 5s.
              </p>

              <div className="flex items-center gap-2 text-xs text-white/55 tabular-nums whitespace-nowrap shrink-0">
                <span>
                  {stickyBindings.slides.length}{" "}
                  {stickyBindings.slides.length === 1 ? "slide" : "slides"}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {stickyBindings.workflows.length}{" "}
                  {stickyBindings.workflows.length === 1
                    ? "workflow"
                    : "workflows"}
                </span>
              </div>
            </div>

            {/* 2-Column Sticky Key Bindings Workspace */}
            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-white/10 flex-1 min-h-0 overflow-hidden">
              {/* Left Column: Slide Sticky Keys */}
              <section className="flex flex-col min-h-0 overflow-hidden">
                <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-semibold text-white/90">
                    Slide Bindings
                  </span>
                  <Tooltip content="Tap & release Ctrl+Shift, then type the number within 5s">
                    <kbd className="font-mono text-[11px] text-white/75 bg-white/8 px-1.5 py-0.5 rounded">
                      Ctrl+Shift → #
                    </kbd>
                  </Tooltip>
                </div>

                <form
                  onSubmit={handleAddSlideSticky}
                  className="px-5 py-3 border-b border-white/8 bg-white/[0.02] flex items-center gap-2 shrink-0"
                >
                  <select
                    value={effectiveSlideTarget}
                    onChange={(e) => setSlideTargetInput(e.target.value)}
                    disabled={slides.length === 0}
                    aria-label="Target slide"
                    className="flex-1 min-w-0 h-8 rounded-lg bg-[#0d1322] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-white/35 cursor-pointer"
                  >
                    {slides.map((slide, idx) => {
                      const keyId = slide.id ?? String(idx);
                      const label = slide.title ?? `Slide ${idx + 1}`;
                      return (
                        <option
                          key={keyId}
                          value={keyId}
                          className="bg-[#0d1322] text-white"
                        >
                          {idx + 1}. {label}
                        </option>
                      );
                    })}
                  </select>

                  <div className="w-24 shrink-0">
                    <Input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={slideCodeInput}
                      onValueChange={(val) => {
                        if (/^\d{0,6}$/.test(val)) setSlideCodeInput(val);
                      }}
                      placeholder="e.g. 11"
                      aria-label="Slide sticky number"
                      className="h-8 text-xs font-mono tabular-nums"
                    />
                  </div>

                  <Tooltip content="Add slide sticky binding">
                    <Button
                      type="submit"
                      variant="filled"
                      disabled={
                        slides.length === 0 || slideCodeInput.trim().length === 0
                      }
                      icon={
                        <HugeiconsIcon
                          icon={Add01Icon}
                          size={14}
                          strokeWidth={2.2}
                        />
                      }
                      className="cursor-pointer h-8 px-2.5 text-xs font-semibold shrink-0"
                    >
                      Add
                    </Button>
                  </Tooltip>
                </form>

                <div className="flex-1 min-h-0 overflow-y-auto p-3.5 flex flex-col gap-1.5">
                  {stickyBindings.slides.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
                      <p className="text-sm font-medium text-white">
                        No slide sticky keys yet
                      </p>
                      <p className="text-xs text-white/55 mt-1 max-w-[260px]">
                        Slides 1–10 use Ctrl+Shift+1–0 directly. Assign custom
                        numbers above to jump to any slide silently.
                      </p>
                    </div>
                  ) : (
                    stickyBindings.slides.map((binding) => {
                      const slideIdx = slides.findIndex(
                        (s, i) => (s.id ?? String(i)) === binding.targetId,
                      );
                      const slideLabel =
                        slideIdx >= 0
                          ? (slides[slideIdx]?.title ?? `Slide ${slideIdx + 1}`)
                          : "Missing slide";

                      return (
                        <div
                          key={binding.id}
                          className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border border-white/10 bg-white/[0.03] hover:bg-white/[0.05] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <kbd className="font-mono text-xs tabular-nums text-white bg-white/10 px-2 py-0.5 rounded shrink-0">
                              Ctrl+Shift → {binding.code}
                            </kbd>
                            <span
                              className={`text-sm truncate ${
                                slideIdx >= 0
                                  ? "text-white/90 font-medium"
                                  : "text-white/40 italic"
                              }`}
                            >
                              {slideLabel}
                            </span>
                          </div>

                          <Tooltip content="Remove binding">
                            <button
                              type="button"
                              onClick={() =>
                                onRemoveStickyBinding("slides", binding.id)
                              }
                              aria-label={`Remove sticky key ${binding.code}`}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-white/55 hover:text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer shrink-0"
                            >
                              <HugeiconsIcon
                                icon={Delete02Icon}
                                size={15}
                                strokeWidth={1.8}
                              />
                            </button>
                          </Tooltip>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Right Column: Workflow Sticky Keys */}
              <section className="flex flex-col min-h-0 overflow-hidden bg-white/[0.015]">
                <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between gap-2 shrink-0">
                  <span className="text-xs font-semibold text-white/90">
                    Workflow Bindings
                  </span>
                  <Tooltip content="Tap & release Ctrl+Alt, then type the number within 5s">
                    <kbd className="font-mono text-[11px] text-white/75 bg-white/8 px-1.5 py-0.5 rounded">
                      Ctrl+Alt → #
                    </kbd>
                  </Tooltip>
                </div>

                <form
                  onSubmit={handleAddWorkflowSticky}
                  className="px-5 py-3 border-b border-white/8 bg-white/[0.02] flex items-center gap-2 shrink-0"
                >
                  <select
                    value={effectiveWorkflowTarget}
                    onChange={(e) => setWorkflowTargetInput(e.target.value)}
                    disabled={workflows.length === 0}
                    aria-label="Target workflow"
                    className="flex-1 min-w-0 h-8 rounded-lg bg-[#0d1322] border border-white/15 px-2.5 text-xs text-white focus:outline-none focus:border-white/35 cursor-pointer"
                  >
                    {workflows.map((wf, idx) => (
                      <option
                        key={wf.id}
                        value={wf.id}
                        className="bg-[#0d1322] text-white"
                      >
                        {idx + 1}. {wf.name || "Untitled"}
                      </option>
                    ))}
                  </select>

                  <div className="w-24 shrink-0">
                    <Input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={workflowCodeInput}
                      onValueChange={(val) => {
                        if (/^\d{0,6}$/.test(val)) setWorkflowCodeInput(val);
                      }}
                      placeholder="e.g. 11"
                      aria-label="Workflow sticky number"
                      className="h-8 text-xs font-mono tabular-nums"
                    />
                  </div>

                  <Tooltip content="Add workflow sticky binding">
                    <Button
                      type="submit"
                      variant="filled"
                      disabled={
                        workflows.length === 0 ||
                        workflowCodeInput.trim().length === 0
                      }
                      icon={
                        <HugeiconsIcon
                          icon={Add01Icon}
                          size={14}
                          strokeWidth={2.2}
                        />
                      }
                      className="cursor-pointer h-8 px-2.5 text-xs font-semibold shrink-0"
                    >
                      Add
                    </Button>
                  </Tooltip>
                </form>

                <div className="flex-1 min-h-0 overflow-y-auto p-3.5 flex flex-col gap-1.5">
                  {stickyBindings.workflows.length === 0 ? (
                    <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-10">
                      <p className="text-sm font-medium text-white">
                        No workflow sticky keys yet
                      </p>
                      <p className="text-xs text-white/55 mt-1 max-w-[260px]">
                        Workflows 1–10 use Ctrl+Alt+1–0 directly. Assign custom
                        numbers above to trigger any workflow silently.
                      </p>
                    </div>
                  ) : (
                    stickyBindings.workflows.map((binding) => {
                      const wf = workflows.find(
                        (w) => w.id === binding.targetId,
                      );
                      const wfLabel = wf
                        ? wf.name || "Untitled"
                        : "Missing workflow";

                      return (
                        <div
                          key={binding.id}
                          className="flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 border border-white/10 bg-white/[0.03] hover:bg-white/[0.05] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <kbd className="font-mono text-xs tabular-nums text-white bg-white/10 px-2 py-0.5 rounded shrink-0">
                              Ctrl+Alt → {binding.code}
                            </kbd>
                            <span
                              className={`text-sm truncate ${
                                wf
                                  ? "text-white/90 font-medium"
                                  : "text-white/40 italic"
                              }`}
                            >
                              {wfLabel}
                            </span>
                          </div>

                          <Tooltip content="Remove binding">
                            <button
                              type="button"
                              onClick={() =>
                                onRemoveStickyBinding("workflows", binding.id)
                              }
                              aria-label={`Remove sticky key ${binding.code}`}
                              className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-white/55 hover:text-red-300 hover:bg-red-500/15 transition-colors cursor-pointer shrink-0"
                            >
                              <HugeiconsIcon
                                icon={Delete02Icon}
                                size={15}
                                strokeWidth={1.8}
                              />
                            </button>
                          </Tooltip>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            </div>
          </>
        )}
      </Glass>
    </div>
  );
}
