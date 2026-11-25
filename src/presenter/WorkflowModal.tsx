import { useState, useEffect } from "react";
import { Button, Glass, Input } from "glisse";
import {
  CheckboxCheckedIcon,
  CheckboxIcon,
  CloseIcon,
  PlusIcon,
  TrashIcon,
} from "@coolicons/react/line";
import type { Slide, WorkflowRule } from "./types";

interface WorkflowModalProps {
  open: boolean;
  onClose: () => void;
  slides: Slide[];
  rules: WorkflowRule[];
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

export function WorkflowModal({
  open,
  onClose,
  slides,
  rules,
  onAddRule,
  onUpdateRule,
  onRemoveRule,
}: WorkflowModalProps) {
  const [rawSelected, setSelected] = useState<number[]>([]);
  const selected = rawSelected.filter((i) => i < slides.length);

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
      className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-black/25 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Workflow automation"
      onClick={onClose}
    >
      <Glass
        className="w-full max-w-4xl rounded-3xl p-6 sm:p-7 flex flex-col gap-5 max-h-[82vh] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold tracking-tight text-[var(--text-h)]">
              Workflow Automation
            </h2>
            <p className="text-sm text-[var(--text)] mt-0.5">
              Select slides on the left and configure their loop timing on the
              right.
            </p>
          </div>
          <Button
            variant="glass"
            icon={<CloseIcon width={18} height={18} aria-hidden="true" />}
            onClick={onClose}
            aria-label="Close workflow window"
            title="Close (Esc)"
            className="cursor-pointer"
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 min-h-[300px] flex-1 overflow-hidden">
          {/* Available slides & batch selector */}
          <Glass className="rounded-2xl p-4 flex flex-col gap-3 overflow-hidden">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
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
                  title="Select multiple slides"
                  className="cursor-pointer"
                />
                <span className="text-sm font-medium text-[var(--text-h)]">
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

            <div className="flex-1 overflow-y-auto flex flex-col gap-2 pr-1">
              {slides.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-10">
                  <p className="text-base font-medium text-[var(--text-h)]">
                    Slides are empty
                  </p>
                  <p className="text-sm text-[var(--text)] mt-1">
                    Add pages inside <code className="text-xs">src/pages/</code>{" "}
                    to build your workflow.
                  </p>
                </div>
              ) : (
                slides.map((slide, index) => {
                  const isChecked = selected.includes(index);
                  const label = slide.title ?? String(index + 1);

                  return (
                    <div
                      key={slide.id ?? index}
                      className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 border border-[var(--border)] bg-white/5"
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
                        <span className="text-sm font-medium text-[var(--text-h)] truncate">
                          {label}
                        </span>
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

          {/* Configured loop queue */}
          <Glass className="rounded-2xl p-4 flex flex-col gap-3 overflow-hidden">
            <div className="flex items-center justify-between pb-2 border-b border-[var(--border)]">
              <span className="text-sm font-medium text-[var(--text-h)]">
                Automation Queue ({rules.length})
              </span>
            </div>

            <div className="flex-1 overflow-y-auto flex flex-col gap-2.5 pr-1">
              {rules.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center px-4 py-10">
                  <p className="text-base font-medium text-[var(--text-h)]">
                    No loop added
                  </p>
                  <p className="text-sm text-[var(--text)] mt-1">
                    Click <strong className="font-medium">+</strong> next to a
                    slide or select a range to add it here.
                  </p>
                </div>
              ) : (
                rules.map((rule) => (
                  <div
                    key={rule.id}
                    className="flex flex-col gap-2.5 rounded-xl p-3 border border-[var(--border)] bg-white/5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text-h)] truncate">
                          {formatSlideRange(rule.slideIndices, slides)}
                        </p>
                        <p className="text-xs text-[var(--text)]">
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
                      <label className="flex flex-col gap-1 text-xs text-[var(--text)]">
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

                      <label className="flex flex-col gap-1 text-xs text-[var(--text)]">
                        <span>Loops</span>
                        <Input
                          type="number"
                          min={1}
                          value={String(rule.repeat)}
                          onValueChange={(val) =>
                            onUpdateRule(rule.id, {
                              repeat: Math.max(1, Math.floor(Number(val) || 1)),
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
      </Glass>
    </div>
  );
}
