import { useState, useCallback } from "react";
import type {
  AspectRatioMode,
  UsePresenterOptions,
  UsePresenterReturn,
} from "./types";

/**
 * Core hook that manages presentation navigation state.
 */
export function usePresenter({
  total,
  startIndex = 0,
  loop: initialLoop = false,
}: UsePresenterOptions): UsePresenterReturn {
  const [current, setCurrent] = useState(startIndex);
  const [refreshKey, setRefreshKey] = useState(0);
  const [loop, setLoop] = useState(initialLoop);
  const [aspectRatio, setAspectRatio] = useState<AspectRatioMode>("auto");

  const clamp = useCallback(
    (n: number) => {
      if (total === 0) return 0;
      if (loop) return ((n % total) + total) % total;
      return Math.max(0, Math.min(n, total - 1));
    },
    [total, loop],
  );

  const next = useCallback(() => setCurrent((i) => clamp(i + 1)), [clamp]);

  const prev = useCallback(() => setCurrent((i) => clamp(i - 1)), [clamp]);

  const goTo = useCallback(
    (index: number, forceRefresh = false) => {
      setCurrent(clamp(index));
      if (forceRefresh) {
        setRefreshKey((k) => k + 1);
      }
    },
    [clamp],
  );

  const toggleLoop = useCallback(() => setLoop((v) => !v), []);

  return {
    current,
    refreshKey,
    next,
    prev,
    goTo,
    loop,
    toggleLoop,
    aspectRatio,
    setAspectRatio,
    isFirst: !loop && current === 0,
    isLast: !loop && current >= Math.max(0, total - 1),
  };
}
