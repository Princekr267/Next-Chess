"use client";

import React, { useState } from "react";
import { useTheme } from "@/components/themes/ThemeProvider";
import { ThemeSceneThumbnail } from "@/components/themes/ThemeSceneThumbnail";
import { THEME_LIST } from "@/lib/themes/registry";
import type { ThemeId } from "@/lib/themes/types";

interface ThemeStripProps {
  className?: string;
}

/**
 * Interactive 4-theme switcher strip shared across landing experiences.
 * - Clicking switches the live theme via `selectThemeChoice` (persisted, crossfades audio).
 * - Preserves scroll position and announces the switch via `aria-live="polite"`.
 * - Reuses the illustrated clay `ThemeSceneThumbnail` scenes (zero extra asset cost).
 */
export function ThemeStrip({ className = "" }: ThemeStripProps) {
  const { themeId, selectThemeChoice } = useTheme();
  const [announcement, setAnnouncement] = useState("");

  const handleSelect = (id: ThemeId, name: string) => {
    const savedY = typeof window !== "undefined" ? window.scrollY : 0;
    selectThemeChoice(id);
    setAnnouncement(`Switched theme to ${name}.`);
    if (typeof window !== "undefined") {
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: savedY, behavior: "auto" });
      });
    }
  };

  return (
    <div className={`w-full max-w-6xl mx-auto ${className}`}>
      <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
        <div>
          <span className="camp-badge camp-badge-yellow mb-2">
            Four atmospheres
          </span>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--ink-light)]">
            Switch the room anytime
          </h2>
        </div>
        <p className="text-xs sm:text-sm font-medium text-[var(--ink-dark-muted)] max-w-md">
          Each theme changes the board material, light direction, scroll mood, and synthesized soundscape.
        </p>
      </div>

      <div
        role="radiogroup"
        aria-label="Choose room theme"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4"
      >
        {THEME_LIST.map((theme) => {
          const isActive = themeId === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={isActive}
              aria-label={`Switch to ${theme.name} theme`}
              onClick={() => handleSelect(theme.id, theme.name)}
              className={`group/thumb min-h-[44px] text-left rounded-2xl p-3 border transition-[border-color,background-color] duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2 ${
                isActive
                  ? "border-[var(--accent-brand)] bg-[var(--clay-bg-raised)]"
                  : "border-[var(--surface-panel-border)] bg-[var(--clay-bg-surface)] hover:border-[var(--accent-brand)]/70"
              }`}
              style={{ boxShadow: "var(--clay-shadow-raised)" }}
            >
              <ThemeSceneThumbnail themeId={theme.id} />
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <span className="text-sm font-black text-[var(--ink-light)]">
                  {theme.name}
                </span>
                {isActive && (
                  <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--accent-brand)] text-[var(--ink-dark)]">
                    Active
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs font-medium text-[var(--ink-dark-muted)] line-clamp-2">
                {theme.blurb}
              </p>
            </button>
          );
        })}
      </div>

      <p className="sr-only" aria-live="polite">
        {announcement}
      </p>
    </div>
  );
}
