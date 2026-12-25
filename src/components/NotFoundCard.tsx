"use client";

import Link from "next/link";
import { ThemeEmptyGlyph } from "@/components/themes/subpages/ThemeSubpageGlyphs";
import { ThemeCard, ThemeCardPage } from "@/components/themes/forms/ThemeCard";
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
    <ThemeCardPage>
      <ThemeCard className="text-center">
        <div className="mk-medal" aria-hidden="true">
          <ThemeEmptyGlyph seed="not-found" size={36} />
        </div>
        <h1 className="mk-title">{headline}</h1>
        <p className="mk-lead">
          Illegal move (404). That page is not on the board. It may have moved, or the link might be outdated.
        </p>
        <div className="mt-7 flex flex-col gap-3.5">
          <Link href="/play" className="camp-btn camp-btn-yellow min-h-[50px] w-full">
            Choose a game mode
          </Link>
          <Link href="/" className="camp-btn camp-btn-white min-h-[46px] w-full text-sm">
            Return home
          </Link>
        </div>
      </ThemeCard>
    </ThemeCardPage>
  );
}
