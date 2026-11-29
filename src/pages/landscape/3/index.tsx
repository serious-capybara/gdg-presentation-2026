import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useSharedBackdrop, useSlideRefreshKey } from "../../../presenter";
import GradientWaves from "../../../components/GradientWaves/GradientWaves";
import LogoLoop from "../../../components/LogoLoop/LogoLoop";
import DepthCarousel from "../../../components/DepthCarousel/DepthCarousel";
import RefineFrame from "../../../components/RefineFrame/RefineFrame";
import type { RefineStatus } from "../../../components/RefineFrame/RefineFrame";
import Grainient from "../../../components/Grainient/Grainient";
import StickerField from "../../../components/StickerField/StickerField";
import type { StickerZone } from "../../../components/StickerField/StickerField";
import devfestLogo from "../../../assets/devfest-2026-logo.png";

/* Speaker photos */
import speakerYaKyaw from "../../../assets/speaker/ya-kyaw.png";
import speakerRegalado from "../../../assets/speaker/regalado.png";
import speakerDeGuzman from "../../../assets/speaker/de-guzman.png";
import speakerMonserrat from "../../../assets/speaker/monserrat.png";
import speakerRobin from "../../../assets/speaker/mark-robin.png";
import speakerJames from "../../../assets/speaker/dorrel-james.png"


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

interface SpeakerItem {
  image: string;
  alt: string;
  name: string;
  position: string[];
  topic: string;
  colors: string[];
}

const SPEAKERS: SpeakerItem[] = [
  {
    image: speakerYaKyaw,
    alt: "Thu Ya Kyaw",
    name: "Thu Ya Kyaw",
    position: ["Google Developer Expert in Machine Learning"],
    topic: "Building Agents That Remember",
    colors: ["#070b14", "#0c1d3d", "#14499e", "#1A73E8", "#7cb5ff"],
  },
  {
    image: speakerRegalado,
    alt: "Ralph Regalado",
    name: "Ralph Regalado",
    position: ["Google Developer Expert in Machine Learning"],
    topic: "Building Agents That Remember",
    colors: ["#070b14", "#0b2416", "#186636", "#34A853", "#7ee39b"],
  },
  {
    image: speakerDeGuzman,
    alt: "Joshua de Guzman",
    name: "Joshua de Guzman",
    position: [
      "Senior Software Engineer at dub",
      "Google Developer Expert in Flutter & Dart",
    ],
    topic:
      "Build a Team of AI Agents with ADK and agents-cli, Ship It with Flutter and Antigravity",
    colors: ["#070b14", "#261a05", "#8a5c00", "#F4B400", "#ffe082"],
  },
  {
    image: speakerMonserrat,
    alt: "Toni-Jan Keith Monserrat",
    name: "Toni-Jan Keith Monserrat",
    position: [
      "Head of Architecture at The Attic AI",
      "Google Developer Expert in Cloud",
    ],
    topic:
      "The Harness Has the Hands - Building deterministic agents beyond the prompt",
    colors: ["#070b14", "#2b0c0a", "#99241b", "#EA4335", "#ff8a80"],
  },
  {
    image: speakerRobin,
    alt: "Mark Robin",
    name: "Mark Robin",
    position: ["Comminity Manager at GDG Cebu"],
    topic: "From Assist to Act: Building in the Agentic Era",
    colors: ["#070b14", "#261a05", "#8a5c00", "#F4B400", "#ffe082"],
  },
  {
    image: speakerJames,
    alt: "Dorrel james",
    name: "Dorrel James",
    position: ["Founder & Product Engineer at DorellWorks"],
    topic: "Beyond the Human Interface: WebMCP and the Future of Human–AI Collaboration",
    colors: ["#070b14", "#0c1d3d", "#14499e", "#1A73E8", "#7cb5ff"],
  },
];

const SPEAKER_DURATION_SEC = 6;

const STICKER_ZONES: StickerZone[] = [
  { xPct: 51, yPct: 24 },
  { xPct: 52, yPct: 79 },
  { xPct: 8, yPct: 12 },
  { xPct: 92, yPct: 12 },
  { xPct: 19, yPct: 11 },
  { xPct: 81, yPct: 11 },
];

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

export const title = "3 · Meet Our Speakers";
export const defaultDuration = SPEAKERS.length * SPEAKER_DURATION_SEC;

