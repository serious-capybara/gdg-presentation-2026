import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { createPortal } from "react-dom";

interface TooltipProps {
  content: string;
  shortcut?: string;
  side?: "top" | "bottom";
  className?: string;
  children: ReactNode;
}

export function Tooltip({
  content,
  shortcut,
  side = "top",
  className = "",
  children,
}: TooltipProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [coords, setCoords] = useState<{
    x: number;
    y: number;
    placement: "top" | "bottom";
  } | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const show = useCallback(() => {
    clearTimer();
    timerRef.current = window.setTimeout(() => {
      const el = triggerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const useBottom = side === "bottom" || rect.top < 48;
      setCoords({
        x: Math.max(16, Math.min(window.innerWidth - 16, rect.left + rect.width / 2)),
        y: useBottom ? rect.bottom + 8 : rect.top - 8,
        placement: useBottom ? "bottom" : "top",
      });
    }, 140);
  }, [clearTimer, side]);

  const hide = useCallback(() => {
    clearTimer();
    setCoords(null);
  }, [clearTimer]);

  useEffect(() => clearTimer, [clearTimer]);

  return (
    <>
      <span
        ref={triggerRef}
        className={`inline-flex items-center ${className}`}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onPointerDown={hide}
      >
        {children}
      </span>

      {coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: "fixed",
              left: coords.x,
              top: coords.y,
              transform:
                coords.placement === "top"
                  ? "translate(-50%, -100%)"
                  : "translate(-50%, 0)",
              zIndex: 9999,
            }}
            className="pointer-events-none select-none px-2.5 py-1.5 rounded-lg bg-[#0c111d]/95 border border-white/15 shadow-[0_8px_24px_rgba(0,0,0,0.55)] backdrop-blur-md flex items-center gap-2 whitespace-nowrap text-[11px] font-medium text-white/95"
          >
            <span>{content}</span>
            {shortcut && (
              <kbd className="font-mono text-[10px] text-white/60 bg-white/10 px-1.5 py-0.5 rounded">
                {shortcut}
              </kbd>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
