import type { ComponentType } from "react";
import type { Slide } from "./types";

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

// Auto-discover slides from src/pages/<n>/index.tsx or src/pages/<n>.tsx
const pageModules = import.meta.glob<PageModule>(
  ["../pages/*/index.tsx", "../pages/*.tsx"],
  { eager: true },
);

export const slideEntries: SlideEntry[] = Object.entries(pageModules)
  .sort(([a], [b]) => a.localeCompare(b, undefined, { numeric: true }))
  .map(([path, mod], index) => {
    const folderMatch = path.match(/\/pages\/([^/]+?)(?:\/index)?\.tsx$/);
    return {
      id: folderMatch?.[1] ?? String(index + 1),
      title: mod.title ?? folderMatch?.[1] ?? String(index + 1),
      defaultDuration: mod.defaultDuration,
      Component: mod.default,
    };
  });

export const slides: Slide[] = slideEntries.map(
  ({ id, title, defaultDuration, Component }) => ({
    id,
    title,
    defaultDuration,
    content: <Component />,
  }),
);
