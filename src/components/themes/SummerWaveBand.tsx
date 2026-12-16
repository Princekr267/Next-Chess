"use client";

import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { useThemeOptional } from "./ThemeProvider";

/**
 * Calm-screen ground band for SUMMER-2:
 * Two warm coastal sand dunes and one slow horizontal pool-edge wave band.
 * Strictly OFF on /play and paused on hidden tabs; <= 6 ambient DOM nodes total.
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
      {/* Bottom Ground Band: 2 sand dunes + 1 slow horizontal pool wave */}
      <div className="absolute inset-x-0 bottom-0 h-16 sm:h-20 overflow-hidden">
        <svg
          viewBox="0 0 1200 90"
          preserveAspectRatio="none"
          className="summer-wave-layer-a absolute bottom-0 left-0 w-[112%] h-full text-[var(--accent-teal)] opacity-20"
        >
          <path
            d="M0 44 Q 210 18 430 44 T 870 42 T 1200 46 L 1200 90 L 0 90 Z"
            fill="currentColor"
          />
        </svg>
        <svg
          viewBox="0 0 1200 90"
          preserveAspectRatio="none"
          className="summer-wave-layer-b absolute bottom-0 left-0 w-[112%] h-full text-[var(--surface-well)] opacity-60"
        >
          <path
            d="M0 58 Q 260 36 560 58 T 1040 54 T 1200 58 L 1200 90 L 0 90 Z"
            fill="currentColor"
          />
        </svg>
        <svg
          viewBox="0 0 1200 90"
          preserveAspectRatio="none"
          className="absolute bottom-0 left-0 w-full h-full text-[var(--surface-well)] opacity-90"
        >
          <path
            d="M0 70 Q 320 56 640 70 T 1200 68 L 1200 90 L 0 90 Z"
            fill="currentColor"
          />
        </svg>
      </div>
    </div>
  );
}
