import type { ComponentType } from "react";
import type { DisplayTarget, Slide } from "./types";

interface PageModule {
  default: ComponentType;
  title?: string;
  defaultDuration?: number;
}

export interface SlideEntry {
  id: string;
  title: string;
  defaultDuration?: number;
  Component: ComponentType;
}

function buildSlideEntries(
  modules: Record<string, PageModule>,
  prefix: DisplayTarget,
): SlideEntry[] {
  const matcher = new RegExp(`/pages/${prefix}/([^/]+?)(?:/index)?\\.tsx$`);
  return Object.entries(modules)
    .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
    .map(([path, mod], index) => {
      const folderMatch = path.match(matcher);
      return {
        id: `${prefix}-${folderMatch?.[1] ?? String(index + 1)}`,
        title: mod.title ?? folderMatch?.[1] ?? String(index + 1),
        defaultDuration: mod.defaultDuration,
        Component: mod.default,
      };
    });
}

function toSlides(entries: SlideEntry[]): Slide[] {
  return entries.map(({ id, title, defaultDuration, Component }) => ({
    id,
    title,
    defaultDuration,
    content: <Component />,
  }));
}

// Auto-discover landscape slides from src/pages/landscape/<n>/index.tsx or src/pages/landscape/<n>.tsx
const landscapeModules = import.meta.glob<PageModule>(
  ["../pages/landscape/*/index.tsx", "../pages/landscape/*.tsx"],
  { eager: true },
);

// Auto-discover portrait slides from src/pages/portrait/<n>/index.tsx or src/pages/portrait/<n>.tsx
const portraitModules = import.meta.glob<PageModule>(
  ["../pages/portrait/*/index.tsx", "../pages/portrait/*.tsx"],
  { eager: true },
);

export const slideEntriesByDisplay: Record<DisplayTarget, SlideEntry[]> = {
  landscape: buildSlideEntries(landscapeModules, "landscape"),
  portrait: buildSlideEntries(portraitModules, "portrait"),
};

export const slidesByDisplay: Record<DisplayTarget, Slide[]> = {
  landscape: toSlides(slideEntriesByDisplay.landscape),
  portrait: toSlides(slideEntriesByDisplay.portrait),
};

export const slideEntries: SlideEntry[] = slideEntriesByDisplay.landscape;
export const slides: Slide[] = slidesByDisplay.landscape;
