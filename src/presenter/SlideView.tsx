import type { CSSProperties, ReactNode } from "react";
import GradientWaves from "../components/GradientWaves/GradientWaves";
import {
  SharedBackdropContext,
  SlideRefreshContext,
} from "./slideRefreshContext";
import type { AspectRatioMode, Slide } from "./types";

interface SlideViewProps {
  slides: Slide[];
  current: number;
  refreshKey?: number;
  aspectRatio?: AspectRatioMode;
  emptyContent?: ReactNode;
  className?: string;
}

const STAGE_SIZE_STYLES: Record<AspectRatioMode, CSSProperties> = {
  auto: {
    position: "absolute",
    inset: 0,
    width: "100%",
    height: "100%",
    containerType: "size",
  },
  "16:9": {
    width: "min(100vw, calc(100vh * 16 / 9))",
    height: "min(100vh, calc(100vw * 9 / 16))",
    containerType: "size",
  },
  "4:3": {
    width: "min(100vw, calc(100vh * 4 / 3))",
    height: "min(100vh, calc(100vw * 3 / 4))",
    containerType: "size",
  },
  "9:16": {
    width: "min(100vw, calc(100vh * 9 / 16))",
    height: "min(100vh, calc(100vw * 16 / 9))",
    containerType: "size",
  },
  "3:4": {
    width: "min(100vw, calc(100vh * 3 / 4))",
    height: "min(100vh, calc(100vw * 4 / 3))",
    containerType: "size",
  },
};

export function SlideView({
  slides,
  current,
  refreshKey = 0,
  aspectRatio = "auto",
  emptyContent,
  className = "",
}: SlideViewProps) {
  const slide = slides[current];

  const fallbackEmpty = emptyContent ?? (
    <div className="flex items-center justify-center w-full h-full select-none">
      <p className="text-[var(--text)] text-lg tracking-tight">No slides yet.</p>
    </div>
  );

  return (
    <SharedBackdropContext.Provider value={true}>
      <SlideRefreshContext.Provider value={refreshKey}>
        <div
          className={`relative w-full h-full flex items-center justify-center ${
            aspectRatio !== "auto" ? "bg-black" : ""
          }`}
        >
          <div
            style={STAGE_SIZE_STYLES[aspectRatio]}
            className={`relative overflow-hidden bg-[#060a14] ${className}`}
          >
            {/* Persistent WebGL2 backdrop shared across all live slides */}
            <div className="absolute inset-0">
              <GradientWaves
                horizonColor="#1A73E8"
                waveColor="#34A853"
                crestColor="#F4B400"
                backgroundColor="#060a14"
                speed={0.25}
                amplitude={2.5}
                relief={1}
                lightAngle={120}
                brightness={0.62}
                sheen={0.2}
                mouseInteraction
                swellOnClick
                className="w-full h-full"
              />
            </div>

            <div
              key={slide ? (slide.id ?? current) : "empty"}
              className="relative z-10 w-full h-full"
            >
              {slide ? slide.content : fallbackEmpty}
            </div>
          </div>
        </div>
      </SlideRefreshContext.Provider>
    </SharedBackdropContext.Provider>
  );
}
