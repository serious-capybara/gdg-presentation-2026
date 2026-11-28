import { motion, MotionConfig, type Transition } from "motion/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

const AXES = {
  top: ["y", -1],
  bottom: ["y", 1],
  left: ["x", -1],
  right: ["x", 1],
} as const;

const EASE_OUT = [0.33, 1, 0.68, 1] as const;
const EASE_IN_OUT = [0.65, 0, 0.35, 1] as const;
const EASE_IN = [0.55, 0, 0.9, 0.45] as const;
const INSTANT: Transition = { duration: 0 };

const PIECE_STYLE_ACTIVE = {
  display: "inline-block",
  willChange: "transform, filter, opacity",
} as const;

const PIECE_STYLE_SETTLED = {
  display: "inline-block",
  willChange: "auto",
} as const;

const blurTo = (px: number) => `blur(${Math.max(0, px)}px)`;

export type BlurEffect = "blur" | "zoom" | "tilt" | "focus" | "drift";
export type BlurDirection = keyof typeof AXES;
export type StaggerFrom = "start" | "center" | "end" | "random";
export type BlurTrigger = "view" | "load" | "hover" | "click";

export interface BlurTextProps {
  /** Text string to animate (split by words or letters). */
  text?: string;
  /** Custom elements (e.g. PNG letters) to animate with the same blur/stagger physics. */
  items?: ReactNode[];
  effect?: BlurEffect;
  animateBy?: "words" | "letters";
  direction?: BlurDirection;
  staggerFrom?: StaggerFrom;
  trigger?: BlurTrigger;
  delay?: number;
  stepDuration?: number;
  loop?: boolean;
  loopDelay?: number;
  blur?: number;
  distance?: number;
  className?: string;
  onAnimationComplete?: () => void;
}

const buildEffect = (
  effect: BlurEffect,
  direction: BlurDirection,
  blur: number,
  distance: number,
) => {
  const [axis, sign] = AXES[direction] || AXES.top;
  const b = Math.max(0, blur);
  const d = distance;

  if (effect === "zoom") {
    return {
      from: {
        filter: blurTo(b * 1.2),
        opacity: 0,
        scale: 1.4,
        [axis]: sign * d * 0.35,
      },
      to: { filter: blurTo(0), opacity: 1, scale: 1, [axis]: 0 },
      exit: {
        filter: blurTo(b),
        opacity: 0,
        scale: 0.82,
        [axis]: -sign * d * 0.2,
      },
      fade: EASE_OUT,
      bounce: 0.25,
      settle: 0.5,
      exitEase: EASE_IN,
    };
  }

  if (effect === "tilt") {
    const rotate = axis === "y" ? "rotateX" : "rotateY";
    const lean = axis === "y" ? -sign : sign;
    return {
      from: {
        filter: blurTo(b),
        opacity: 0,
        [rotate]: lean * 55,
        [axis]: sign * d * 0.5,
        transformPerspective: 600,
      },
      to: {
        filter: blurTo(0),
        opacity: 1,
        [rotate]: 0,
        [axis]: 0,
        transformPerspective: 600,
      },
      exit: {
        filter: blurTo(b),
        opacity: 0,
        [rotate]: -lean * 40,
        [axis]: -sign * d * 0.3,
        transformPerspective: 600,
      },
      fade: EASE_OUT,
      bounce: 0.3,
      settle: 0.8,
      exitEase: EASE_IN,
    };
  }

  if (effect === "focus") {
    const soft = { filter: blurTo(b * 1.4), opacity: 0.32, scale: 1.12 };
    return {
      from: soft,
      to: { filter: blurTo(0), opacity: 1, scale: 1 },
      exit: soft,
      fade: EASE_IN_OUT,
      bounce: null,
      settle: 1,
      exitEase: EASE_IN_OUT,
    };
  }

  if (effect === "drift") {
    const h = direction === "right" ? 1 : -1;
    const v = axis === "y" ? sign : 0;
    return {
      from: {
        filter: blurTo(b),
        opacity: 0,
        x: h * d * 1.6,
        y: v * d * 0.3,
        skewX: h * 28,
      },
      to: { filter: blurTo(0), opacity: 1, x: 0, y: 0, skewX: 0 },
      exit: {
        filter: blurTo(b),
        opacity: 0,
        x: -h * d * 1.2,
        y: -v * d * 0.2,
        skewX: h * 20,
      },
      fade: EASE_OUT,
      bounce: 0.3,
      settle: 0.55,
      exitEase: EASE_IN,
    };
  }

  return {
    from: { filter: blurTo(b), opacity: 0, [axis]: sign * d },
    to: { filter: blurTo(0), opacity: 1, [axis]: 0 },
    exit: { filter: blurTo(b), opacity: 0, [axis]: -sign * d * 0.6 },
    fade: "linear" as const,
    bounce: 0.35,
    settle: 0.5,
    exitEase: EASE_IN,
  };
};

const buildRanks = (count: number, staggerFrom: StaggerFrom, seedText: string) => {
  const ranks = Array.from({ length: count }, (_, i) => i);
  if (staggerFrom === "end") return ranks.map((i) => count - 1 - i);
  if (staggerFrom === "center") {
    const mid = (count - 1) / 2;
    const offset = count % 2 === 0 ? 0.5 : 0;
    return ranks.map((i) => Math.abs(i - mid) - offset);
  }
  if (staggerFrom === "random") {
    let seed = 2166136261;
    for (let i = 0; i < seedText.length; i++) {
      seed = Math.imul(seed ^ seedText.charCodeAt(i), 16777619) >>> 0;
    }
    const next = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const order = ranks.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    order.forEach((piece, rank) => {
      ranks[piece] = rank;
    });
  }
  return ranks;
};

