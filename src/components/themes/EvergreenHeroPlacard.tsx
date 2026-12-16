"use client";

import { THEME_VOICES } from "@/lib/themes/voice";
import { EvergreenEmblem } from "./EvergreenEmblem";
import { useTheme } from "./ThemeProvider";

/**
 * Brass-bracketed Evergreen Hero Placard rendered beside the Home status pill
 * only while Evergreen is active (zero layout impact on other themes).
 */
export function EvergreenHeroPlacard() {
  const { isMounted, themeId } = useTheme();

  if (!isMounted || themeId !== "evergreen") return null;

  return (
    <div
      data-testid="evergreen-hero-placard"
      className="inline-flex items-center gap-2 px-3 py-1 rounded-xl bg-[var(--clay-bg-surface)] border border-[var(--accent-brand)]/45 text-[var(--ink-light)] text-[11px] font-bold"
    >
      <EvergreenEmblem size={18} className="text-[var(--ink-gold)]" />
      <span>{THEME_VOICES.evergreen.greeting}</span>
    </div>
  );
}

/**
 * Single centered 180-degree overhead card-room lamp cone above the Hero
 * baize board (static optical falloff, zero blur filter glow).
 */
export function EvergreenLampOverlay() {
  const { isMounted, themeId } = useTheme();

  if (!isMounted || themeId !== "evergreen") return null;

  return (
    <div
      aria-hidden="true"
      data-testid="evergreen-lamp-cone"
      className="evergreen-lamp-cone absolute inset-1.5 rounded-xl sm:rounded-2xl pointer-events-none z-20"
    />
  );
}
