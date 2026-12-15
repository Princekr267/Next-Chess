"use client";

import { useMemo, type CSSProperties } from "react";
import type { Square } from "chess.js";
import { checkCrackPaths, squareToBoardCenter } from "@/lib/crystal";
import { useFestiveState } from "./useFestiveState";

export interface CheckCrackOverlayProps {
  kingSquare: Square | null;
  orientation?: "white" | "black";
  triggerKey?: string;
}

/**
 * Pure SVG check-fracture overlay positioned above the 8x8 square grid via pointer-events: none.
 * Animates via CSS stroke-dashoffset (300 ms draw, hold, 600 ms fade) without re-rendering Chessboard.
 */
export function CheckCrackOverlay({
  kingSquare,
  orientation = "white",
  triggerKey = "",
}: CheckCrackOverlayProps) {
  const { isMounted, isActive } = useFestiveState();

  const segments = useMemo(() => {
    if (!kingSquare) return [];
    const center = squareToBoardCenter(kingSquare, orientation);
    return checkCrackPaths(`${kingSquare}:${triggerKey}`, center.x, center.y);
  }, [kingSquare, orientation, triggerKey]);

  if (!isMounted || !isActive || !kingSquare || segments.length === 0) {
    return null;
  }

  return (
    <svg
      viewBox="0 0 800 800"
      aria-hidden="true"
      data-testid="check-crack-overlay"
      data-king-square={kingSquare}
      className="pointer-events-none absolute inset-0 z-20 w-full h-full overflow-visible"
    >
      <g key={`${kingSquare}:${triggerKey}`}>
        {segments.map((seg, idx) => (
          <path
            key={idx}
            d={seg.d}
            fill="none"
            stroke="var(--crack-outer)"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="check-crack-casing"
            style={{ "--crack-len": seg.length } as CSSProperties}
          />
        ))}
        {segments.map((seg, idx) => (
          <path
            key={`hi-${idx}`}
            d={seg.d}
            fill="none"
            stroke="var(--crack-inner)"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="check-crack-line"
            style={{ "--crack-len": seg.length } as CSSProperties}
          />
        ))}
      </g>
    </svg>
  );
}
