"use client";

import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { PlayModeLink } from "@/components/PlayModeLink";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { LandingBoard } from "@/components/themes/landing/shared/LandingBoard";
import { SummerCards } from "./SummerCards";
import { SummerHero } from "./SummerHero";
import "./summer.css";

/**
 * Full Solstice (Summer) landing experience:
 * - Chapter 0: scroll-driven 3D island hero (Three.js lazy-loaded only on Summer).
 * - Chapter 1: playable `LandingBoard` on a sunlit poolside ledge directly below
 *   (scroll handoff — never overlaid on the WebGL canvas).
 * - Chapter 2: asymmetric feature cards filtered by the hero search pill.
 */
export function SummerHomeExperience() {
  const [query, setQuery] = useState("");
  const { reduceMotion } = useReduceMotionPreference();
  const theme = useThemeOptional();
  const isReduced = Boolean(reduceMotion || theme?.reduceEffects);

  useEffect(() => {
    let disposeSync: (() => void) | null = null;
    let cancelled = false;
    void import("@/lib/themes/sun-cycle").then((mod) => {
      if (cancelled) return;
      disposeSync = mod.mountSunCycleSync();
    });
    return () => {
      cancelled = true;
      disposeSync?.();
    };
  }, []);

  const handleSearchSubmit = () => {
    const target = document.getElementById("summer-features");
    if (!target) return;
    target.scrollIntoView({ behavior: isReduced ? "auto" : "smooth" });
  };

  return (
    <div className="summer-home-root">
      <SummerHero
        query={query}
        onQueryChange={setQuery}
        onSearchSubmit={handleSearchSubmit}
        reducedMotion={isReduced}
      />

      {/* Chapter 1 — playable board handed off below the 3D island */}
      <section
        id="summer-board"
        aria-labelledby="summer-board-heading"
        className="summer-board-section"
      >
        <div className="summer-board-grid">
          <div className="summer-board-copy">
            <p className="summer-eyebrow">
              <span className="summer-eyebrow-rule" aria-hidden="true" />
              <span>Chapter 01 · On the deck</span>
            </p>
            <h2 id="summer-board-heading" className="summer-board-heading">
              Play an opening in the sun
            </h2>
            <p className="summer-board-lead">
              No sign-up and no wait. Move a white piece directly on this ceramic board and the browser Stockfish worker answers right back.
            </p>
            <div className="summer-board-actions">
              <PlayModeLink
                href="/play?mode=bot"
                mode="bot"
                className="summer-action-btn inline-flex items-center gap-2"
              >
                <span>Spar vs Bot</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </PlayModeLink>
              <PlayModeLink
                href="/play?mode=local"
                mode="local"
                className="summer-secondary-btn"
              >
                <span>Pass &amp; Play</span>
              </PlayModeLink>
            </div>
          </div>

          <div className="summer-board-ledge">
            <LandingBoard />
          </div>
        </div>
      </section>

      <SummerCards query={query} onClearQuery={() => setQuery("")} />
    </div>
  );
}
