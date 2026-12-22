"use client";

import Link from "next/link";
import { ThemeEmptyGlyph } from "@/components/themes/subpages/ThemeSubpageGlyphs";
import { useTheme } from "@/components/themes/ThemeProvider";
import { THEME_VOICES } from "@/lib/themes/voice";

/**
 * Theme-aware 404 panel using semantic palette tokens, hue-tinted shadows
 * (zero `#000000`), and the active theme's custom emblem & voice headline.
 */
export function NotFoundCard() {
  const { isMounted, themeId } = useTheme();
  const activeId = isMounted ? themeId : "classic";
  const headline = THEME_VOICES[activeId].notFoundHeadline;

  return (
    <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-12">
      <div className="hearth-auth-card camp-card-canvas snow-cap snow-cap-dialog frost-corners max-w-md w-full p-8 text-center relative">
        <div className="relative z-2">
          <div className="mb-4">
            <span className="camp-badge camp-badge-orange text-xs px-4 py-1">
              Illegal move (404)
            </span>
          </div>

          <div
            className="w-16 h-16 rounded-2xl bg-[var(--surface-canvas-top)] flex items-center justify-center mx-auto mb-4 border border-[var(--accent-brand)]/40"
            style={{ boxShadow: "var(--clay-shadow-badge)" }}
            aria-hidden="true"
          >
            <ThemeEmptyGlyph seed="not-found" size={38} />
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-[var(--ink-dark)] mb-2">
            {headline}
          </h1>
          <p className="text-[var(--ink-muted)] text-xs sm:text-sm font-medium leading-relaxed mb-6">
            That page is not on the board. It may have moved or the link might be outdated.
          </p>

          <div className="flex flex-col gap-2.5">
            <Link
              href="/modes"
              className="camp-btn camp-btn-yellow min-h-[44px] w-full py-3 text-sm font-black text-center flex items-center justify-center"
            >
              Choose Game Mode
            </Link>
            <Link
              href="/"
              className="camp-btn camp-btn-white min-h-[44px] w-full py-2.5 text-xs font-bold text-center flex items-center justify-center"
            >
              Return to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
