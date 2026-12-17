"use client";

import React from "react";
import { useTheme } from "./ThemeProvider";

interface EvergreenEmblemProps {
  size?: number;
  className?: string;
}

/**
 * Mitred brass corner-bracket card-room emblem for Evergreen badges
 * and result seals (inline SVG < 1 KB, inherits CSS currentColor).
 */
export function EvergreenEmblem({ size = 26, className = "" }: EvergreenEmblemProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M5 13 V5 H13 M27 5 H35 V13 M35 27 V35 H27 M13 35 H5 V27"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="square"
      />
      <rect
        x="11"
        y="11"
        width="18"
        height="18"
        rx="2"
        fill="currentColor"
        fillOpacity="0.16"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <circle cx="20" cy="20" r="2.2" fill="currentColor" />
    </svg>
  );
}

/**
 * Hero Artifact for Evergreen ("Card Room"): mitred L-shaped aged brass
 * corner inlays with corner rivets drawn cleanly as inline SVG over the
 * board tray perimeter (pointer-events: none, zero layout impact).
 */
export function EvergreenBrassCorners() {
  const { isMounted, themeId, reduceEffects } = useTheme();

  if (!isMounted || themeId !== "evergreen" || reduceEffects) return null;

  return (
    <svg
      viewBox="0 0 400 400"
      preserveAspectRatio="none"
      aria-hidden="true"
      data-testid="evergreen-brass-corners"
      className="pointer-events-none absolute inset-0 z-10 w-full h-full text-[var(--accent-brand)]"
    >
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="square"
        strokeOpacity="0.88"
      >
        <path d="M12 40 V12 H40 M18 32 V18 H32" strokeWidth="1.8" />
        <path d="M360 12 H388 V40 M368 18 H382 V32" strokeWidth="1.8" />
        <path d="M12 360 V388 H40 M18 368 V382 H32" strokeWidth="1.8" />
        <path d="M360 388 H388 V360 M368 382 H382 V368" strokeWidth="1.8" />
      </g>
      <g fill="currentColor" fillOpacity="0.9">
        <circle cx="15" cy="15" r="2.2" />
        <circle cx="385" cy="15" r="2.2" />
        <circle cx="15" cy="385" r="2.2" />
        <circle cx="385" cy="385" r="2.2" />
      </g>
    </svg>
  );
}
