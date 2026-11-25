import { useEffect } from "react";

/**
 * Binds **ArrowRight → next** and **ArrowLeft → prev** globally.
 *
 * The listeners are cleaned up automatically on unmount.
 */
export function useKeyboardNav(next: () => void, prev: () => void): void {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        next();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        prev();
      }
    };

    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [next, prev]);
}