export default function BlurText({
  text = "",
  items,
  delay = 200,
  className = "",
  animateBy = "words",
  direction = "top",
  onAnimationComplete,
  stepDuration = 0.35,
  blur = 10,
  distance = 50,
  effect = "blur",
  staggerFrom = "start",
  trigger = "load",
  loop = false,
  loopDelay = 2,
}: BlurTextProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [phase, setPhase] = useState<"from" | "in" | "rest" | "out">(() =>
    trigger === "load"
      ? "in"
      : trigger === "hover" || trigger === "click"
        ? "rest"
        : "from",
  );
  const settledRef = useRef(phase === "rest");
  const [isSettled, setIsSettled] = useState(phase === "rest");
  const completeRef = useRef(onAnimationComplete);
  useEffect(() => {
    completeRef.current = onAnimationComplete;
  }, [onAnimationComplete]);

  const fx = useMemo(
    () => buildEffect(effect, direction, blur, distance),
    [effect, direction, blur, distance],
  );

  const pieces = useMemo<ReactNode[]>(() => {
    if (items && items.length > 0) return items;
    if (animateBy === "letters") return Array.from(text);
    return text.split(" ").map((word, idx, arr) =>
      idx === arr.length - 1 ? word : `${word}\u00A0`,
    );
  }, [items, text, animateBy]);

  const totalDuration = stepDuration * 2;
  const stagger = Math.max(0, delay) / 1000;
  const exitDuration = stepDuration * 1.3;
  const exitStagger = stagger * 0.4;

  const ranks = useMemo(
    () => buildRanks(pieces.length, staggerFrom, text || String(pieces.length)),
    [pieces.length, staggerFrom, text],
  );
  const maxRank = ranks.reduce((max, rank) => Math.max(max, rank), 0);
  const inTotal =
    (totalDuration * Math.max(1, fx.settle * 2.2) + maxRank * stagger) * 1000;
  const outTotal = (exitDuration + maxRank * exitStagger) * 1000;

  useEffect(() => {
    if (phase !== "from") return undefined;
    const element = ref.current;
    if (!element) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setPhase((curr) => (curr === "from" ? "in" : curr));
          observer.disconnect();
        }
      },
      { threshold: 0.1 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [phase]);

  useEffect(() => {
    let timer = 0;
    if (phase === "in") {
      timer = window.setTimeout(() => {
        settledRef.current = true;
        setIsSettled(true);
        completeRef.current?.();
        if (loop) {
          timer = window.setTimeout(() => {
            setIsSettled(false);
            setPhase("out");
          }, Math.max(0, loopDelay) * 1000);
        }
      }, inTotal);
    } else if (phase === "rest" && loop) {
      timer = window.setTimeout(() => {
        setIsSettled(false);
        setPhase("out");
      }, Math.max(0, loopDelay) * 1000);
    } else if (phase === "out") {
      timer = window.setTimeout(() => setPhase("in"), outTotal);
    }
    return () => window.clearTimeout(timer);
  }, [phase, loop, loopDelay, inTotal, outTotal]);

  const replay = () => {
    if (phase === "out" || phase === "from") return;
    settledRef.current = false;
    setIsSettled(false);
    setPhase("out");
  };

  const handleEnter = () => {
    if (settledRef.current) replay();
  };

  const inTransition = (rank: number): Transition => {
    const delayed = rank * stagger;
    const base: Record<string, unknown> = {
      duration: totalDuration,
      delay: delayed,
      ease: fx.fade,
    };
    if (fx.bounce !== null) {
      const spring: Transition = {
        type: "spring",
        visualDuration: totalDuration * fx.settle,
        bounce: fx.bounce,
        delay: delayed,
      };
      for (const key of ["x", "y", "scale", "rotateX", "rotateY", "skewX"]) {
        if (key in fx.from) base[key] = spring;
      }
    }
    return base as Transition;
  };

  const target =
    phase === "in" || phase === "rest"
      ? fx.to
      : phase === "out"
        ? fx.exit
        : fx.from;

  return (
    <MotionConfig reducedMotion="user">
      <div
        ref={ref}
        className={className}
        onPointerEnter={trigger === "hover" ? handleEnter : undefined}
        onClick={trigger === "click" ? replay : undefined}
      >
        {pieces.map((piece, index) => {
          const rank = ranks[index];
          const transition: Transition =
            phase === "in"
              ? inTransition(rank)
              : phase === "out"
                ? {
                    duration: exitDuration,
                    ease: fx.exitEase,
                    delay: rank * exitStagger,
                  }
                : INSTANT;

          return (
            <motion.span
              key={index}
              style={isSettled ? PIECE_STYLE_SETTLED : PIECE_STYLE_ACTIVE}
              initial={trigger === "hover" || trigger === "click" ? false : fx.from}
              animate={target}
              transition={transition}
            >
              {piece}
            </motion.span>
          );
        })}
      </div>
    </MotionConfig>
  );
}
