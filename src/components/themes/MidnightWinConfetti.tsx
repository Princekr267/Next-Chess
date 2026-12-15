"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { buildMidnightConfettiSpecs } from "@/lib/midnight-dial";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useTheme } from "./ThemeProvider";

interface MidnightWinConfettiProps {
  seed: string;
  active: boolean;
}

/**
 * One-shot Midnight win celebration burst (`<= 28` palette-matched CSS slips,
 * `<= 1.8 s`, removed automatically, disabled on hidden tab or reduced motion/effects).
 */
export function MidnightWinConfetti({ seed, active }: MidnightWinConfettiProps) {
  const { isMounted, themeId, reduceEffects } = useTheme();
  const { reduceMotion } = useReduceMotionPreference();
  const [visible, setVisible] = useState(false);

  const specs = useMemo(() => buildMidnightConfettiSpecs(seed, 24), [seed]);

  useEffect(() => {
    if (!isMounted || themeId !== "midnight" || !active || reduceEffects || reduceMotion) {
      return;
    }
    const osReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (osReduced || (typeof document !== "undefined" && document.hidden)) {
      return;
    }

    queueMicrotask(() => setVisible(true));
    const timer = setTimeout(() => {
      setVisible(false);
    }, 1800);

    return () => {
      clearTimeout(timer);
      setVisible(false);
    };
  }, [isMounted, themeId, active, reduceEffects, reduceMotion]);

  if (!visible) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="midnight-win-confetti"
      className="pointer-events-none absolute inset-x-0 top-4 flex items-center justify-center overflow-visible"
    >
      {specs.map((p) => (
        <span
          key={p.id}
          className="midnight-confetti-piece absolute rounded-[1px]"
          style={
            {
              width: `${p.widthPx}px`,
              height: `${p.heightPx}px`,
              backgroundColor: p.colorVar,
              animationDelay: `${p.delayMs}ms`,
              "--conf-x": `${p.xPx}px`,
              "--conf-y": `${p.yPx}px`,
              "--conf-r": `${p.rotateDeg}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
