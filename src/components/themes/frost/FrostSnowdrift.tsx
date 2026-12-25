"use client";

import type { CSSProperties } from "react";
import { useInView } from "@/components/themes/touches/useInView";
import {
  DRIFT_VIEW,
  driftPath,
  FOOTER_DRIFTS,
  FOOTER_SKYLINE,
} from "@/lib/themes/weather/snow-drift";
import "./frost-drift.css";

/** Rear layers stop short of the base, so no dark sliver shows at the join. */
const REAR_BASE = DRIFT_VIEW.height - 5;
const BACK = driftPath(FOOTER_DRIFTS.back, true, REAR_BASE);
const MIDDLE = driftPath(FOOTER_DRIFTS.middle, true, REAR_BASE);
const FRONT = driftPath(FOOTER_DRIFTS.front, true);
/** Hollow behind the front crest, where the light does not reach. */
const HOLLOW = driftPath(
  FOOTER_DRIFTS.front.map((h, i, all) => Math.min(h, all[Math.max(0, i - 2)]) * 0.8),
  true,
  REAR_BASE,
);
const RIDGE = driftPath(FOOTER_SKYLINE, false);

const GLINTS = [
  { left: "6%", bottom: "46%", size: 9, delay: "0s", dur: "5.2s" },
  { left: "19%", bottom: "30%", size: 7, delay: "1.9s", dur: "6.4s" },
  { left: "33%", bottom: "52%", size: 11, delay: "3.4s", dur: "5.8s" },
  { left: "47%", bottom: "34%", size: 7, delay: "0.8s", dur: "7s" },
  { left: "61%", bottom: "44%", size: 9, delay: "4.6s", dur: "6.1s" },
  { left: "76%", bottom: "36%", size: 10, delay: "2.6s", dur: "5.5s" },
  { left: "91%", bottom: "48%", size: 8, delay: "5.3s", dur: "6.7s" },
] as const;

/**
 * Thick drifted snow along the footer's top. The weather engine finds it by
 * `data-snow-surface` and settles flakes on the ridge. The drifts are static;
 * only the glints twinkle, and they stop offscreen and when `still`.
 */
export function FrostSnowdrift({ still }: { still: boolean }) {
  const { ref, inView } = useInView<HTMLDivElement>({ rootMargin: "20px 0px" });
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-testid="frost-snowdrift"
      data-paused={still || !inView ? "true" : "false"}
      className="frost-drift"
    >
      <svg
        data-snow-surface=""
        viewBox={`0 0 ${DRIFT_VIEW.width} ${DRIFT_VIEW.height}`}
        preserveAspectRatio="none"
        className="frost-drift-art"
      >
        <defs>
          <linearGradient id="frost-drift-back" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--fd-back-top)" />
            <stop offset="1" stopColor="var(--fd-back-base)" />
          </linearGradient>
          <linearGradient id="frost-drift-middle" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--fd-middle-top)" />
            <stop offset="1" stopColor="var(--fd-middle-base)" />
          </linearGradient>
          <linearGradient id="frost-drift-front" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--fd-front-top)" />
            <stop offset="1" stopColor="var(--ft-ground-top)" />
          </linearGradient>
          <linearGradient id="frost-drift-hollow" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--fd-shadow)" stopOpacity="0.42" />
            <stop offset="1" stopColor="var(--fd-shadow)" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={BACK} fill="url(#frost-drift-back)" />
        <path d={MIDDLE} fill="url(#frost-drift-middle)" />
        <path d={FRONT} fill="url(#frost-drift-front)" />
        <path d={HOLLOW} fill="url(#frost-drift-hollow)" />
        <path d={RIDGE} className="frost-drift-ridge" />
      </svg>
      {GLINTS.map((glint) => (
        <svg
          key={glint.left}
          viewBox="0 0 10 10"
          className="frost-glint"
          style={
            {
              left: glint.left,
              bottom: glint.bottom,
              width: glint.size,
              height: glint.size,
              "--glint-delay": glint.delay,
              "--glint-dur": glint.dur,
            } as CSSProperties
          }
        >
          <path d="M5 0L5.7 4.3L10 5L5.7 5.7L5 10L4.3 5.7L0 5L4.3 4.3Z" fill="var(--fd-glint)" />
        </svg>
      ))}
    </div>
  );
}
