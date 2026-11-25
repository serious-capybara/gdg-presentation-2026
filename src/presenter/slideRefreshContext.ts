import { createContext, useContext } from "react";

export const SlideRefreshContext = createContext(0);

/** Increments when the current slide is refreshed (e.g. automation loop or fullscreen). */
export function useSlideRefreshKey(): number {
  return useContext(SlideRefreshContext);
}
