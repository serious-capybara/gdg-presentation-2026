import { useEffect, useRef } from "react";

/**
 * Extracts a single digit character ("0"–"9") from a KeyboardEvent
 * (supporting both top-row Digit0–Digit9 and Numpad0–Numpad9).
 */
export function keyToDigitChar(e: KeyboardEvent): string | null {
  if (e.code.startsWith("Digit") || e.code.startsWith("Numpad")) {
    const ch = e.code.slice(-1);
    if (/^[0-9]$/.test(ch)) return ch;
  }
  if (/^[0-9]$/.test(e.key)) return e.key;
  return null;
}

/**
 * Maps direct shortcut keys `1`–`9` and `0` to 0-based indices `0`–`9` (items 1–10 only):
 * `1 -> 0`, `2 -> 1`, ..., `9 -> 8`, `0 -> 9`.
 */
export function keyToShortcutIndex(e: KeyboardEvent): number | null {
  const digit = keyToDigitChar(e);
  if (digit === null) return null;
  if (digit === "0") return 9;
  return Number(digit) - 1;
}

/**
 * Formats a 0-based index (0–9) as its direct shortcut key (`1`–`9`, `0` for 10th).
 * Returns `null` for indices >= 10 (controlled via sticky number bindings).
 */
export function indexToShortcutKey(index: number): string | null {
  if (index < 0 || index > 9) return null;
  if (index === 9) return "0";
  return String(index + 1);
}

export interface ResolvedStickyTarget {
  code: string;
  index: number;
}

interface UseKeyboardNavOptions {
  next: () => void;
  prev: () => void;
  onJumpSlide?: (index: number) => void;
  onJumpWorkflow?: (index: number) => void;
  slideStickyTargets?: ResolvedStickyTarget[];
  workflowStickyTargets?: ResolvedStickyTarget[];
  stickyTimeoutMs?: number;
}

type StickyMode = "slide" | "workflow";

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

/**
 * Binds global presenter keyboard shortcuts (active in both normal and fullscreen modes):
 * - **ArrowRight / ArrowLeft**: next / previous slide
 * - **Ctrl + Shift + [1–9, 0]**: jump directly to slides 1–10
 * - **Ctrl + Alt + [1–9, 0]**: switch & run workflows 1–10
 * - **Sticky Ctrl + Shift (release) → number within 5s**: silent background slide jump (custom sticky bindings)
 * - **Sticky Ctrl + Alt (release) → number within 5s**: silent background workflow switch (custom sticky bindings)
 */
