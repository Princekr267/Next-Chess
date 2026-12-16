"use client";

import Link from "next/link";
import { Crystal } from "@/components/festive/Crystal";
import { EvergreenEmblem } from "@/components/themes/EvergreenEmblem";
import { SunTile } from "@/components/themes/SunTile";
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
      <div className="camp-card-canvas snow-cap snow-cap-dialog frost-corners max-w-md w-full p-8 text-center relative">
        <div className="relative z-2">
          <div className="mb-4">
            <span className="camp-badge camp-badge-orange text-xs px-4 py-1">
              Illegal move (404)
            </span>
          </div>

          <div
            className="w-16 h-16 rounded-2xl bg-[var(--surface-panel-dark)] text-[var(--ink-gold)] flex items-center justify-center mx-auto mb-4 border border-[var(--accent-brand)]/40"
            style={{ boxShadow: "var(--clay-shadow-badge)" }}
            aria-hidden="true"
          >
            {activeId === "frost" ? (
              <Crystal seed="not-found" depth={2} size={34} />
            ) : activeId === "evergreen" ? (
              <EvergreenEmblem size={34} />
            ) : activeId === "summer" ? (
              <SunTile size={34} />
            ) : (
              <svg
                width="30"
                height="30"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M19 22H5v-2h14v2ZM15.5 3 18 5.5l-1.5 1.5L18 9v3h-2l-1.5 3h2.5v2H7v-2h2.5L8 12c-1.1 0-2-.9-2-2 0-2.5 2-4.7 4.7-5.5L10 3h5.5Z" />
              </svg>
            )}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-[var(--ink-dark)] mb-2">
            {headline}
          </h1>
          {activeId === "summer" && (
            <svg
              data-testid="summer-dry-pool"
              viewBox="0 0 220 34"
              width="220"
              height="34"
              aria-hidden="true"
              className="mx-auto mb-3 opacity-85"
            >
              <rect
                x="6"
                y="4"
                width="208"
                height="26"
                rx="10"
                fill="var(--sand-dune)"
                stroke="var(--glaze-white)"
                strokeWidth="3"
              />
              <line x1="18" y1="13" x2="202" y2="13" stroke="var(--pool-teal)" strokeOpacity="0.24" strokeWidth="1" />
              <line x1="18" y1="21" x2="202" y2="21" stroke="var(--pool-teal)" strokeOpacity="0.24" strokeWidth="1" />
              <circle cx="110" cy="24" r="3" fill="var(--bisque-edge)" fillOpacity="0.65" />
            </svg>
          )}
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
