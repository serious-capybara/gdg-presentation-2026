import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import StickerPeel from "../StickerPeel/StickerPeel";
import type { StickerFinish } from "../StickerPeel/StickerPeel";

import stickerAndroidBot from "../../assets/sticker/android-bot.svg";
import stickerCollab from "../../assets/sticker/collab.svg";
import stickerFirebase from "../../assets/sticker/firebase.svg";
import stickerFlutter from "../../assets/sticker/flutter.svg";
import stickerGemini from "../../assets/sticker/gemini.svg";
import stickerGoogleCloud from "../../assets/sticker/google-cloud.svg";

export interface StickerZone {
  xPct: number;
  yPct: number;
}

interface StickerAsset {
  src: string;
  aspect: number;
}

const STICKER_ASSETS: StickerAsset[] = [
  { src: stickerAndroidBot, aspect: 639 / 650 },
  { src: stickerCollab, aspect: 917 / 1471 },
  { src: stickerFirebase, aspect: 160 / 132 },
  { src: stickerFlutter, aspect: 779 / 663 },
  { src: stickerGemini, aspect: 178 / 172 },
  { src: stickerGoogleCloud, aspect: 98 / 126 },
];

const FINISH_OPTIONS: StickerFinish[] = ["holo", "gloss", "holo", "gloss"];

interface SlotState {
  slotId: number;
  instanceId: number;
  visible: boolean;
  zoneIndex: number;
  assetIndex: number;
  sizeScale: number;
  rotate: number;
  finish: StickerFinish;
  peelPct: number;
  peelDirection: number;
}

interface StickerFieldProps {
  zones: StickerZone[];
  count: number;
  className?: string;
}

const randBetween = (min: number, max: number) =>
  min + Math.random() * (max - min);

const pickRandom = <T,>(items: T[]): T =>
  items[Math.floor(Math.random() * items.length)];

function pickZone(zones: StickerZone[], usedZones: Set<number>): number {
  const available: number[] = [];
  for (let i = 0; i < zones.length; i++) {
    if (!usedZones.has(i)) available.push(i);
  }
  if (available.length > 0) return pickRandom(available);
  return Math.floor(Math.random() * Math.max(1, zones.length));
}

function pickAsset(usedAssets: Set<number>, prevAsset?: number): number {
  const available: number[] = [];
  for (let i = 0; i < STICKER_ASSETS.length; i++) {
    if (!usedAssets.has(i) && i !== prevAsset) available.push(i);
  }
  if (available.length > 0) return pickRandom(available);
  const fallback = STICKER_ASSETS.map((_, idx) => idx).filter(
    (idx) => idx !== prevAsset,
  );
  return fallback.length > 0 ? pickRandom(fallback) : 0;
}

function createInitialSlots(
  count: number,
  zones: StickerZone[],
): SlotState[] {
  const safeCount = Math.min(count, Math.max(1, zones.length));
  const usedZones = new Set<number>();
  const usedAssets = new Set<number>();

  return Array.from({ length: safeCount }, (_, slotId) => {
    const zoneIndex =
      slotId < zones.length ? slotId : pickZone(zones, usedZones);
    const assetIndex = pickAsset(usedAssets);
    usedZones.add(zoneIndex);
    usedAssets.add(assetIndex);

    return {
      slotId,
      instanceId: slotId + 1,
      visible: false,
      zoneIndex,
      assetIndex,
      sizeScale: randBetween(0.62, 1.0),
      rotate: randBetween(-18, 18),
      finish: pickRandom(FINISH_OPTIONS),
      peelPct: 0,
      peelDirection: Math.floor(randBetween(0, 360)),
    };
  });
}

function getEffectiveStickerCount(requested: number, zoneCount: number): number {
  let target = requested;
  if (typeof window !== "undefined") {
    const isExport =
      document.documentElement.getAttribute("data-export-mode") === "true";
    if (!isExport) {
      const cores = navigator.hardwareConcurrency ?? 8;
      const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
      if (cores <= 4 || mem <= 4) {
        target = Math.min(target, 3);
      }
    }
  }
  return Math.min(target, Math.max(1, zoneCount));
}

