import { motion } from "motion/react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Award01Icon,
  Globe02Icon,
  SparklesIcon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { useSharedBackdrop, useSlideRefreshKey } from "../../../presenter";
import GradientWaves from "../../../components/GradientWaves/GradientWaves";
import CardSwap from "../../../components/CardSwap/CardSwap";
import type { CardSwapItem } from "../../../components/CardSwap/CardSwap";
import StickerField from "../../../components/StickerField/StickerField";
import type { StickerZone } from "../../../components/StickerField/StickerField";
import devfestLogo from "../../../assets/devfest-2026-logo.png";

/* Partners & Sponsors SVGs (in order 1–9) */
import partnerGoogle from "../../../assets/partners-shine/1-google.svg";
import partnerGdgc from "../../../assets/partners-shine/2-gdgc.svg";
import partnerCtu from "../../../assets/partners-shine/3-gdg-community-ctu.svg";
import partnerCitu from "../../../assets/partners-shine/4-gdg-community-citu.svg";
import partnerUsc from "../../../assets/partners-shine/5-gdg-community-usc.svg";
import partnerZeroTenPark from "../../../assets/partners-shine/6-gdg-sponsor-zero-ten-park.svg";
import partnerTeleperformance from "../../../assets/partners-shine/7-gdg-sponsor-teleperformance.svg";
import partnerJetbrains from "../../../assets/partners-shine/8-gdg-sponsor-jetbrains.svg";
import partnerSymph from "../../../assets/partners-shine/9-gdg-sponsor-symph.svg";

const PARTNER_CARDS: CardSwapItem[] = [
  {
    title: "Powered by Google",
    image: partnerGoogle,
    alt: "Powered by Google",
    icon: <HugeiconsIcon icon={SparklesIcon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
  {
    title: "Google Developer Group Cebu",
    image: partnerGdgc,
    alt: "Google Developer Group Cebu",
    icon: <HugeiconsIcon icon={Globe02Icon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
  {
    title: "GDG CTU [Community Partners]",
    image: partnerCtu,
    alt: "GDG CTU Community Partners",
    icon: <HugeiconsIcon icon={UserGroupIcon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
  {
    title: "GDG CIT-U [Community Partners]",
    image: partnerCitu,
    alt: "GDG CIT-U Community Partners",
    icon: <HugeiconsIcon icon={UserGroupIcon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
  {
    title: "GDG USC [Community Partners]",
    image: partnerUsc,
    alt: "GDG USC Community Partners",
    icon: <HugeiconsIcon icon={UserGroupIcon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
  {
    title: "Zero-Ten Park [Sponsor]",
    image: partnerZeroTenPark,
    alt: "Zero-Ten Park Sponsor",
    icon: <HugeiconsIcon icon={Award01Icon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
  {
    title: "Teleperformance [Sponsor]",
    image: partnerTeleperformance,
    alt: "Teleperformance Sponsor",
    icon: <HugeiconsIcon icon={Award01Icon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
  {
    title: "JetBrains [Sponsor]",
    image: partnerJetbrains,
    alt: "JetBrains Sponsor",
    icon: <HugeiconsIcon icon={Award01Icon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
  {
    title: "Symph [Sponsor]",
    image: partnerSymph,
    alt: "Symph Sponsor",
    icon: <HugeiconsIcon icon={Award01Icon} size={15} strokeWidth={1.8} />,
    imageFit: "contain",
  },
];

const CARD_DELAY_MS = 3000;

const STICKER_ZONES: StickerZone[] = [
  { xPct: 50, yPct: 92 },
  { xPct: 10, yPct: 38 },
  { xPct: 90, yPct: 38 },
  { xPct: 10, yPct: 64 },
  { xPct: 90, yPct: 64 },
  { xPct: 9, yPct: 13 },
  { xPct: 91, yPct: 13 },
  { xPct: 18, yPct: 11 },
  { xPct: 82, yPct: 11 },
  { xPct: 36, yPct: 91 },
];

export const title = "4 · Our Sponsor";
export const defaultDuration = PARTNER_CARDS.length * (CARD_DELAY_MS / 1000);

export default function Slide4() {
  const refreshKey = useSlideRefreshKey();
  const hasSharedBackdrop = useSharedBackdrop();

  return (
    <div
      className={`relative w-full h-full ${
        hasSharedBackdrop ? "bg-transparent" : "bg-[#060a14]"
      } overflow-hidden select-none`}
    >
      {/* Same GradientWaves background as Slide 1, 2 & 3, kept mounted across refreshes (standalone/export mode) */}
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
        className="pointer-events-none absolute inset-x-[5cqw] inset-y-[5cqh] z-10 flex flex-col items-center gap-[2.5cqh]"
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
            Made Possible By
          </h1>
        </motion.div>

        {/* Center stage: CardSwap sized to fill remaining space with bottom margin for stickers */}
        <div className="pointer-events-auto relative w-full flex-1 min-h-0 flex items-center justify-center pb-[6cqh]">
          <CardSwap
            items={PARTNER_CARDS}
            width={1060}
            height={490}
            cardDistance={0}
            verticalDistance={44}
            skewAmount={0}
            visibleCards={3}
            delay={CARD_DELAY_MS}
            speed={0.6}
            bounce={0}
            hoverSpread={0}
            pauseOnHover={false}
            draggable={false}
            cardRadius={24}
          />
        </div>
      </div>

      {/* Dynamic stickers popping into empty flanks, corners & bottom center */}
      <StickerField
        key={`stickers-${refreshKey}`}
        zones={STICKER_ZONES}
        count={5}
        className="z-20"
      />
    </div>
  );
}
