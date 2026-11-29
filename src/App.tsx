import { useCallback, useMemo, useState } from "react";
import "glisse/styles.css";
import {
  usePresenter,
  PresenterControls,
  SlideView,
} from "./presenter";
import type { DisplayTarget } from "./presenter";
import { slidesByDisplay } from "./presenter/slides";

const emptyLandscapeCanvas = (
  <main className="flex flex-col items-center justify-center w-full h-full px-8 sm:px-16 md:px-24 select-none">
    <div className="max-w-5xl mx-auto text-center">
      <h1
        className="text-[clamp(2.25rem,5.2vw,4.75rem)] leading-[1.08] tracking-[-0.03em] text-[var(--text-h)]"
        style={{ fontWeight: 600, fontOpticalSizing: "auto" }}
      >
        A thousand-mile journey begins with a single step.
      </h1>
      <p className="mt-6 sm:mt-8 text-[clamp(1.25rem,2.4vw,2.125rem)] font-normal leading-[1.35] tracking-[-0.015em] text-[var(--text)]">
        Likewise, every great presentation starts with an empty canvas.
      </p>
    </div>
  </main>
);

const emptyPortraitCanvas = (
  <main className="flex flex-col items-center justify-center w-full h-full px-[8cqw] text-center select-none">
    <div className="flex flex-col items-center gap-[2cqh]">
      <span className="rounded-full bg-white/10 border border-white/15 px-[4cqw] py-[0.8cqh] text-[clamp(0.75rem,3.2cqw,1rem)] font-semibold uppercase tracking-[0.2em] text-white/80">
        Portrait Mode · 9:16 / 3:4
      </span>
      <h1
        className="text-[clamp(1.5rem,7.5cqw,3rem)] leading-[1.12] tracking-[-0.03em] text-white"
        style={{ fontWeight: 600, fontOpticalSizing: "auto" }}
      >
        Ready for Portrait Slides
      </h1>
      <p className="max-w-[78cqw] text-[clamp(0.85rem,3.6cqw,1.25rem)] font-normal leading-[1.45] text-white/70">
        Add your vertical slides inside{" "}
        <code className="text-white/90">src/pages/portrait/</code> and they will
        automatically appear here.
      </p>
    </div>
  </main>
);

export default function App() {
  const [displayTarget, setDisplayTarget] =
    useState<DisplayTarget>("landscape");
  const activeSlides = slidesByDisplay[displayTarget];
  const presenter = usePresenter({ total: activeSlides.length });
  const [isExporting, setIsExporting] = useState(false);

  const displayCounts = useMemo<Record<DisplayTarget, number>>(
    () => ({
      landscape: slidesByDisplay.landscape.length,
      portrait: slidesByDisplay.portrait.length,
    }),
    [],
  );

  const handleDisplayTargetChange = useCallback(
    (nextTarget: DisplayTarget) => {
      if (nextTarget === displayTarget) return;
      setDisplayTarget(nextTarget);
      presenter.goTo(0);
      if (nextTarget === "portrait") {
        if (presenter.aspectRatio !== "9:16" && presenter.aspectRatio !== "3:4") {
          presenter.setAspectRatio("9:16");
        }
      } else if (
        presenter.aspectRatio !== "16:9" &&
        presenter.aspectRatio !== "4:3"
      ) {
        presenter.setAspectRatio("auto");
      }
    },
    [displayTarget, presenter],
  );

  return (
    <div className="presentation-canvas relative w-full h-screen flex flex-col overflow-hidden">
      {/* Block mobile viewports */}
      <main className="flex md:hidden flex-col items-center justify-center w-full h-full px-8 text-center select-none">
        <h1
          className="text-3xl leading-tight tracking-[-0.03em] text-[var(--text-h)]"
          style={{ fontWeight: 600, fontOpticalSizing: "auto" }}
        >
          Please open this on a desktop or laptop.
        </h1>
        <p className="mt-4 text-base font-normal leading-relaxed tracking-[-0.015em] text-[var(--text)]">
          This presentation is designed for larger screens.
        </p>
      </main>

      {/* Desktop / laptop presentation */}
      <div className="hidden md:flex flex-1 min-h-0 w-full h-full flex-col">
        <div className="relative flex-1 min-h-0 w-full h-full bg-[#060a14]">
          {!isExporting && (
            <SlideView
              slides={activeSlides}
              current={presenter.current}
              refreshKey={presenter.refreshKey}
              aspectRatio={presenter.aspectRatio}
              emptyContent={
                displayTarget === "portrait"
                  ? emptyPortraitCanvas
                  : emptyLandscapeCanvas
              }
            />
          )}
        </div>

        <PresenterControls
          presenter={presenter}
          slides={activeSlides}
          displayTarget={displayTarget}
          displayCounts={displayCounts}
          onDisplayTargetChange={handleDisplayTargetChange}
          onExportBusyChange={setIsExporting}
          className="fixed bottom-8 right-8 z-50"
        />
      </div>
    </div>
  );
}
