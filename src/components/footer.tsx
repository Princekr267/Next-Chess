"use client";

import Link from "next/link";
import { Palette } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { Crystal } from "@/components/festive/Crystal";
import { useReportProblem } from "@/components/report/ReportProblemProvider";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { EvergreenEmblem } from "@/components/themes/EvergreenEmblem";
import { SunTile } from "@/components/themes/SunTile";
import { useTheme } from "@/components/themes/ThemeProvider";
import { getThemeDefinition } from "@/lib/themes/registry";
import { THEME_VOICES } from "@/lib/themes/voice";

/**
 * Architectural colophon footer customised per theme material:
 * - Merged theme entrypoint (`Theme: <name>` -> Picker with Auto, live themes,
 *   Classic, Reduce effects, and Reduce motion)
 * - Compact single-row layout (`<= 4` items, zero redundant links, `>= 44 px` taps)
 */
export function Footer() {
  const { data: session, isPending } = authClient.useSession();
  const isSignedIn = Boolean(session?.user);
  const { openReport } = useReportProblem();
  const { reduceMotion, toggleReduceMotion } = useReduceMotionPreference();
  const { isMounted, themeId, openThemePicker } = useTheme();

  const resolvedId = isMounted ? themeId : "classic";
  const activeDef = getThemeDefinition(resolvedId);
  const voiceGreeting = THEME_VOICES[resolvedId].greeting;

  return (
    <footer
      data-theme-footer={resolvedId}
      className="theme-footer relative overflow-hidden mt-auto px-5 sm:px-8 py-5 bg-[var(--surface-footer)] border-t border-[var(--surface-panel-border)]"
    >
      {resolvedId === "summer" && (
        <svg
          data-testid="summer-footer-dunes"
          viewBox="0 0 1200 40"
          preserveAspectRatio="none"
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 w-full h-7 opacity-30"
        >
          <path
            d="M0 24 Q 240 6 520 22 T 1000 18 T 1200 24 L 1200 40 L 0 40 Z"
            fill="var(--lagoon-aqua)"
            className="summer-footer-wave"
          />
          <path
            d="M0 30 Q 300 14 620 28 T 1200 26 L 1200 40 L 0 40 Z"
            fill="var(--sand-dune)"
          />
          <path
            d="M0 35 Q 340 24 680 34 T 1200 32 L 1200 40 L 0 40 Z"
            fill="var(--sand-dune)"
          />
        </svg>
      )}
      <div className="relative z-10 max-w-6xl mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        {/* Left: Theme-crafted architectural plate */}
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className="theme-footer-emblem w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-[var(--accent-brand)]/35 bg-[var(--surface-panel-dark)] text-[var(--ink-gold)]"
          >
            {resolvedId === "frost" ? (
              <Crystal seed="footer-crest" depth={2} size={20} />
            ) : resolvedId === "evergreen" ? (
              <EvergreenEmblem size={20} />
            ) : resolvedId === "summer" ? (
              <SunTile size={20} />
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="currentColor"
                aria-hidden="true"
              >
                <path d="M12 3a2.75 2.75 0 0 0-2.75 2.75c0 1 .55 1.88 1.36 2.35-.72.42-1.26 1.07-1.45 1.85h5.68c-.19-.78-.73-1.43-1.45-1.85A2.74 2.74 0 0 0 14.75 5.75 2.75 2.75 0 0 0 12 3Zm-2.5 8.5-.9 4.5h6.8l-.9-4.5h-5Zm-2.5 6v2.25A1.25 1.25 0 0 0 8.25 21h7.5A1.25 1.25 0 0 0 17 19.75V17.5H7Z" />
              </svg>
            )}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-black tracking-tight text-[var(--ink-light)] flex items-center gap-2">
              <span>Next-Chess</span>
              <span className="text-[11px] font-semibold text-[var(--ink-dark-muted)]">
                © {new Date().getFullYear()}
              </span>
            </p>
            <p className="text-[11px] font-medium text-[var(--ink-dark-muted)] truncate">
              {voiceGreeting}
            </p>
          </div>
        </div>

        {/* Right: Compact 4-item controls bar (>= 44 px targets) */}
        <nav
          aria-label="Footer controls"
          className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs font-bold text-[var(--ink-dark-muted)]"
        >
          <button
            type="button"
            onClick={openThemePicker}
            aria-label={`Theme: ${activeDef.name}`}
            className="theme-footer-trigger min-h-[44px] px-3.5 py-2 rounded-xl border border-[var(--accent-brand)]/40 bg-[var(--surface-panel-dark)] hover:bg-[var(--clay-bg-raised)] text-[var(--ink-light)] inline-flex items-center gap-2 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2"
          >
            <Palette className="w-3.5 h-3.5 text-[var(--ink-gold)] shrink-0" aria-hidden="true" />
            <span>Theme: {activeDef.name}</span>
          </button>

          <button
            type="button"
            onClick={() => openReport()}
            className="min-h-[44px] px-3 py-2 rounded-xl hover:text-[var(--ink-gold)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2"
          >
            Report a problem
          </button>

          <button
            type="button"
            aria-pressed={reduceMotion}
            onClick={toggleReduceMotion}
            className="min-h-[44px] px-3 py-2 rounded-xl hover:text-[var(--ink-gold)] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2"
          >
            Reduce motion: {reduceMotion ? "On" : "Off"}
          </button>

          {isSignedIn ? (
            <>
              <Link
                href="/friends"
                className="min-h-[44px] px-3 py-2 inline-flex items-center hover:text-[var(--ink-gold)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2 rounded-xl"
              >
                Friends
              </Link>
              <Link
                href="/profile"
                className="min-h-[44px] px-3 py-2 inline-flex items-center hover:text-[var(--ink-gold)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2 rounded-xl"
              >
                Profile
              </Link>
            </>
          ) : (
            !isPending && (
              <Link
                href="/sign-in"
                className="min-h-[44px] px-3 py-2 inline-flex items-center hover:text-[var(--ink-gold)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2 rounded-xl"
              >
                Sign In
              </Link>
            )
          )}
        </nav>
      </div>
    </footer>
  );
}
