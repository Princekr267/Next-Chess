"use client";

import React from "react";
import { useThemeOptional } from "./ThemeProvider";

const CAUSTIC_PATHS = [
  "M 0 28 Q 48 8 96 34 T 192 26 T 288 32 T 360 28",
  "M 14 48 Q 62 72 110 42 T 206 52 T 302 44 T 360 48",
  "M 0 18 Q 75 44 150 18 T 300 22 T 360 18",
  "M 24 62 Q 95 36 166 64 T 310 56 T 360 62",
] as const;

/**
 * Pool-coping caustic net anchored strictly to the board FRAME perimeter
 * (pointer-events: none, single blend-mode element, speed & brightness follow the sun).
 */
export function SummerBoardCaustics() {
  const theme = useThemeOptional();
  if (!theme?.isMounted || theme.themeId !== "summer" || theme.reduceEffects) {
    return null;
  }

  return (
    <>
      <div
        aria-hidden="true"
        data-testid="summer-board-caustics"
        className="pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-[40px]"
      >
        <svg
          viewBox="0 0 360 76"
          preserveAspectRatio="none"
          className="summer-caustic-net w-[114%] -ml-3 h-14 text-[var(--surface-canvas-top)]"
        >
          {CAUSTIC_PATHS.map((d, i) => (
            <path
              key={i}
              d={d}
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          ))}
        </svg>
      </div>
      <div
        aria-hidden="true"
        data-testid="summer-start-sweep"
        className="summer-start-sweep pointer-events-none absolute inset-0 z-10 overflow-hidden rounded-[40px]"
      />
    </>
  );
}
