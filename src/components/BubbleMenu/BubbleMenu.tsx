import { useState, useRef, useEffect, useCallback, type CSSProperties } from "react";
import { gsap } from "gsap";
import "./BubbleMenu.css";

export interface BubbleMenuItem {
  label: string;
  href?: string;
  ariaLabel?: string;
  rotation?: number;
  bgColor?: string;
  textColor?: string;
  hoverStyles?: {
    bgColor?: string;
    textColor?: string;
  };
}

export interface BubbleColorPair {
  bgColor: string;
  textColor: string;
}

export interface BubbleMenuProps {
  phrases?: string[];
  palette?: BubbleColorPair[];
  count?: number;
  minCount?: number;
  maxCount?: number;
  autoLoop?: boolean;
  /** How long the bubbles stay open before closing (ms). */
  holdDuration?: number;
  /** Pause between close and next open (ms). */
  restDuration?: number;
  animationEase?: string;
  animationDuration?: number;
  staggerDelay?: number;
  className?: string;
  style?: CSSProperties;
}

const DEFAULT_PHRASES = ["Develop", "Connect", "Create", "Innovate", "Build"];

const DEFAULT_PALETTE: BubbleColorPair[] = [
  { bgColor: "#34A853", textColor: "#ffffff" },
  { bgColor: "#F4B400", textColor: "#111111" },
  { bgColor: "#EA4335", textColor: "#ffffff" },
  { bgColor: "#1A73E8", textColor: "#ffffff" },
];

function shuffle<T>(arr: readonly T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateBatch(
  phrases: string[],
  palette: BubbleColorPair[],
  minCount: number,
  maxCount: number,
): BubbleMenuItem[] {
  const low = Math.max(1, Math.min(minCount, maxCount));
  const high = Math.max(low, maxCount);
  const targetCount = low + Math.floor(Math.random() * (high - low + 1));
  const pickedPhrases = shuffle(phrases).slice(0, targetCount);
  const pickedColors = shuffle(palette);

  return pickedPhrases.map((label, idx) => {
    const color = pickedColors[idx % pickedColors.length];
    const nextColor = pickedColors[(idx + 1) % pickedColors.length];
    const sign = idx % 2 === 0 ? -1 : 1;
    const angle = sign * (3 + Math.round(Math.random() * 7));

    return {
      label,
      rotation: angle,
      bgColor: color.bgColor,
      textColor: color.textColor,
      hoverStyles: {
        bgColor: nextColor.bgColor,
        textColor: nextColor.textColor,
      },
    };
  });
}

export default function BubbleMenu({
  phrases = DEFAULT_PHRASES,
  palette = DEFAULT_PALETTE,
  count = 5,
  minCount,
  maxCount,
  autoLoop = true,
  holdDuration = 2800,
  restDuration = 600,
  animationEase = "back.out(1.5)",
  animationDuration = 0.5,
  staggerDelay = 0.12,
  className = "",
  style,
}: BubbleMenuProps) {
  const min = minCount ?? count;
  const max = maxCount ?? count;

  const [menuItems, setMenuItems] = useState<BubbleMenuItem[]>(() =>
    generateBatch(phrases, palette, min, max),
  );
  const [isOpen, setIsOpen] = useState(true);
  const bubblesRef = useRef<(HTMLDivElement | null)[]>([]);
  const labelsRef = useRef<(HTMLSpanElement | null)[]>([]);

  const nextBatch = useCallback(() => {
    setMenuItems(generateBatch(phrases, palette, min, max));
  }, [phrases, palette, min, max]);

  // Animate bubbles in when open, out when closed
  useEffect(() => {
    const bubbles = bubblesRef.current.filter(Boolean) as HTMLDivElement[];
    const labels = labelsRef.current.filter(Boolean) as HTMLSpanElement[];
    if (bubbles.length === 0) return;

    const reduced =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

    gsap.killTweensOf([...bubbles, ...labels]);

    if (reduced) {
      gsap.set(bubbles, { scale: isOpen ? 1 : 0 });
      gsap.set(labels, { y: 0, autoAlpha: isOpen ? 1 : 0 });
      return;
    }

    if (isOpen) {
      gsap.set(bubbles, { scale: 0, transformOrigin: "50% 50%" });
      gsap.set(labels, { y: 24, autoAlpha: 0 });

      bubbles.forEach((bubble, i) => {
        const delay = i * staggerDelay + gsap.utils.random(-0.04, 0.04);
        const tl = gsap.timeline({ delay: Math.max(0, delay) });

        tl.to(bubble, {
          scale: 1,
          duration: animationDuration,
          ease: animationEase,
        });

        if (labels[i]) {
          tl.to(
            labels[i],
            {
              y: 0,
              autoAlpha: 1,
              duration: animationDuration,
              ease: "power3.out",
            },
            `-=${animationDuration * 0.9}`,
          );
        }
      });
    } else {
      gsap.to(labels, {
        y: 24,
        autoAlpha: 0,
        duration: 0.22,
        ease: "power3.in",
      });
      gsap.to(bubbles, {
        scale: 0,
        duration: 0.25,
        ease: "power3.in",
      });
    }
  }, [isOpen, menuItems, animationEase, animationDuration, staggerDelay]);

  // Drive automatic open -> hold -> close -> randomize -> open cycle
  useEffect(() => {
    if (!autoLoop) return undefined;

    if (isOpen) {
      const closeTimer = window.setTimeout(() => {
        setIsOpen(false);
      }, holdDuration);
      return () => window.clearTimeout(closeTimer);
    }

    const reopenTimer = window.setTimeout(() => {
      nextBatch();
      setIsOpen(true);
    }, restDuration);
    return () => window.clearTimeout(reopenTimer);
  }, [autoLoop, isOpen, holdDuration, restDuration, nextBatch]);

  return (
    <div
      className={`bubble-menu-contained ${className}`}
      style={style}
      aria-label="Event themes"
    >
      <ul className="pill-list" role="list">
        {menuItems.map((item, idx) => (
          <li key={`${item.label}-${idx}`} className="pill-col">
            <div
              className="pill-link"
              style={
                {
                  "--item-rot": `${item.rotation ?? 0}deg`,
                  "--pill-bg": item.bgColor ?? "#1A73E8",
                  "--pill-color": item.textColor ?? "#ffffff",
                  "--hover-bg": item.hoverStyles?.bgColor ?? "#34A853",
                  "--hover-color": item.hoverStyles?.textColor ?? "#ffffff",
                } as CSSProperties
              }
              ref={(el) => {
                bubblesRef.current[idx] = el;
              }}
            >
              <span
                className="pill-label"
                ref={(el) => {
                  labelsRef.current[idx] = el;
                }}
              >
                {item.label}
              </span>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
