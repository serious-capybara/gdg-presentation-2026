import { useState } from "react";
import "glisse/styles.css";
import {
  usePresenter,
  PresenterControls,
  SlideView,
} from "./presenter";
import { slides } from "./presenter/slides";

const emptyCanvas = (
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

export default function App() {
  const presenter = usePresenter({ total: slides.length });
  const [isExporting, setIsExporting] = useState(false);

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
              slides={slides}
              current={presenter.current}
              refreshKey={presenter.refreshKey}
              aspectRatio={presenter.aspectRatio}
              emptyContent={emptyCanvas}
            />
          )}
        </div>

        <PresenterControls
          presenter={presenter}
          slides={slides}
          onExportBusyChange={setIsExporting}
          className="fixed bottom-8 right-8 z-50"
        />
      </div>
    </div>
  );
}