export default function StickerField({
  zones,
  count,
  className = "",
}: StickerFieldProps) {
  const effectiveCount = getEffectiveStickerCount(count, zones.length);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 1280, height: 720 });
  const [slots, setSlots] = useState<SlotState[]>(() =>
    createInitialSlots(effectiveCount, zones),
  );

  const slotsRef = useRef<SlotState[]>(slots);
  const zonesRef = useRef<StickerZone[]>(zones);

  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);

  useEffect(() => {
    zonesRef.current = zones;
  }, [zones]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const updateSize = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width > 0 && height > 0) {
        setStageSize((prev) =>
          prev.width === width && prev.height === height
            ? prev
            : { width, height },
        );
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const safeCount = effectiveCount;
    let cancelled = false;
    const timers = new Set<number>();

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        if (!cancelled) fn();
      }, ms);
      timers.add(id);
      return id;
    };

    const runPeelCycle = (slotId: number) => {
      const waitBeforePeel = randBetween(1200, 3000);
      schedule(() => {
        const current = slotsRef.current.find((s) => s.slotId === slotId);
        if (!current || !current.visible) return;

        const targetPeel = randBetween(26, 40);
        const dir = Math.floor(randBetween(0, 360));
        setSlots((prev) =>
          prev.map((s) =>
            s.slotId === slotId && s.visible
              ? { ...s, peelPct: targetPeel, peelDirection: dir }
              : s,
          ),
        );

        const holdDuration = randBetween(850, 1450);
        schedule(() => {
          setSlots((prev) =>
            prev.map((s) =>
              s.slotId === slotId ? { ...s, peelPct: 0 } : s,
            ),
          );
          const stillVisible = slotsRef.current.find(
            (s) => s.slotId === slotId,
          )?.visible;
          if (stillVisible) {
            runPeelCycle(slotId);
          }
        }, holdDuration);
      }, waitBeforePeel);
    };

    const runVisibilityCycle = (
      slotId: number,
      initialDelay: number,
      isFirstAppear = false,
    ) => {
      schedule(() => {
        const allSlots = slotsRef.current;
        const usedZones = new Set(
          allSlots
            .filter((s) => s.slotId !== slotId && s.visible)
            .map((s) => s.zoneIndex),
        );
        const usedAssets = new Set(
          allSlots
            .filter((s) => s.slotId !== slotId && s.visible)
            .map((s) => s.assetIndex),
        );
        const prevSlot = allSlots.find((s) => s.slotId === slotId);

        const nextZone =
          isFirstAppear &&
          prevSlot &&
          !usedZones.has(prevSlot.zoneIndex)
            ? prevSlot.zoneIndex
            : pickZone(zonesRef.current, usedZones);
        const nextAsset = pickAsset(usedAssets, prevSlot?.assetIndex);

        setSlots((prev) =>
          prev.map((s) =>
            s.slotId === slotId
              ? {
                  ...s,
                  instanceId: s.instanceId + 1,
                  visible: true,
                  zoneIndex: nextZone,
                  assetIndex: nextAsset,
                  sizeScale: randBetween(0.62, 1.0),
                  rotate: randBetween(-20, 20),
                  finish: pickRandom(FINISH_OPTIONS),
                  peelPct: 0,
                  peelDirection: Math.floor(randBetween(0, 360)),
                }
              : s,
          ),
        );

        runPeelCycle(slotId);

        const visibleDuration = randBetween(4800, 9000);
        schedule(() => {
          setSlots((prev) =>
            prev.map((s) =>
              s.slotId === slotId ? { ...s, visible: false, peelPct: 0 } : s,
            ),
          );

          const hiddenDuration = randBetween(750, 1900);
          runVisibilityCycle(slotId, hiddenDuration, false);
        }, visibleDuration);
      }, initialDelay);
    };

    for (let slotId = 0; slotId < safeCount; slotId++) {
      runVisibilityCycle(slotId, 120 + slotId * 220 + randBetween(0, 280), true);
    }

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
    };
  }, [effectiveCount, zones.length]);

  // Max size around 6% vw (and bounded relative to vh so tall stickers stay compact)
  const maxDim = Math.round(
    Math.max(44, Math.min(stageSize.width * 0.06, stageSize.height * 0.1)),
  );

  return (
    <div
      ref={containerRef}
      data-export-stickers="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}
      aria-hidden="true"
    >
      {slots.map((slot) => {
        const zone = zones[slot.zoneIndex];
        if (!zone) return null;

        const asset = STICKER_ASSETS[slot.assetIndex] ?? STICKER_ASSETS[0];
        const aspectNormalizedMax =
          asset.aspect > 1 ? maxDim / asset.aspect : maxDim;
        const stickerWidth = Math.max(
          36,
          Math.round(aspectNormalizedMax * slot.sizeScale),
        );
        const stickerHeight = stickerWidth * asset.aspect;
        const boxSize = Math.ceil(
          Math.hypot(stickerWidth, stickerHeight) * 1.2 + 96,
        );

        return (
          <motion.div
            key={slot.slotId}
            style={{
              position: "absolute",
              left: `${zone.xPct}%`,
              top: `${zone.yPct}%`,
              width: boxSize,
              height: boxSize,
              marginLeft: -boxSize / 2,
              marginTop: -boxSize / 2,
              pointerEvents: "none",
            }}
            initial={{ scale: 0, opacity: 0 }}
            animate={
              slot.visible
                ? {
                    scale: 1,
                    opacity: 1,
                    transition: {
                      type: "spring",
                      stiffness: 380,
                      damping: 20,
                      mass: 0.8,
                    },
                  }
                : {
                    scale: 0,
                    opacity: 0,
                    transition: {
                      duration: 0.32,
                      ease: [0.4, 0, 1, 1],
                    },
                  }
            }
          >
            <StickerPeel
              imageSrc={asset.src}
              width={stickerWidth}
              rotate={slot.rotate}
              finish={slot.finish}
              peelDirection={slot.peelDirection}
              peelBackHoverPct={34}
              peelBackActivePct={44}
              peelPct={slot.peelPct}
              lightingIntensity={0.75}
              shadowIntensity={0.6}
              intro={false}
              interactive={false}
            />
          </motion.div>
        );
      })}
    </div>
  );
}
