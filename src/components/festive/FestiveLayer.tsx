"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { mountThemeFx } from "@/lib/themes/fx";
import { generateWinterSpecks } from "@/lib/winter-specks";
import { useFestiveState } from "./useFestiveState";

/**
 * Hydration-safe root synchronizer for active theme attributes & registered effects.
 * Updates documentElement `[data-theme]`, `<meta name="theme-color">`, and Frost
 * calm-screen CSS specks cleanly without leaks across theme switches.
 */
export function FestiveLayer() {
  const pathname = usePathname();
  const { isMounted, isActive } = useFestiveState();
  const [isHidden, setIsHidden] = useState(false);

  const specks = useMemo(() => generateWinterSpecks("next-chess-specks"), []);

  useEffect(() => {
    if (!isMounted) return;
    return mountThemeFx(isActive ? "frost" : "classic");
  }, [isMounted, isActive]);

  useEffect(() => {
    if (!isMounted || !isActive) return;

    const onVisibilityChange = () => {
      setIsHidden(document.hidden);
    };

    if (document.hidden) {
      queueMicrotask(onVisibilityChange);
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [isMounted, isActive]);

  const isCalmScreen = !pathname?.startsWith("/play");

  if (!isMounted || !isActive || !isCalmScreen) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      data-testid="winter-specks-layer"
      data-paused={isHidden ? "true" : "false"}
      className="winter-specks-layer fixed inset-0 z-0 pointer-events-none overflow-hidden"
    >
      {specks.map((speck) => (
        <span
          key={speck.id}
          className={`winter-speck ${speck.showOnMobile ? "block" : "hidden sm:block"}`}
          style={
            {
              left: `${speck.leftPct}%`,
              top: `${speck.topPct}%`,
              width: `${speck.sizePx}px`,
              height: `${speck.sizePx}px`,
              "--speck-opacity": speck.opacity,
              "--drift-x": `${speck.driftXPx}px`,
              "--drift-y": `${speck.driftYPx}px`,
              "--drift-dur": `${speck.durationSec}s`,
              "--drift-delay": `${speck.delaySec}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
