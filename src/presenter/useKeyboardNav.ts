import { useEffect } from "react";

/**
 * Maps `0-9` and `A-Z` (from `KeyboardEvent.code` or `KeyboardEvent.key`)
 * to a 0-based index: `0 -> 0`, `1 -> 1`, ..., `9 -> 9`, `A -> 10`, ..., `Z -> 35`.
 */
export function keyToShortcutIndex(e: KeyboardEvent): number | null {
  if (e.code.startsWith("Digit") || e.code.startsWith("Numpad")) {
    const ch = e.code.slice(-1);
    const num = Number(ch);
    if (Number.isInteger(num) && num >= 0 && num <= 9) return num;
  }
  if (e.code.startsWith("Key") && e.code.length === 4) {
    const code = e.code.charCodeAt(3);
    if (code >= 65 && code <= 90) return 10 + (code - 65);
  }
  const upper = e.key.toUpperCase();
  if (/^[0-9]$/.test(upper)) return Number(upper);
  if (/^[A-Z]$/.test(upper)) return 10 + (upper.charCodeAt(0) - 65);
  return null;
}

/** Formats a 0-based index as its shortcut key (`0`-`9`, `A`-`Z`). */
export function indexToShortcutKey(index: number): string {
  if (index < 10) return String(index);
  return String.fromCharCode(65 + Math.min(25, index - 10));
}

interface UseKeyboardNavOptions {
  next: () => void;
  prev: () => void;
  onJumpSlide?: (index: number) => void;
  onJumpWorkflow?: (index: number) => void;
}

/**
 * Binds global presenter keyboard shortcuts (active in both normal and fullscreen modes):
 * - **ArrowRight / ArrowLeft**: next / previous slide
 * - **Ctrl + Shift + [0-9A-Z]**: jump directly to a slide
 * - **Ctrl + Alt + [0-9A-Z]**: switch & run an automation workflow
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

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && !e.altKey) {
        const idx = keyToShortcutIndex(e);
        if (idx !== null && onJumpSlide) {
          e.preventDefault();
          onJumpSlide(idx);
          return;
        }
      }

      if (e.ctrlKey && e.altKey && !e.shiftKey) {
        const idx = keyToShortcutIndex(e);
        if (idx !== null && onJumpWorkflow) {
          e.preventDefault();
          onJumpWorkflow(idx);
          return;
        }
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    };

    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [next, prev, onJumpSlide, onJumpWorkflow]);
}