export function useKeyboardNav(
  nextOrOptions: (() => void) | UseKeyboardNavOptions,
  prevArg?: () => void,
): void {
  const next =
    typeof nextOrOptions === "function" ? nextOrOptions : nextOrOptions.next;
  const prev =
    typeof nextOrOptions === "function" ? prevArg! : nextOrOptions.prev;
  const onJumpSlide =
    typeof nextOrOptions === "function" ? undefined : nextOrOptions.onJumpSlide;
  const onJumpWorkflow =
    typeof nextOrOptions === "function"
      ? undefined
      : nextOrOptions.onJumpWorkflow;
  const slideStickyTargets =
    typeof nextOrOptions === "function"
      ? undefined
      : nextOrOptions.slideStickyTargets;
  const workflowStickyTargets =
    typeof nextOrOptions === "function"
      ? undefined
      : nextOrOptions.workflowStickyTargets;
  const stickyTimeoutMs =
    typeof nextOrOptions === "function"
      ? 5000
      : (nextOrOptions.stickyTimeoutMs ?? 5000);

  const slideTargetsRef = useRef<ResolvedStickyTarget[]>([]);
  const workflowTargetsRef = useRef<ResolvedStickyTarget[]>([]);

  useEffect(() => {
    slideTargetsRef.current = slideStickyTargets ?? [];
    workflowTargetsRef.current = workflowStickyTargets ?? [];
  }, [slideStickyTargets, workflowStickyTargets]);

  useEffect(() => {
    let pendingCombo: StickyMode | null = null;
    let comboInvalidated = false;

    let activeSticky: {
      mode: StickyMode;
      buffer: string;
      expiresAt: number;
    } | null = null;
    let expireTimer: number | null = null;
    let disambiguateTimer: number | null = null;

    const clearSticky = () => {
      activeSticky = null;
      if (expireTimer !== null) {
        window.clearTimeout(expireTimer);
        expireTimer = null;
      }
      if (disambiguateTimer !== null) {
        window.clearTimeout(disambiguateTimer);
        disambiguateTimer = null;
      }
    };

    const armSticky = (mode: StickyMode) => {
      clearSticky();
      activeSticky = {
        mode,
        buffer: "",
        expiresAt: Date.now() + stickyTimeoutMs,
      };
      expireTimer = window.setTimeout(() => {
        clearSticky();
      }, stickyTimeoutMs);
    };

    const executeTarget = (mode: StickyMode, index: number) => {
      if (mode === "slide") {
        onJumpSlide?.(index);
      } else {
        onJumpWorkflow?.(index);
      }
    };

    const resolveStickyBuffer = (
      mode: StickyMode,
      buffer: string,
      allowNumericFallback: boolean,
    ): boolean => {
      const list =
        mode === "slide" ? slideTargetsRef.current : workflowTargetsRef.current;
      const match = list.find((item) => item.code === buffer);
      if (match) {
        clearSticky();
        executeTarget(mode, match.index);
        return true;
      }
      if (allowNumericFallback && /^\d+$/.test(buffer)) {
        const num = Number(buffer);
        if (Number.isInteger(num) && num >= 1) {
          clearSticky();
          executeTarget(mode, num - 1);
          return true;
        }
      }
      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      // 1. Track pure modifier combo press (Ctrl+Shift or Ctrl+Alt) for sticky activation
      const isModifierKey =
        e.key === "Control" ||
        e.key === "Shift" ||
        e.key === "Alt" ||
        e.key === "Meta";

      if (isModifierKey) {
        if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey) {
          if (!comboInvalidated) pendingCombo = "slide";
        } else if (e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey) {
          if (!comboInvalidated) pendingCombo = "workflow";
        } else if (e.metaKey || (e.shiftKey && e.altKey)) {
          pendingCombo = null;
          comboInvalidated = true;
        }
        return;
      }

      // Any non-modifier key pressed while holding modifiers cancels pure sticky arming
      if (e.ctrlKey || e.altKey || e.metaKey) {
        pendingCombo = null;
        comboInvalidated = true;
      }

      // 2. Direct shortcuts: Ctrl + Shift + [1..9, 0] -> Slides 1–10 only
      if (e.ctrlKey && e.shiftKey && !e.altKey && !e.metaKey) {
        const idx = keyToShortcutIndex(e);
        if (idx !== null && onJumpSlide) {
          e.preventDefault();
          clearSticky();
          onJumpSlide(idx);
          return;
        }
      }

      // 3. Direct shortcuts: Ctrl + Alt + [1..9, 0] -> Workflows 1–10 only
      if (e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey) {
        const idx = keyToShortcutIndex(e);
        if (idx !== null && onJumpWorkflow) {
          e.preventDefault();
          clearSticky();
          onJumpWorkflow(idx);
          return;
        }
      }

      // 4. Silent background sticky key listening (5-second window, zero on-screen UI)
      if (activeSticky && !e.ctrlKey && !e.altKey && !e.metaKey) {
        if (Date.now() > activeSticky.expiresAt) {
          clearSticky();
        } else if (e.key === "Escape") {
          clearSticky();
          return;
        } else if (e.key === "Backspace") {
          if (activeSticky.buffer.length > 0) {
            e.preventDefault();
            activeSticky.buffer = activeSticky.buffer.slice(0, -1);
            if (disambiguateTimer !== null) {
              window.clearTimeout(disambiguateTimer);
              disambiguateTimer = null;
            }
          }
          return;
        } else if (e.key === "Enter") {
          if (activeSticky.buffer.length > 0) {
            e.preventDefault();
            const { mode, buffer } = activeSticky;
            if (!resolveStickyBuffer(mode, buffer, true)) {
              clearSticky();
            }
          }
          return;
        } else {
          const digit = keyToDigitChar(e);
          if (digit !== null) {
            e.preventDefault();
            activeSticky.buffer += digit;
            const { mode, buffer } = activeSticky;

            if (disambiguateTimer !== null) {
              window.clearTimeout(disambiguateTimer);
              disambiguateTimer = null;
            }

            const list =
              mode === "slide"
                ? slideTargetsRef.current
                : workflowTargetsRef.current;
            const exactMatch = list.find((item) => item.code === buffer);
            const hasLongerPrefix = list.some(
              (item) =>
                item.code.startsWith(buffer) &&
                item.code.length > buffer.length,
            );

            if (exactMatch && !hasLongerPrefix) {
              clearSticky();
              executeTarget(mode, exactMatch.index);
            } else if (exactMatch && hasLongerPrefix) {
              const remainingMs = Math.max(
                100,
                activeSticky.expiresAt - Date.now(),
              );
              disambiguateTimer = window.setTimeout(() => {
                disambiguateTimer = null;
                if (activeSticky && activeSticky.buffer === buffer) {
                  clearSticky();
                  executeTarget(mode, exactMatch.index);
                }
              }, Math.min(900, remainingMs));
            }
            return;
          } else {
            // Non-digit key cancels sticky listening cleanly
            clearSticky();
          }
        }
      }

      // 5. Standard ArrowRight / ArrowLeft slide navigation
      if (!e.ctrlKey && !e.altKey && !e.metaKey) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          next();
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          prev();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        e.key === "Control" ||
        e.key === "Shift" ||
        e.key === "Alt" ||
        e.key === "Meta"
      ) {
        const noMainModifiersHeld = !e.ctrlKey && !e.shiftKey && !e.altKey;
        if (pendingCombo !== null && !comboInvalidated) {
          // Arm as soon as either modifier of the combo is released cleanly
          const modeToArm = pendingCombo;
          pendingCombo = null;
          armSticky(modeToArm);
        }
        if (noMainModifiersHeld) {
          comboInvalidated = false;
        }
      }
    };

    const onBlur = () => {
      pendingCombo = null;
      comboInvalidated = false;
      clearSticky();
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);
    return () => {
      clearSticky();
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [next, prev, onJumpSlide, onJumpWorkflow, stickyTimeoutMs]);
}
