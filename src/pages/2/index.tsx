import { useEffect, useState } from "react";
import { Glass } from "glisse";
import { AnimatePresence, motion } from "motion/react";
import { useSharedBackdrop, useSlideRefreshKey } from "../../presenter";
import GradientWaves from "../../components/GradientWaves/GradientWaves";
import LogoLoop from "../../components/LogoLoop/LogoLoop";
import StickerField from "../../components/StickerField/StickerField";
import type { StickerZone } from "../../components/StickerField/StickerField";
import devfestLogo from "../../assets/devfest-2026-logo.png";

/* Sponsor logos */
import sponsorSymph from "../../assets/sponsor/symph.png";
import sponsorGdgUsc from "../../assets/sponsor/gdg-usc.png";
import sponsorGdgCitu from "../../assets/sponsor/gdg-citu.png";
import sponsorGdgCtu from "../../assets/sponsor/gdg-ctu.png";
import sponsorGdg from "../../assets/sponsor/gdg.png";
import sponsorJetbrains from "../../assets/sponsor/jetbrains.png";
import sponsorTeleperformance from "../../assets/sponsor/teleperformance.png";
import sponsorZeroTenPart from "../../assets/sponsor/zero-ten-part.png";
import sponsorPoweredByGoogle from "../../assets/sponsor/powered-by-google-for-developers.png";

const SPONSOR_LOGOS = [
  { src: sponsorSymph, alt: "Symph", title: "Symph" },
  { src: sponsorGdgUsc, alt: "GDG USC", title: "GDG USC" },
  { src: sponsorGdgCitu, alt: "GDG CIT-U", title: "GDG CIT-U" },
  { src: sponsorGdgCtu, alt: "GDG CTU", title: "GDG CTU" },
  { src: sponsorGdg, alt: "GDG", title: "GDG" },
  { src: sponsorJetbrains, alt: "JetBrains", title: "JetBrains" },
  { src: sponsorTeleperformance, alt: "Teleperformance", title: "Teleperformance" },
  { src: sponsorZeroTenPart, alt: "Zero Ten Part", title: "Zero Ten Part" },
  { src: sponsorPoweredByGoogle, alt: "Powered by Google for Developers", title: "Powered by Google for Developers" },
];

interface AgendaItem {
  time: string;
  title: string;
  subtitle?: string;
}

const AGENDA_ITEMS: AgendaItem[] = [
  { time: "12:30 PM", title: "Registration" },
  { time: "1:00 PM", title: "Program Start" },
  {
    time: "1:10 PM",
    title: "Keynote: Mark",
    subtitle: "From Assist to Act: Building in the Agentic Era",
  },
  {
    time: "1:30 PM",
    title: "Talk: Thu Ya Kyaw",
    subtitle: "Build Smart, Secure Fast, Scale Far with Google Cloud",
  },
  {
    time: "2:00 PM",
    title: "Talk: Dorell James Galang",
    subtitle:
      "Beyond the Human Interface: WebMCP and the Future of Human-AI Collaboration",
  },
  {
    time: "2:20 PM",
    title: "Code Lab: Ralph Regalado",
    subtitle: "Building Agents That Remember",
  },
  { time: "3:40 PM", title: "Snacks & Networking" },
  {
    time: "4:05 PM",
    title: "Code Lab: Joshua De Guzman",
    subtitle:
      "Build a Team of AI Agents with ADK and agents-cli, Ship It with Flutter and Antigravity",
  },
  { time: "5:15 PM", title: "Tea Break & Networking" },
  {
    time: "5:25 PM",
    title: "Talk: TJ Monserrat",
    subtitle:
      "The Harness Has the Hands – Building deterministic agents beyond the prompt",
  },
  {
    time: "6:15 PM",
    title: "Open Floor with our Google Developer Experts",
  },
  { time: "6:30 PM", title: "Closing & Networking" },
];

const ITEM_DURATION_SEC = 3;

const STICKER_ZONES: StickerZone[] = [
  { xPct: 9, yPct: 14 },
  { xPct: 91, yPct: 14 },
  { xPct: 18, yPct: 11 },
  { xPct: 82, yPct: 11 },
  { xPct: 9, yPct: 38 },
  { xPct: 9, yPct: 62 },
  { xPct: 91, yPct: 38 },
  { xPct: 91, yPct: 62 },
  { xPct: 12, yPct: 79 },
];

