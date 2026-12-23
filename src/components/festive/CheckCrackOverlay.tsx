"use client";

import { useMemo, type CSSProperties } from "react";
import type { Square } from "chess.js";
import { checkCrackPaths, squareToBoardCenter } from "@/lib/crystal";
import { useTheme } from "@/components/themes/ThemeProvider";
import { useFestiveState } from "./useFestiveState";

export interface CheckCrackOverlayProps {
  kingSquare: Square | null;
  orientation?: "white" | "black";
  triggerKey?: string;
}

/**
 * Pure SVG check-moment overlay positioned above the 8x8 square grid via pointer-events: none.
 * - Frost: radial crystalline fracture lines (stroke-dashoffset draw/fade).
 * - Monsoon: warm streetlamp ring ping on checked king square.
 */
export function CheckCrackOverlay({
  kingSquare,
  orientation = "white",
  triggerKey = "",
}: CheckCrackOverlayProps) {
  const { isMounted: winterMounted, isActive: winterActive } = useFestiveState();
  const { isMounted: themeMounted, themeId } = useTheme();

  const isMonsoon = themeMounted && themeId === "monsoon";
  const isFrost = winterMounted && winterActive && !isMonsoon;

  const center = useMemo(
    () => (kingSquare ? squareToBoardCenter(kingSquare, orientation) : null),
    [kingSquare, orientation],
  );

  const segments = useMemo(() => {
    if (!isFrost || !kingSquare || !center) return [];
    return checkCrackPaths(`${kingSquare}:${triggerKey}`, center.x, center.y);
  }, [isFrost, kingSquare, center, triggerKey]);

  if (!kingSquare || !center) {
    return null;
  }

  if (isMonsoon) {
    return (
      <svg
        viewBox="0 0 800 800"
        aria-hidden="true"
        data-testid="monsoon-check-overlay"
        data-king-square={kingSquare}
        className="pointer-events-none absolute inset-0 z-20 w-full h-full overflow-visible"
      >
        <g key={`${kingSquare}:${triggerKey}`} className="monsoon-check-ring">
          <circle
            cx={center.x}
            cy={center.y}
            r={38}
            fill="none"
            stroke="var(--accent-brand)"
            strokeWidth={4}
          />
        </g>
      </svg>
    );
  }

  if (!isFrost || segments.length === 0) {
    return (
      <svg
        viewBox="0 0 800 800"
        aria-hidden="true"
        data-testid="summer-check-overlay"
        data-king-square={kingSquare}
        className="theme-check-ring-overlay pointer-events-none absolute inset-0 z-20 w-full h-full overflow-visible"
      >
        <g key={`${kingSquare}:${triggerKey}`}>
          <circle
            cx={center.x}
            cy={center.y}
            r={30}
            fill="none"
            stroke="var(--coral-action, currentColor)"
            strokeWidth={5}
            className="summer-check-ripple-a"
          />
          <circle
            cx={center.x}
            cy={center.y}
            r={42}
            fill="none"
            stroke="var(--lagoon-aqua, currentColor)"
            strokeWidth={4}
            className="summer-check-ripple-b"
          />
        </g>
      </svg>
    );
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
