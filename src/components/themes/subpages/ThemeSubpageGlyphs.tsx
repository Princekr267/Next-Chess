"use client";

import { Crystal } from "@/components/festive/Crystal";
import { useThemeOptional } from "@/components/themes/ThemeProvider";

/**
 * Shared theme-aware empty-state and loading glyphs for sub-pages (/history,
 * /profile, 404, auth). Pure inline SVG + CSS variables (zero hex literals,
 * zero emojis, zero raster assets).
 */
export function ThemeEmptyGlyph({
  size = 48,
  seed = "subpage-empty",
  className = "",
}: {
  size?: number;
  seed?: string;
  className?: string;
}) {
  const theme = useThemeOptional();
  const id = theme?.isMounted ? theme.themeId : "classic";

  if (id === "frost") {
    return (
      <Crystal
        seed={seed}
        depth={2}
        size={size}
        className={`mx-auto text-[var(--ink-dark)] ${className}`}
      />
    );
  }

  if (id === "monsoon") {
    /* Lone umbrella + falling droplet */
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        data-theme-glyph="monsoon-umbrella"
        className={`mx-auto ${className}`}
      >
        <path
          d="M12 31 C12 18, 21 10, 32 10 C43 10, 52 18, 52 31 Q46 27 42 31 Q37 27 32 31 Q27 27 22 31 Q18 27 12 31 Z"
          fill="var(--accent-brand)"
          stroke="var(--ink-dark)"
          strokeWidth="2.2"
          strokeLinejoin="round"
        />
        <path
          d="M32 7 V10 M32 31 V46 C32 50 28 52 25 50 C23 49 23 46 24 45"
          stroke="var(--ink-dark)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M47 41 C47 41 43 46 43 49 C43 51.2 44.8 53 47 53 C49.2 53 51 51.2 51 49 C51 46 47 41 47 41 Z"
          fill="var(--ink-muted)"
          opacity="0.72"
          className="monsoon-empty-drop"
        />
      </svg>
    );
  }

  if (id === "summer") {
    /* Glazed ceramic pool-teal & coral sun-tile medallion */
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        data-theme-glyph="solstice-tile"
        className={`mx-auto ${className}`}
      >
        <rect
          x="10"
          y="10"
          width="44"
          height="44"
          rx="12"
          fill="var(--surface-panel-dark)"
          stroke="var(--accent-brand)"
          strokeWidth="2.5"
        />
        <rect
          x="18"
          y="18"
          width="14"
          height="14"
          rx="3"
          fill="var(--board-sq-dark)"
        />
        <rect
          x="32"
          y="32"
          width="14"
          height="14"
          rx="3"
          fill="var(--board-sq-dark)"
        />
        <circle cx="39" cy="25" r="6" fill="var(--accent-brand)" />
        <path
          d="M17 44 Q24 40 31 44"
          stroke="var(--ink-gold)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  /* Hearth (classic): carved knight silhouette on brass plinth */
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      data-theme-glyph="hearth-knight"
      className={`mx-auto ${className}`}
    >
      <path
        d="M44 52 H20 V47 H44 V52 Z M38 14 L43 20 L39 23 L43 30 V35 H39 L36 42 H41 V45 H23 V42 H28 L25 34 C22 33 20 30 20 27 C20 21 25 16 31 15 L29 14 H38 Z"
        fill="var(--ink-dark)"
        opacity="0.88"
      />
      <rect x="14" y="53" width="36" height="4" rx="2" fill="var(--accent-brand)" />
    </svg>
  );
}

export function ThemeLoadingGlyph({
  size = 32,
  seed = "subpage-loading",
}: {
  size?: number;
  seed?: string;
}) {
  const theme = useThemeOptional();
  const id = theme?.isMounted ? theme.themeId : "classic";

  if (id === "frost") {
    return (
      <div className="w-12 h-12 rounded-2xl bg-[var(--surface-panel-dark)] border border-[var(--surface-panel-border)] flex items-center justify-center text-[var(--ink-light)]">
        <Crystal seed={seed} spin size={size} />
      </div>
    );
  }

  if (id === "monsoon") {
    return (
      <div
        className="w-12 h-12 rounded-2xl bg-[var(--surface-panel-dark)] border border-[var(--surface-panel-border)] flex items-center justify-center"
        aria-hidden="true"
      >
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className="monsoon-loader-drop">
          <circle cx="18" cy="24" r="9" stroke="var(--ink-gold)" strokeWidth="1.8" opacity="0.55" />
          <path
            d="M18 6 C18 6 12 14 12 19 C12 22.3 14.7 25 18 25 C21.3 25 24 22.3 24 19 C24 14 18 6 18 6 Z"
            fill="var(--ink-light)"
            opacity="0.88"
          />
        </svg>
      </div>
    );
  }

  if (id === "summer") {
    return (
      <div
        className="w-12 h-12 rounded-2xl bg-[var(--surface-panel-dark)] border border-[var(--accent-brand)]/40 flex items-center justify-center"
        aria-hidden="true"
      >
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className="solstice-loader-ring">
          <circle cx="18" cy="18" r="12" stroke="var(--surface-panel-border)" strokeWidth="3.5" />
          <path
            d="M18 6 A12 12 0 0 1 30 18"
            stroke="var(--accent-brand)"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className="hearth-clock-loader w-12 h-12 rounded-2xl bg-[var(--surface-canvas-top)] border border-[var(--accent-brand)]/60 flex items-center justify-center text-[var(--ink-dark)]"
      aria-hidden="true"
    >
      <svg width={size - 6} height={size - 6} viewBox="0 0 24 24" fill="none">
        <circle cx="12" cy="13" r="8" stroke="currentColor" strokeWidth="2" />
        <path d="M12 9 V13 L15 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        <path d="M9 2 H15" stroke="var(--accent-brand)" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </div>
  );
}
