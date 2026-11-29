import { motion } from "motion/react";
import { useSharedBackdrop, useSlideRefreshKey } from "../../../presenter";
import GradientWaves from "../../../components/GradientWaves/GradientWaves";
import LogoLoop from "../../../components/LogoLoop/LogoLoop";
import devfestLogo from "../../../assets/devfest-2026-logo.png";

/* Sponsor logos */
import sponsorSymph from "../../../assets/sponsor/symph.png";
import sponsorGdgUsc from "../../../assets/sponsor/gdg-usc.png";
import sponsorGdgCitu from "../../../assets/sponsor/gdg-citu.png";
import sponsorGdgCtu from "../../../assets/sponsor/gdg-ctu.png";
import sponsorGdg from "../../../assets/sponsor/gdg.png";
import sponsorJetbrains from "../../../assets/sponsor/jetbrains.png";
import sponsorTeleperformance from "../../../assets/sponsor/teleperformance.png";
import sponsorZeroTenPart from "../../../assets/sponsor/zero-ten-part.png";
import sponsorPoweredByGoogle from "../../../assets/sponsor/powered-by-google-for-developers.png";

const SPONSOR_LOGOS = [
  { src: sponsorSymph, alt: "Symph", title: "Symph" },
  { src: sponsorGdgUsc, alt: "GDG USC", title: "GDG USC" },
  { src: sponsorGdgCitu, alt: "GDG CIT-U", title: "GDG CIT-U" },
  { src: sponsorGdgCtu, alt: "GDG CTU", title: "GDG CTU" },
  { src: sponsorGdg, alt: "GDG", title: "GDG" },
  { src: sponsorJetbrains, alt: "JetBrains", title: "JetBrains" },
  { src: sponsorTeleperformance, alt: "Teleperformance", title: "Teleperformance" },
  { src: sponsorZeroTenPart, alt: "Zero Ten Part", title: "Zero Ten Part" },
  {
    src: sponsorPoweredByGoogle,
    alt: "Powered by Google for Developers",
    title: "Powered by Google for Developers",
  },
];

export const title = "5";
export const defaultDuration = 10;

export default function Slide5() {
  const refreshKey = useSlideRefreshKey();
  const hasSharedBackdrop = useSharedBackdrop();

  return (
    <div
      className={`relative w-full h-full ${
        hasSharedBackdrop ? "bg-transparent" : "bg-[#060a14]"
      } overflow-hidden select-none`}
    >
      {/* Same GradientWaves background as Slides 1–4 (standalone/export mode) */}
      {!hasSharedBackdrop && (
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
      )}

      {/* Foreground content with 5% viewport safe margin */}
      <div
        key={refreshKey}
        className="pointer-events-none absolute inset-x-[5cqw] inset-y-[5cqh] z-10 flex flex-col items-center"
      >
        {/* Top header: understated DevFest eyebrow logo + 10cqh title */}
        <motion.div
          className="flex flex-col items-center text-center gap-[1.2cqh] shrink-0"
          initial={{ opacity: 0, y: -16, filter: "blur(8px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        >
          <img
            src={devfestLogo}
            alt="DevFest Cebu 2026"
            className="h-[6cqh] w-auto object-contain opacity-90 drop-shadow-[0_4px_14px_rgba(0,0,0,0.35)]"
            draggable={false}
          />
          <h1
            className="text-[10cqh] leading-[1.02] tracking-[-0.03em] text-white"
            style={{ fontWeight: 600, fontOpticalSizing: "auto" }}
          >
            Slide 5 Title
          </h1>
        </motion.div>

        {/* Center stage reserved for your scene content */}
        <div className="pointer-events-auto relative w-full flex-1 min-h-0 flex items-center justify-center" />

        {/* Sponsor logo loop at the bottom */}
        <motion.div
          className="pointer-events-auto w-full shrink-0 mt-auto"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1, delay: 0.5 }}
        >
          <LogoLoop
            logos={SPONSOR_LOGOS}
            speed={60}
            direction="left"
            logoHeight={32}
            gap={48}
            fadeOut
            fadeOutWidth={0.15}
            focus={0.3}
            muted={0.6}
            pauseOnHover={false}
            draggable={false}
            ariaLabel="Sponsors"
          />
        </motion.div>
      </div>
    </div>
  );
}
