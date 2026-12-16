"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useThemeOptional } from "./ThemeProvider";

const LEAF_GOBOS = [
  { cx: 14, cy: 18, rx: 7, ry: 3.4, rot: -24 },
  { cx: 22, cy: 26, rx: 9, ry: 4.1, rot: 12 },
  { cx: 18, cy: 62, rx: 8, ry: 3.8, rot: -32 },
  { cx: 27, cy: 70, rx: 6.5, ry: 3, rot: 18 },
  { cx: 76, cy: 22, rx: 8.5, ry: 3.6, rot: 28 },
  { cx: 84, cy: 31, rx: 7, ry: 3.2, rot: -15 },
  { cx: 78, cy: 66, rx: 9.5, ry: 4, rot: -22 },
  { cx: 87, cy: 74, rx: 6, ry: 2.8, rot: 20 },
  { cx: 48, cy: 14, rx: 5.5, ry: 2.5, rot: 8 },
  { cx: 56, cy: 79, rx: 7.5, ry: 3.2, rot: -12 },
] as const;

/**
 * Calm-screen ambient layer for SUMMER:
 * 1) Fixed dappled leaf-shadow gobos (~8% opacity, 10 shapes) whose offset follows the sun
 * 2) Three layered ground wave bands animating via `translateX` only
 * Strictly OFF on /play and paused on hidden tabs; <= 16 ambient DOM nodes total.
 */
export function SummerWaveBand() {
  const pathname = usePathname();
  const theme = useThemeOptional();
  const [isHidden, setIsHidden] = useState(false);

  const isActive = Boolean(
    theme?.isMounted && theme.themeId === "summer" && !theme.reduceEffects,
  );
  const isCalmScreen = !pathname?.startsWith("/play");

  useEffect(() => {
    if (!isActive || !isCalmScreen) return;
    const onVisibilityChange = () => setIsHidden(document.hidden);
    if (document.hidden) queueMicrotask(onVisibilityChange);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isActive, isCalmScreen]);

  if (!isActive || !isCalmScreen) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="summer-wave-band"
      data-paused={isHidden ? "true" : "false"}
      className="summer-wave-band fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      {/* Dappled leaf-shadow gobos (~8.5% opacity, offset follows --sun-dx / --sun-dy) */}
      <svg
        data-testid="summer-leaf-gobos"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="summer-leaf-gobos absolute inset-0 w-full h-full text-[var(--ink-dark)]"
      >
        {LEAF_GOBOS.map((g, idx) => (
          <ellipse
            key={idx}
            cx={g.cx}
            cy={g.cy}
            rx={g.rx}
            ry={g.ry}
            fill="currentColor"
            transform={`rotate(${g.rot} ${g.cx} ${g.cy})`}
          />
        ))}
      </svg>

      {/* Bottom Ground Band: 3 horizontal wave layers with reserved height */}
      <div className="absolute inset-x-0 bottom-0 h-16 sm:h-20 overflow-hidden">
        <svg
          viewBox="0 0 1200 90"
          preserveAspectRatio="none"
          className="summer-wave-layer-a absolute bottom-0 left-0 w-[112%] h-full text-[var(--board-sq-dark)] opacity-10"
        >
          <path
            d="M0 48 Q 200 18 400 46 T 800 44 T 1200 46 L 1200 90 L 0 90 Z"
            fill="currentColor"
          />
        </svg>
        <svg
          viewBox="0 0 1200 90"
          preserveAspectRatio="none"
          className="summer-wave-layer-b absolute bottom-0 left-0 w-[112%] h-full text-[var(--board-sq-dark)] opacity-15"
        >
          <path
            d="M0 60 Q 220 34 450 58 T 900 56 T 1200 60 L 1200 90 L 0 90 Z"
            fill="currentColor"
          />
        </svg>
        <svg
          viewBox="0 0 1200 90"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 w-full h-full text-[var(--surface-well)] opacity-35"
        >
          <path
            d="M0 74 Q 280 58 600 72 T 1200 72 L 1200 90 L 0 90 Z"
            fill="currentColor"
          />
        </svg>
      </div>
    </div>
  );
}