export const title = "2 · Program Agenda";
export const defaultDuration = AGENDA_ITEMS.length * ITEM_DURATION_SEC;

function wrapIndex(index: number, length: number): number {
  return ((index % length) + length) % length;
}

function AgendaCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % AGENDA_ITEMS.length);
    }, ITEM_DURATION_SEC * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const total = AGENDA_ITEMS.length;
  const slots = [
    { offset: -1, idx: wrapIndex(activeIndex - 1, total) },
    { offset: 0, idx: activeIndex },
    { offset: 1, idx: wrapIndex(activeIndex + 1, total) },
  ];

  return (
    <div className="relative w-full flex-1 flex flex-col items-center justify-center">
      <div
        className="relative w-full h-[42cqh] flex items-center justify-center overflow-hidden"
        style={{
          WebkitMaskImage:
            "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
          maskImage:
            "linear-gradient(to bottom, transparent 0%, black 18%, black 82%, transparent 100%)",
        }}
      >
        <AnimatePresence initial={false}>
          {slots.map(({ offset, idx }) => {
            const item = AGENDA_ITEMS[idx];
            const isActive = offset === 0;

            return (
              <motion.div
                key={idx}
                initial={{
                  y: "24cqh",
                  scale: 0.65,
                  opacity: 0,
                }}
                animate={{
                  y:
                    offset === 0
                      ? "0cqh"
                      : offset < 0
                        ? "-14.5cqh"
                        : "14.5cqh",
                  scale: isActive ? 1 : 0.76,
                  opacity: isActive ? 1 : 0.42,
                }}
                exit={{
                  y: "-26cqh",
                  scale: 0.6,
                  opacity: 0,
                  transition: {
                    duration: 0.55,
                    ease: [0.4, 0, 1, 1],
                  },
                }}
                transition={{
                  duration: 1.2,
                  ease: [0.22, 1, 0.36, 1],
                }}
                style={{ zIndex: isActive ? 20 : 10 }}
                className="absolute flex items-center justify-center"
              >
                <Glass
                  className={`w-[65cqw] h-[15cqh] rounded-3xl px-[3cqw] flex items-center justify-between gap-[2cqw] transition-shadow duration-700 ${
                    isActive
                      ? "shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
                      : "shadow-none"
                  }`}
                >
                  <div className="min-w-0 flex-1 flex flex-col items-start gap-[0.35cqh]">
                    <span
                      className={`w-full font-semibold tracking-tight text-white truncate ${
                        isActive
                          ? "text-[clamp(1.2rem,2.3cqw,2.35rem)] leading-[1.15]"
                          : "text-[clamp(0.95rem,1.8cqw,1.85rem)] leading-[1.15]"
                      }`}
                    >
                      {item.title}
                    </span>
                    {item.subtitle && (
                      <span
                        className={`w-full font-normal tracking-tight text-white/75 truncate ${
                          isActive
                            ? "text-[clamp(0.8rem,1.25cqw,1.25rem)] leading-[1.25]"
                            : "text-[clamp(0.7rem,1.05cqw,1.05rem)] leading-[1.25]"
                        }`}
                      >
                        {item.subtitle}
                      </span>
                    )}
                  </div>

                  <span className="shrink-0 rounded-full bg-white/15 px-[1.5cqw] py-[0.7cqh] text-[clamp(0.85rem,1.35cqw,1.3rem)] font-semibold tracking-wide text-white text-center">
                    {item.time}
                  </span>
                </Glass>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default function Slide2() {
  const refreshKey = useSlideRefreshKey();
  const hasSharedBackdrop = useSharedBackdrop();

  return (
    <div
      className={`relative w-full h-full ${
        hasSharedBackdrop ? "bg-transparent" : "bg-[#060a14]"
      } overflow-hidden select-none`}
    >
      {/* Same GradientWaves background as Slide 1, kept mounted across refreshes (standalone/export mode) */}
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
        {/* Top header: understated DevFest eyebrow logo + 10cqh Program Agenda */}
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
            Program Agenda
          </h1>
        </motion.div>

        {/* Vertical Apple-glass agenda carousel */}
        <AgendaCarousel />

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

      {/* Dynamic stickers popping into empty flanks & corners */}
      <StickerField
        key={`stickers-${refreshKey}`}
        zones={STICKER_ZONES}
        count={4}
        className="z-20"
      />
    </div>
  );
}
