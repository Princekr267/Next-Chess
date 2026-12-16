"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useThemeOptional } from "./ThemeProvider";

/**
 * Calm-screen ground band for SUMMER: three layered wave bands at bottom edge
 * animating purely via horizontal `translateX`, OFF on /play and paused on hidden tabs.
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
      className="summer-wave-band fixed inset-x-0 bottom-0 h-16 sm:h-20 z-0 pointer-events-none overflow-hidden"
    >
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
  );
}
