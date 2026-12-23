"use client";

import { useEffect, useState } from "react";
import { useInView } from "./useInView";

const EMBERS = [
  { id: 0, left: "4%", delay: "0s", dur: "4.6s", size: 3, drift: "10px" },
  { id: 1, left: "7%", delay: "1.4s", dur: "5.4s", size: 4, drift: "-8px" },
  { id: 2, left: "11%", delay: "2.8s", dur: "4.9s", size: 3, drift: "12px" },
  { id: 3, left: "15%", delay: "0.7s", dur: "5.8s", size: 2, drift: "-6px" },
  { id: 4, left: "19%", delay: "3.5s", dur: "5.1s", size: 3, drift: "9px" },
  { id: 5, left: "82%", delay: "0.4s", dur: "5.2s", size: 3, drift: "-10px" },
  { id: 6, left: "85%", delay: "2.1s", dur: "4.7s", size: 4, drift: "8px" },
  { id: 7, left: "88%", delay: "3.1s", dur: "5.6s", size: 2, drift: "-12px" },
  { id: 8, left: "91%", delay: "1.1s", dur: "4.8s", size: 3, drift: "6px" },
  { id: 9, left: "94%", delay: "2.6s", dur: "5.3s", size: 3, drift: "-9px" },
  { id: 10, left: "96%", delay: "0.9s", dur: "6.0s", size: 2, drift: "7px" },
  { id: 11, left: "98%", delay: "3.9s", dur: "5.0s", size: 3, drift: "-5px" },
] as const;

/**
 * Brass chess clock on the Hearth desk whose second hand ticks once per second.
 * Interval runs only while visible, tab is not hidden, and motion is allowed.
 */
export function HearthDeskClock({
  reducedMotion = false,
}: {
  reducedMotion?: boolean;
}) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "40px 0px" });
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (reducedMotion || !inView) return;

    const id = window.setInterval(() => {
      if (document.hidden) return;
      setSeconds((s) => (s + 1) % 60);
    }, 1000);

    return () => {
      window.clearInterval(id);
    };
  }, [inView, reducedMotion]);

  const deg = reducedMotion ? 0 : seconds * 6;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className="hearth-desk-clock"
    >
      <svg viewBox="0 0 84 48" className="w-full h-full" fill="none">
        {/* Top brass plungers */}
        <rect x="22" y="3" width="12" height="5" rx="1.5" fill="var(--ink-gold)" opacity="0.85" />
        <rect x="50" y="5" width="12" height="3" rx="1.5" fill="var(--ink-gold)" opacity="0.58" />
        {/* Walnut & brass clock body */}
        <rect
          x="6"
          y="8"
          width="72"
          height="36"
          rx="8"
          fill="var(--surface-panel-dark)"
          stroke="var(--ink-gold)"
          strokeWidth="2"
        />
        {/* Left active dial */}
        <circle
          cx="28"
          cy="26"
          r="11.5"
          fill="var(--hearth-paper, var(--surface-canvas-top))"
          stroke="var(--ink-gold)"
          strokeWidth="1.5"
        />
        <line x1="28" y1="16.5" x2="28" y2="18.5" stroke="var(--ink-dark)" strokeWidth="1.2" />
        <line x1="28" y1="33.5" x2="28" y2="35.5" stroke="var(--ink-dark)" strokeWidth="1.2" />
        <line x1="18.5" y1="26" x2="20.5" y2="26" stroke="var(--ink-dark)" strokeWidth="1.2" />
        <line x1="35.5" y1="26" x2="37.5" y2="26" stroke="var(--ink-dark)" strokeWidth="1.2" />
        <g style={{ transform: `rotate(${deg}deg)`, transformOrigin: "28px 26px" }}>
          <line x1="28" y1="26" x2="28" y2="17" stroke="var(--accent-brand)" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <circle cx="28" cy="26" r="1.8" fill="var(--ink-dark)" />
        {/* Right resting dial */}
        <circle
          cx="56"
          cy="26"
          r="11.5"
          fill="var(--hearth-paper, var(--surface-canvas-top))"
          stroke="var(--ink-gold)"
          strokeWidth="1.5"
          opacity="0.72"
        />
        <line x1="56" y1="26" x2="56" y2="18" stroke="var(--ink-dark)" strokeWidth="1.4" strokeLinecap="round" opacity="0.65" />
        <circle cx="56" cy="26" r="1.6" fill="var(--ink-dark)" opacity="0.7" />
      </svg>
    </div>
  );
}

/**
 * Edge fireplace glow with gentle flicker (<= 6% opacity) and at most 12 rising
 * embers (transform + opacity only, paused offscreen).
 */
export function HearthFireplaceEmbers({
  reducedMotion = false,
}: {
  reducedMotion?: boolean;
}) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "40px 0px" });
  const paused = reducedMotion || !inView;

  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-paused={paused ? "true" : "false"}
      className="hearth-fireplace"
    >
      <span className="hearth-fire-glow hearth-fire-glow--left" />
      <span className="hearth-fire-glow hearth-fire-glow--right" />
      {EMBERS.map((e) => (
        <span
          key={e.id}
          className="hearth-ember"
          style={
            {
              left: e.left,
              width: `${e.size}px`,
              height: `${e.size}px`,
              "--ember-delay": e.delay,
              "--ember-dur": e.dur,
              "--ember-drift": e.drift,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}
