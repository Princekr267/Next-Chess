"use client";

import type { ReactNode } from "react";
import { LANDING_THEME_HEADLINES } from "@/lib/landing-content";
import { THEME_LIST } from "@/lib/themes/registry";
import "@/lib/scroll/primitives.css";
import { useThemeOptional } from "./ThemeProvider";
import { LANDING_REGISTRY } from "./landing/registry";

/**
 * Renders the active theme's lazily loaded landing experience from `LANDING_REGISTRY`.
 * Before hydration (`!theme?.isMounted`), shows a zero-flash SSR shell whose matching
 * headline variant is selected purely by CSS `[data-theme]` set by `init-script.ts`
 * so saved non-Hearth themes never flash Hearth copy on reload.
 */
export function HomeSeasonView({ children }: { children?: ReactNode }) {
  void children;
  const theme = useThemeOptional();

  if (!theme?.isMounted) {
    return (
      <section
        aria-label="Next-Chess"
        className="w-full min-h-[100svh] bg-[var(--clay-bg)] text-[var(--ink-light)] flex items-center justify-center px-6 py-20"
      >
        <div className="max-w-2xl w-full text-center space-y-4">
          {THEME_LIST.map((entry) => {
            const copy = LANDING_THEME_HEADLINES[entry.id];
            return (
              <div
                key={entry.id}
                data-headline-theme={entry.id}
                className="landing-theme-headline space-y-3"
              >
                <p className="text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                  {copy.eyebrow}
                </p>
                <h1
                  className="text-3xl sm:text-5xl font-black tracking-tight leading-tight text-[var(--ink-light)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {copy.title}
                </h1>
                <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)] max-w-xl mx-auto">
                  {copy.lead}
                </p>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  const EntryComponent = LANDING_REGISTRY[theme.themeId].Component;
  return <EntryComponent />;
}
