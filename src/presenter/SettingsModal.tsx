import { useState, useEffect } from "react";
import { Button, Glass, Input } from "glisse";
import {
  CheckboxCheckedIcon,
  CheckboxIcon,
  CloseIcon,
  DownloadIcon,
  PlusIcon,
  TrashIcon,
} from "@coolicons/react/line";
import { indexToShortcutKey } from "./useKeyboardNav";
import type { Slide, WorkflowPreset, WorkflowRule } from "./types";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onOpenExport: () => void;
  slides: Slide[];
  workflows: WorkflowPreset[];
  activeWorkflowId: string;
  rules: WorkflowRule[];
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
  onRemoveRule: (id: string) => void;
}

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
    return `Slides ${first} – ${last}`;
  }

  return `Slides ${indices.map((i) => slides[i]?.title ?? `${i + 1}`).join(", ")}`;
}

export function SettingsModal({
  open,
  onClose,
  onOpenExport,
  slides,
  workflows,
  activeWorkflowId,
  rules,
  onAddWorkflow,
  onRenameWorkflow,
  onRemoveWorkflow,
  onSelectWorkflow,
  onAddRule,
  onUpdateRule,
  onRemoveRule,
}: SettingsModalProps) {
  const [rawSelected, setSelected] = useState<number[]>([]);
  const selected = rawSelected.filter((i) => i < slides.length);
  const activeWorkflow =
    workflows.find((w) => w.id === activeWorkflowId) ?? workflows[0];

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const allSelected = slides.length > 0 && selected.length === slides.length;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/30 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Presentation settings"
      onClick={onClose}
    >
      <Glass
        className="w-[900px] max-w-[92vw] h-[600px] max-h-[84vh] rounded-3xl p-6 flex flex-col gap-4 overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,0.5)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 shrink-0">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-white">
              Presentation Settings
            </h2>
            <p className="text-xs text-white/65 mt-0.5">
              Configure multiple automation workflows and slide jump shortcuts.
            </p>
          </div>
          <Button
            variant="glass"
            icon={<CloseIcon width={18} height={18} aria-hidden="true" />}
            onClick={onClose}
            aria-label="Close settings window"
            title="Close (Esc)"
            className="cursor-pointer shrink-0"
          />
        </div>

        {/* Workflow Presets Strip */}
        <Glass className="rounded-2xl px-3 py-2 flex items-center gap-2 shrink-0 overflow-x-auto">
          <div className="flex items-center gap-1.5 flex-1 min-w-0 overflow-x-auto">
            {workflows.map((wf, idx) => {
              const isSelected = wf.id === activeWorkflowId;
              const shortcut = `Ctrl+Alt+${indexToShortcutKey(idx)}`;
              return (
                <div key={wf.id} className="inline-flex items-center gap-1 shrink-0">
                  <Button
                    variant={isSelected ? "filled" : "glass"}
                    onClick={() => onSelectWorkflow(wf.id)}
                    title={`Switch to ${wf.name} (${shortcut})`}
                    className="cursor-pointer text-xs h-8 px-3"
                  >
                    <span className="truncate max-w-[130px]">{wf.name}</span>
                    <span className="ml-1.5 opacity-65 text-[10px] font-mono">
                      {shortcut}
                    </span>
                  </Button>
                  {workflows.length > 1 && isSelected && (
                    <Button
                      variant="glass"
                      destructive
                      icon={
                        <TrashIcon width={14} height={14} aria-hidden="true" />
                      }
                      onClick={() => onRemoveWorkflow(wf.id)}
                      aria-label={`Delete ${wf.name}`}
                      title={`Delete ${wf.name}`}
                      className="cursor-pointer h-8 w-8 p-0"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <Button
            variant="glass"
            icon={<PlusIcon width={15} height={15} aria-hidden="true" />}
            onClick={onAddWorkflow}
            aria-label="New automation workflow"
            title="Add new automation"
            className="cursor-pointer shrink-0 text-xs h-8 px-3"
          >
            New
          </Button>
        </Glass>

        {/* Main 2-column fixed-height workspace */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-0 overflow-hidden">
          {/* Left: Slides & Jump Shortcuts */}
          <Glass className="rounded-2xl p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2">
                <Button
                  variant="glass"
                  icon={
                    allSelected ? (
                      <CheckboxCheckedIcon
                        width={18}
                        height={18}
                        aria-hidden="true"
                      />
                    ) : (
                      <CheckboxIcon
                        width={18}
                        height={18}
                        aria-hidden="true"
                      />
                    )
                  }
                  onClick={toggleSelectAll}
                  disabled={slides.length === 0}
                  aria-label={
                    allSelected ? "Deselect all slides" : "Select all slides"
                  }
                  title="Select all slides"
                  className="cursor-pointer"
                />
                <span className="text-sm font-medium text-white">
                  Slides ({slides.length})
                </span>
              </div>

              <Button
                variant={selected.length > 0 ? "filled" : "glass"}
                icon={<PlusIcon width={18} height={18} aria-hidden="true" />}
                onClick={handleAddSelected}
                disabled={selected.length === 0}
                aria-label="Add selected slides to workflow"
                title="Add selected slides as a batch loop"
                className="cursor-pointer"
              >
                {selected.length > 0 ? `Add (${selected.length})` : undefined}
              </Button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2 pr-1">
              {slides.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-10">
                  <p className="text-base font-medium text-white">
                    Slides are empty
                  </p>
                  <p className="text-sm text-white/60 mt-1">
                    Add pages inside <code className="text-xs">src/pages/</code>{" "}
                    to build your workflow.
                  </p>
                </div>
              ) : (
                slides.map((slide, index) => {
                  const isChecked = selected.includes(index);
                  const label = slide.title ?? String(index + 1);
                  const jumpKey = `Ctrl+Shift+${indexToShortcutKey(index)}`;

                  return (
                    <div
                      key={slide.id ?? index}
                      className="flex items-center justify-between gap-2.5 rounded-xl px-3 py-2 border border-white/10 bg-white/5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Button
                          variant={isChecked ? "filled" : "glass"}
                          icon={
                            isChecked ? (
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
                            )
                          }
                          onClick={() => toggleSlideSelection(index)}
                          aria-label={`Select slide ${label}`}
                          className="cursor-pointer shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">
                            {label}
                          </p>
                          <p className="text-[11px] font-mono text-white/50">
                            {jumpKey}
                          </p>
                        </div>
                      </div>

                      <Button
                        variant="glass"
                        icon={
                          <PlusIcon width={16} height={16} aria-hidden="true" />
                        }
                        onClick={() =>
                          onAddRule([index], slide.defaultDuration ?? 3, 1)
                        }
                        aria-label={`Add slide ${label} to workflow`}
                        title={`Add slide ${label}`}
                        className="cursor-pointer shrink-0"
                      />
                    </div>
                  );
                })
              )}
            </div>
          </Glass>

          {/* Right: Active Workflow Queue */}
          <Glass className="rounded-2xl p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10 shrink-0">
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <Input
                  value={activeWorkflow?.name ?? ""}
                  onValueChange={(val) => {
                    if (activeWorkflow) onRenameWorkflow(activeWorkflow.id, val);
                  }}
                  aria-label="Automation name"
                  className="text-sm font-medium h-8"
                />
              </div>
              <Button
                variant="glass"
                icon={<DownloadIcon width={18} height={18} aria-hidden="true" />}
                onClick={() => {
                  onClose();
                  onOpenExport();
                }}
                aria-label="Export automation to MP4"
                title="Export to MP4"
                className="cursor-pointer shrink-0"
              />
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2.5 pr-1">
              {rules.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-10">
                  <p className="text-base font-medium text-white">
                    No loop added
                  </p>
                  <p className="text-sm text-white/60 mt-1">
                    Click <strong className="font-medium text-white">+</strong>{" "}
                    next to a slide on the left to add it to{" "}
                    <span className="text-white/90">{activeWorkflow?.name}</span>.
                  </p>
                </div>
              ) : (
                rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-2.5 rounded-xl p-3 border border-white/10 bg-white/5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">
                          {formatSlideRange(rule.slideIndices, slides)}
                        </p>
                        <p className="text-xs text-white/55">
                          {rule.slideIndices.length > 1
                            ? `Batch loop · ${rule.slideIndices.length} slides`
                            : "Single slide"}
                        </p>
                      </div>

                      <Button
                        variant="glass"
                        destructive
                        icon={
                          <TrashIcon
                            width={16}
                            height={16}
                            aria-hidden="true"
                          />
                        }
                        onClick={() => onRemoveRule(rule.id)}
                        aria-label="Remove automation rule"
                        title="Remove"
                        className="cursor-pointer shrink-0"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <label className="flex flex-col gap-1 text-xs text-white/70">
                        <span>Delay (sec)</span>
                        <Input
                          type="number"
                          min={1}
                          value={String(rule.durationSec)}
                          onValueChange={(val) =>
                            onUpdateRule(rule.id, {
                              durationSec: Math.max(1, Number(val) || 3),
                            })
                          }
                          aria-label="Seconds per slide"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs text-white/70">
                        <span>Loops</span>
                        <Input
                          type="number"
                          min={1}
                          value={String(rule.repeat)}
                          onValueChange={(val) =>
                            onUpdateRule(rule.id, {
                              repeat: Math.max(
                                1,
                                Math.floor(Number(val) || 1),
                              ),
                            })
                          }
                          aria-label="Number of loops"
                        />
                      </label>
                    </div>
                  </div>
                ))
              )}
            </div>
          </Glass>
        </div>

        {/* Footer keyboard shortcuts legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px] text-white/60 shrink-0">
          <span>
            <strong className="text-white/85 font-mono">← / →</strong>{" "}
            Prev / Next
          </span>
          <span>
            <strong className="text-white/85 font-mono">
              Ctrl+Shift+0–Z
            </strong>{" "}
            Jump to Slide
          </span>
          <span>
            <strong className="text-white/85 font-mono">
              Ctrl+Alt+0–Z
            </strong>{" "}
            Switch &amp; Run Automation
          </span>
          <span>
            <strong className="text-white/85 font-mono">Esc</strong> Close
          </span>
        </div>
      </Glass>
    </div>
  );
}
