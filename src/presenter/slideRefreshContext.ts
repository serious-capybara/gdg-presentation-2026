import { createContext, useContext } from "react";

export const SlideRefreshContext = createContext(0);

/** Increments when the current slide is refreshed (e.g. automation loop or fullscreen). */
export function useSlideRefreshKey(): number {
  return useContext(SlideRefreshContext);
}

/** True when SlideView mounts a persistent shared GradientWaves backdrop behind slides. */
export const SharedBackdropContext = createContext(false);

export function useSharedBackdrop(): boolean {
  return useContext(SharedBackdropContext);
}
