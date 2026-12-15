"use client";

import { useEffect, useState } from "react";
import { THEME_VOICES } from "@/lib/themes/voice";
import { HearthEmblem } from "./HearthEmblem";
import { useTheme } from "./ThemeProvider";

/**
 * Stitched-leather Hearth Hero Badge rendered beside the Home status pill
 * only while the Hearth theme is active (zero layout shift on other themes).
 */
export function HearthHeroPad() {
  const { isMounted, themeId } = useTheme();

  if (!isMounted || themeId !== "hearth") return null;

  return (
    <div
      data-testid="hearth-hero-pad"
      className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[var(--clay-bg-surface)] border border-[var(--accent-brand)]/45 text-[var(--ink-light)] text-[11px] font-bold"
      style={{
        outline: "1px dashed var(--accent-brand)",
        outlineOffset: "-4px",
      }}
    >
      <HearthEmblem size={18} className="text-[var(--ink-gold)]" />
      <span>{THEME_VOICES.hearth.greeting}</span>
    </div>
  );
}

/**
 * Single warm raking corner-lamp sheen layered above the Home hero board
 * only while Hearth is active (zero glow blur, zero particles, pauses on hidden tab).
 */
export function HearthBoardLampOverlay() {
  const { isMounted, themeId } = useTheme();
  const [isHidden, setIsHidden] = useState(false);

  const isHearth = isMounted && themeId === "hearth";

  useEffect(() => {
    if (!isHearth) return;
    const onVisibility = () => setIsHidden(document.hidden);
    if (document.hidden) queueMicrotask(onVisibility);
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [isHearth]);

  if (!isHearth) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="hearth-lamp-sheen"
      data-paused={isHidden ? "true" : "false"}
      className="hearth-lamp-sheen absolute inset-1.5 rounded-xl sm:rounded-2xl pointer-events-none z-20"
    />
  );
}
