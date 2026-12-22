"use client";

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

const GLASS_DROPLETS = [
  { id: 0, left: "10%", delay: "0s", dur: "7.5s", size: 5 },
  { id: 1, left: "26%", delay: "2.1s", dur: "9.2s", size: 4 },
  { id: 2, left: "44%", delay: "4.4s", dur: "8.4s", size: 6 },
  { id: 3, left: "63%", delay: "1.3s", dur: "10.1s", size: 4 },
  { id: 4, left: "78%", delay: "3.7s", dur: "8.8s", size: 5 },
  { id: 5, left: "91%", delay: "5.2s", dur: "9.6s", size: 4 },
] as const;

export function MonsoonWaterStrip({
  variant = "hero",
  reducedMotion = false,
}: {
  variant?: "hero" | "footer";
  reducedMotion?: boolean;
}) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "40px 0px" });
  const paused = reducedMotion || !inView;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-monsoon-water={variant}
      data-paused={paused ? "true" : "false"}
      className={`monsoon-water-strip monsoon-water-strip--${variant}`}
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
 * Glowing paper lantern hanging behind the rain glass (sway <= 2deg,
 * flicker <= 8% opacity) plus a few slow droplets sliding down the glass.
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
      className="monsoon-atmosphere"
    >
      {/* Hanging paper lantern behind the rain glass */}
      <div className="monsoon-lantern-pivot">
        <span className="monsoon-lantern-bokeh" />
        <svg viewBox="0 0 64 128" className="monsoon-lantern-svg" fill="none">
          <line x1="32" y1="0" x2="32" y2="34" stroke="var(--ink-gold)" strokeWidth="1.5" opacity="0.65" />
          <rect x="21" y="34" width="22" height="6" rx="2" fill="var(--ink-dark)" stroke="var(--ink-gold)" strokeWidth="1" />
          <ellipse cx="32" cy="64" rx="20" ry="26" fill="var(--accent-brand)" opacity="0.72" />
          <ellipse cx="32" cy="64" rx="13" ry="20" fill="var(--ink-gold)" opacity="0.9" />
          <ellipse cx="32" cy="64" rx="7" ry="12" fill="var(--ink-light)" opacity="0.88" />
          <path d="M14 54 Q32 58 50 54 M12 64 Q32 68 52 64 M14 74 Q32 78 50 74" stroke="var(--ink-dark)" strokeWidth="0.9" opacity="0.32" />
          <rect x="22" y="88" width="20" height="5" rx="2" fill="var(--ink-dark)" stroke="var(--ink-gold)" strokeWidth="1" />
          <line x1="32" y1="93" x2="32" y2="112" stroke="var(--ink-gold)" strokeWidth="1.4" opacity="0.7" />
          <circle cx="32" cy="113" r="2.2" fill="var(--ink-gold)" opacity="0.75" />
        </svg>
      </div>

      {/* Sliding glass droplets */}
      <div className="monsoon-glass-drops">
        {GLASS_DROPLETS.map((d) => (
          <span
            key={d.id}
            className="monsoon-glass-drop"
            style={
              {
                left: d.left,
                width: `${d.size}px`,
                height: `${d.size * 1.9}px`,
                "--glass-delay": d.delay,
                "--glass-dur": d.dur,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    </div>
  );
}
