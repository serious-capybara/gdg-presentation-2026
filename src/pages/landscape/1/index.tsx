import { Glass } from "glisse";
import { motion } from "motion/react";
import { useSharedBackdrop, useSlideRefreshKey } from "../../../presenter";
import BlurText from "../../../components/BlurText/BlurText";
import BubbleMenu from "../../../components/BubbleMenu/BubbleMenu";
import GradientWaves from "../../../components/GradientWaves/GradientWaves";
import ShinyText from "../../../components/ShinyText/ShinyText";
import D from "../../../assets/devfest-font/D.png";
import E from "../../../assets/devfest-font/E.png";
import V from "../../../assets/devfest-font/V.png";
import F from "../../../assets/devfest-font/F.png";
import S from "../../../assets/devfest-font/S.png";
import T from "../../../assets/devfest-font/T.png";
import gdgCebuLogo from "../../../assets/google-developer-group-cebu.png";

export const title = "1. Main Hall";

const DEVFEST_LETTERS = [
  { src: D, alt: "D", floatY: -14, rotate: -2.4, duration: 4.2, delay: 0.1 },
  { src: E, alt: "E", floatY: 12, rotate: 2.2, duration: 4.8, delay: 0.7 },
  { src: V, alt: "V", floatY: -12, rotate: -1.8, duration: 3.9, delay: 0.35 },
  { src: F, alt: "F", floatY: 14, rotate: 2.6, duration: 5.1, delay: 1.05 },
  { src: E, alt: "E", floatY: -10, rotate: -2.2, duration: 4.4, delay: 0.5 },
  { src: S, alt: "S", floatY: 12, rotate: 1.8, duration: 4.6, delay: 1.2 },
  { src: T, alt: "T", floatY: -14, rotate: -2.4, duration: 4.0, delay: 0.25 },
];

const BUBBLE_PHRASES = [
  "Develop",
  "Connect",
  "Create",
  "Innovate",
  "Build",
  "Learn",
  "Collaborate",
  "Network",
  "Inspire",
  "Grow",
  "Deploy",
  "Empower",
  "Master",
  "Explore",
  "Transform",
  "Elevate",
  "Scale",
  "Design",
  "Lead",
  "Pioneer",
  "Code Together",
  "Level Up",
  "Build Futures",
  "Share Knowledge",
  "Shape Tech",
  "Drive Impact",
  "Stay Curious",
  "Unlock Potential",
  "Spark Ideas",
  "Fuel Innovation",
];

const GOOGLE_COLORS = [
  { bgColor: "#34A853", textColor: "#ffffff" },
  { bgColor: "#F4B400", textColor: "#111111" },
  { bgColor: "#EA4335", textColor: "#ffffff" },
  { bgColor: "#1A73E8", textColor: "#ffffff" },
];

const HASHTAGS = ["#GDGCebu", "#DevFest2026", "#DevFest"];

export default function Slide1() {
  const refreshKey = useSlideRefreshKey();
  const hasSharedBackdrop = useSharedBackdrop();

  return (
    <div
      className={`relative w-full h-full ${
        hasSharedBackdrop ? "bg-transparent" : "bg-[#060a14]"
      } overflow-hidden select-none`}
    >
      {/* GradientWaves background stays mounted across refreshes (standalone/export mode) */}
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

      {/* Foreground content replays on refresh without resetting the background */}
      <div
        key={refreshKey}
        className="pointer-events-none absolute inset-x-[5cqw] inset-y-[5cqh] z-10 flex items-center justify-between gap-[3cqw]"
      >
        {/* Logo + DEVFEST + CEBU 2026 group aligned to the left */}
        <div className="inline-flex flex-col items-start gap-[2.2cqh] shrink-0">
          <motion.div
            className="mb-[7.8cqh]"
            initial={{ opacity: 0, y: 20, filter: "blur(10px)", scale: 0.96 }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", scale: 1 }}
            transition={{
              duration: 0.7,
              delay: 0.2,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <motion.img
              src={gdgCebuLogo}
              alt="Google Developer Group Cebu"
              className="h-[5cqh] w-auto object-contain drop-shadow-[0_4px_18px_rgba(0,0,0,0.4)]"
              draggable={false}
              animate={{ y: [0, -8, 0] }}
              transition={{
                duration: 4.5,
                repeat: Infinity,
                ease: "easeInOut",
                delay: 0.95,
              }}
            />
          </motion.div>

          <BlurText
            aria-label="DEVFEST"
            effect="blur"
            direction="top"
            staggerFrom="random"
            trigger="load"
            delay={90}
            stepDuration={0.35}
            blur={12}
            distance={45}
            className="flex items-center gap-[0.5cqw]"
            items={DEVFEST_LETTERS.map((letter, idx) => (
              <motion.div
                key={`${letter.alt}-${idx}`}
                animate={{
                  y: [0, letter.floatY, 0],
                  rotate: [0, letter.rotate, 0],
                }}
                transition={{
                  duration: letter.duration,
                  repeat: Infinity,
                  ease: "easeInOut",
                  delay: letter.delay,
                }}
              >
                <img
                  src={letter.src}
                  alt={letter.alt}
                  className="h-[20cqh] w-auto object-contain drop-shadow-[0_6px_24px_rgba(0,0,0,0.45)]"
                  draggable={false}
                />
              </motion.div>
            ))}
          />

          {/* Smooth entry + ambient float on CEBU 2026 */}
          <motion.div
            initial={{ opacity: 0, y: 24, filter: "blur(8px)", scale: 0.96 }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", scale: 1 }}
            transition={{
              duration: 0.7,
              delay: 0.35,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <motion.div
              animate={{ y: [0, 8, 0] }}
              transition={{
                duration: 5.5,
                repeat: Infinity,
                ease: "easeInOut",
                delay: 1.0,
              }}
            >
              <ShinyText
                mode="surface"
                color="#dce4f2"
                shineColor="#ffffff"
                speed={2.2}
                delay={0.8}
                shineWidth={55}
                softness={0.65}
                trigger="loop"
                angle={115}
                glow={0.35}
                className="text-[#070b14] rounded-2xl px-[2cqw] py-[1cqh] shadow-lg"
              >
                <span className="text-[clamp(1rem,1.8cqw,1.75rem)] font-bold tracking-[0.18em]">
                  CEBU 2026
                </span>
              </ShinyText>
            </motion.div>
          </motion.div>
        </div>

        {/* Auto-cycling BubbleMenu on the right side */}
        <div className="flex-1 flex justify-end pr-[5cqw]">
          <BubbleMenu
            phrases={BUBBLE_PHRASES}
            palette={GOOGLE_COLORS}
            minCount={4}
            maxCount={7}
            autoLoop
            holdDuration={2800}
            restDuration={600}
            animationEase="back.out(1.5)"
            animationDuration={0.5}
            staggerDelay={0.12}
          />
        </div>

        {/* Bottom-left hashtags */}
        <div className="absolute bottom-0 left-0 flex flex-wrap items-center gap-[1cqw]">
          {HASHTAGS.map((tag) => (
            <Glass
              key={tag}
              className="rounded-full px-[1.6cqw] py-[1cqh] text-[clamp(0.95rem,1.7cqw,1.5rem)] font-medium text-white tracking-tight"
            >
              {tag}
            </Glass>
          ))}
        </div>
      </div>
    </div>
  );
}