function SpeakerPortrait({
  speaker,
  isActive,
}: {
  speaker: SpeakerItem;
  isActive: boolean;
}) {
  const [status, setStatus] = useState<RefineStatus>(
    isActive ? "generating" : "complete",
  );

  useEffect(() => {
    if (!isActive) {
      const t = window.setTimeout(() => setStatus("complete"), 0);
      return () => window.clearTimeout(t);
    }

    const t0 = window.setTimeout(() => setStatus("generating"), 0);
    const t1 = window.setTimeout(() => setStatus("refining"), 350);
    const t2 = window.setTimeout(() => setStatus("complete"), 500);

    return () => {
      window.clearTimeout(t0);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [isActive]);

  const fallbackGradient = `radial-gradient(circle at 75% 22%, ${speaker.colors[4] ?? speaker.colors[3]}55 0%, transparent 52%), linear-gradient(145deg, ${speaker.colors.join(", ")})`;

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        className="absolute inset-0"
        style={{ background: fallbackGradient }}
      >
        {isActive && (
          <Grainient
            colors={speaker.colors}
            angle={55}
            flow={0.8}
            silk={0.35}
            grainAmount={0.08}
            interactive={false}
            clickSwirl={false}
          />
        )}
      </div>

      {!isActive ? (
        <img
          src={speaker.image}
          alt={speaker.alt}
          decoding="async"
          className="relative z-10 h-full w-full object-cover"
          draggable={false}
        />
      ) : (
        <RefineFrame
          key={`${speaker.name}-active`}
          status={status}
          aspectRatio="3 / 4"
          width="100%"
          radius={22}
          background="transparent"
          color="#f5f5f5"
          stageDuration={220}
          sweep
          showStatus={false}
          className="relative z-10 h-full w-full"
        >
          <img
            src={speaker.image}
            alt={speaker.alt}
            className="h-full w-full object-cover"
            draggable={false}
          />
        </RefineFrame>
      )}
    </div>
  );
}

export default function Slide3() {
  const refreshKey = useSlideRefreshKey();
  const hasSharedBackdrop = useSharedBackdrop();
  const [activeIndex, setActiveIndex] = useState(0);
  const activeSpeaker = SPEAKERS[activeIndex] ?? SPEAKERS[0];

  return (
    <div
      className={`relative w-full h-full ${
        hasSharedBackdrop ? "bg-transparent" : "bg-[#060a14]"
      } overflow-hidden select-none`}
    >
      {/* Same GradientWaves background as Slide 1 & 2, kept mounted across refreshes (standalone/export mode) */}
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
        {/* Top header: understated DevFest eyebrow logo + 10cqh Speakers */}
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
            Meet Our Speakers
          </h1>
        </motion.div>

        {/* Center stage: Speaker & Topic typography on the Left + 2x DepthCarousel on the Right */}
        <div className="pointer-events-auto relative w-full flex-1 min-h-0 flex items-center justify-between gap-[2.5cqw] px-[2cqw] py-[1cqh]">
          {/* Left: Talk title (8cqh), Speaker name & position below */}
          <div className="flex-1 min-w-0 flex items-center">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeSpeaker.name}
                initial={{ opacity: 0, y: 18, filter: "blur(6px)" }}
                animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                exit={{ opacity: 0, y: -14, filter: "blur(6px)" }}
                transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                className="w-full flex flex-col items-start gap-[2.2cqh]"
              >
                <h2 className="text-[8cqh] font-semibold tracking-tight leading-[1.06] text-white">
                  {activeSpeaker.topic}
                </h2>

                <div className="flex flex-col items-start gap-[0.4cqh]">
                  <p className="text-[2.4cqh] font-semibold tracking-tight text-white/95">
                    {activeSpeaker.name}
                  </p>
                  {activeSpeaker.position.map((line) => (
                    <p
                      key={line}
                      className="text-[2.2cqh] font-normal leading-[1.3] text-white/70"
                    >
                      {line}
                    </p>
                  ))}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Right: 2x larger DepthCarousel without bottom dots */}
          <div className="w-[34cqw] h-[62cqh] shrink-0">
            <DepthCarousel
              items={SPEAKERS}
              cardWidth={480}
              cardHeight={640}
              radius={22}
              depth={240}
              spread={95}
              tilt={22}
              tiltDirection="right"
              perspective={1250}
              visibleCards={3}
              falloff={0.22}
              blur={3}
              autoplay
              autoplayDelay={SPEAKER_DURATION_SEC * 1000}
              loop
              showControls={false}
              showIndicators={false}
              onChange={(idx) => setActiveIndex(idx)}
              renderCard={(speaker, _idx, isActive) => (
                <SpeakerPortrait speaker={speaker} isActive={isActive} />
              )}
            />
          </div>
        </div>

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

      {/* Dynamic stickers in available empty corners */}
      <StickerField
        key={`stickers-${refreshKey}`}
        zones={STICKER_ZONES}
        count={3}
        className="z-20"
      />
    </div>
  );
}
