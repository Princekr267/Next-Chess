"use client";

import { useEffect, useRef, useState } from "react";
import {
  computeClockDialState,
  didCrossMidnightNewYear,
} from "@/lib/midnight-dial";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useTheme } from "./ThemeProvider";

const DIAL_RING_CIRCUMFERENCE = 2 * Math.PI * 50; // r = 50 -> ~314.16

/**
 * Self-contained Midnight Hero Artifact: precision SVG chronometer clock dial
 * rendered alongside the Home status badge without re-rendering the page.
 * Pauses on hidden tabs, suppresses seconds movement under reduced motion,
 * and plays a single non-flashing midnight chime pulse at Dec 31 -> Jan 1 00:00.
 */
export function MidnightHeroDial() {
  const { isMounted, themeId, reduceEffects } = useTheme();
  const { reduceMotion } = useReduceMotionPreference();
  const [now, setNow] = useState<Date | null>(null);
  const [strikeActive, setStrikeActive] = useState(false);
  const prevNowRef = useRef<Date | null>(null);
  const struckOnceRef = useRef(false);

  const isMidnight = isMounted && themeId === "midnight";

  useEffect(() => {
    if (!isMidnight) return;

    const initial = new Date();
    prevNowRef.current = initial;
    queueMicrotask(() => setNow(initial));

    const osReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || osReduced || reduceEffects) {
      return;
    }

    let strikeResetTimer: ReturnType<typeof setTimeout> | null = null;

    const tick = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      const next = new Date();
      if (
        prevNowRef.current &&
        !struckOnceRef.current &&
        didCrossMidnightNewYear(prevNowRef.current, next)
      ) {
        struckOnceRef.current = true;
        setStrikeActive(true);
        strikeResetTimer = setTimeout(() => setStrikeActive(false), 1200);
      }
      prevNowRef.current = next;
      setNow(next);
    };

    const interval = setInterval(tick, 1_000);
    const onVisibility = () => {
      if (!document.hidden) tick();
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
      if (strikeResetTimer !== null) clearTimeout(strikeResetTimer);
    };
  }, [isMidnight, reduceMotion, reduceEffects]);

  if (!isMidnight) return null;

  const dial = computeClockDialState(now ?? new Date(2026, 11, 20, 0, 0, 0));
  const arcOffset =
    DIAL_RING_CIRCUMFERENCE * (1 - Math.min(1, Math.max(0, dial.countdownProgress)));

  return (
    <div
      data-testid="midnight-hero-dial"
      className="inline-flex items-center gap-2.5 px-3 py-1 rounded-full bg-[var(--clay-bg-surface)] border border-[var(--accent-brand)]/45 text-[var(--ink-light)] text-[11px] font-bold"
    >
      <svg
        width="24"
        height="24"
        viewBox="0 0 120 120"
        aria-hidden="true"
        className={`shrink-0 ${strikeActive ? "midnight-dial-strike" : ""}`}
      >
        <circle
          cx="60"
          cy="60"
          r="54"
          fill="var(--surface-well)"
          stroke="var(--accent-brand)"
          strokeOpacity="0.45"
          strokeWidth="3"
        />
        <circle
          cx="60"
          cy="60"
          r="50"
          fill="none"
          stroke="var(--ink-gold)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={DIAL_RING_CIRCUMFERENCE}
          strokeDashoffset={arcOffset}
          transform="rotate(-90 60 60)"
        />
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
          <line
            key={deg}
            x1="60"
            y1="14"
            x2="60"
            y2="20"
            stroke="var(--accent-brand)"
            strokeWidth="3"
            transform={`rotate(${deg} 60 60)`}
          />
        ))}
        <line
          x1="60"
          y1="60"
          x2="60"
          y2="34"
          stroke="var(--ink-light)"
          strokeWidth="5"
          strokeLinecap="round"
          transform={`rotate(${dial.hourAngleDeg} 60 60)`}
        />
        <line
          x1="60"
          y1="60"
          x2="60"
          y2="22"
          stroke="var(--accent-brand)"
          strokeWidth="3.5"
          strokeLinecap="round"
          transform={`rotate(${dial.minuteAngleDeg} 60 60)`}
        />
        <circle cx="60" cy="60" r="4.5" fill="var(--ink-gold)" />
      </svg>
      <span className="tabular-nums font-mono tracking-tight">
        {dial.formattedCountdown}
      </span>
    </div>
  );
}
