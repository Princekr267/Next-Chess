"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { generateWinterSpecks } from "@/lib/winter-specks";
import { useFestiveState } from "./useFestiveState";

/**
 * Hydration-safe root synchronizer for the winter theme (Dec 1 .. Jan 7).
 * Updates documentElement dataset attributes only after mount so seasonal CSS tokens
 * (ice surfaces, snow caps, frost corners, ice board) apply with CLS 0.
 *
 * Also renders subtle, sparse CSS-only lower-area drift specks strictly on calm screens
 * (never on /play or during active games/focus mode), paused when document.hidden.
 */
export function FestiveLayer() {
  const pathname = usePathname();
  const { isMounted, isActive, isIceBoardActive } = useFestiveState();
  const [isHidden, setIsHidden] = useState(false);

  const specks = useMemo(() => generateWinterSpecks("next-chess-specks"), []);

  useEffect(() => {
    if (!isMounted) return;
    const root = document.documentElement;

    if (isActive) {
      root.dataset.winterTheme = "true";
    } else {
      delete root.dataset.winterTheme;
    }

    if (isIceBoardActive) {
      root.dataset.iceBoard = "true";
    } else {
      delete root.dataset.iceBoard;
    }

    return () => {
      delete root.dataset.winterTheme;
      delete root.dataset.iceBoard;
    };
  }, [isMounted, isActive, isIceBoardActive]);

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
