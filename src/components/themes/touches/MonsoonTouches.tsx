"use client";

import { VerdantBolt } from "@/components/themes/verdant/VerdantBolt";
import { VerdantFoliage } from "@/components/themes/verdant/VerdantFoliage";
import { VerdantLantern } from "@/components/themes/verdant/VerdantLantern";
import "@/components/themes/verdant/verdant.css";
import { useInView } from "./useInView";

/**
 * Exactly 12 deterministic concurrent raindrop impact slots (cap ~12).
 * Driven purely by CSS compositor keyframes (transform + opacity).
 */
const RAIN_RIPPLE_SLOTS = [
  { id: 0, left: "6%", top: "48%", delay: "0s", dur: "2.3s", scale: 0.92 },
  { id: 1, left: "14%", top: "62%", delay: "0.7s", dur: "2.7s", scale: 1.05 },
  { id: 2, left: "23%", top: "42%", delay: "1.35s", dur: "2.4s", scale: 0.85 },
  { id: 3, left: "31%", top: "68%", delay: "0.35s", dur: "2.9s", scale: 1.1 },
  { id: 4, left: "40%", top: "52%", delay: "1.8s", dur: "2.5s", scale: 0.9 },
  { id: 5, left: "48%", top: "64%", delay: "0.95s", dur: "2.6s", scale: 1.0 },
  { id: 6, left: "57%", top: "45%", delay: "0.2s", dur: "2.45s", scale: 0.88 },
  { id: 7, left: "65%", top: "66%", delay: "1.55s", dur: "2.8s", scale: 1.08 },
  { id: 8, left: "73%", top: "50%", delay: "0.6s", dur: "2.35s", scale: 0.95 },
  { id: 9, left: "81%", top: "60%", delay: "1.15s", dur: "2.65s", scale: 1.02 },
  { id: 10, left: "89%", top: "46%", delay: "2.0s", dur: "2.5s", scale: 0.86 },
  { id: 11, left: "94%", top: "65%", delay: "1.7s", dur: "2.75s", scale: 0.98 },
] as const;

/** Puddle on the footer's top edge: the only place Verdant's rain lands. */
export function MonsoonWaterStrip({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "40px 0px" });
  const paused = reducedMotion || !inView;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-monsoon-water="footer"
      data-paused={paused ? "true" : "false"}
      className="monsoon-water-strip monsoon-water-strip--footer"
    >
      <span className="monsoon-water-sheen" />
      {RAIN_RIPPLE_SLOTS.map((slot) => (
        <span
          key={slot.id}
          className="monsoon-impact"
          style={
            {
              left: slot.left,
              top: slot.top,
              "--drop-delay": slot.delay,
              "--drop-dur": slot.dur,
              "--drop-scale": slot.scale,
            } as React.CSSProperties
          }
        >
          <span className="monsoon-ripple" />
          <svg
            viewBox="0 0 24 12"
            className="monsoon-splash"
            fill="none"
          >
            <path
              d="M4 11 C7 6, 8 4, 9 2 M12 11 L12 1 M20 11 C17 6, 16 4, 15 2"
              stroke="var(--ink-light)"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>
        </span>
      ))}
    </div>
  );
}

/**
 * Verdant hero atmosphere: wet leaves at three depths and the paper lantern.
 */
export function MonsoonLanternAndDrops({
  reducedMotion = false,
}: {
  reducedMotion?: boolean;
}) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "60px 0px" });
  const paused = reducedMotion || !inView;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-paused={paused ? "true" : "false"}
      className="verdant-scene monsoon-atmosphere"
    >
      <VerdantBolt />
      <VerdantFoliage interactive={!reducedMotion} />
      <VerdantLantern idPrefix="vd-hero-lantern" />
    </div>
  );
}
