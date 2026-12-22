"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { PlayModeLink } from "@/components/PlayModeLink";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { LANDING_BOT_TIERS, LANDING_FEATURES } from "@/lib/landing-content";
import "./monsoon.css";
import { MonsoonLanternAndDrops, MonsoonWaterStrip } from "../../touches/MonsoonTouches";
import { LandingBoard } from "../shared/LandingBoard";
import { SpatialChessHero } from "../shared/SpatialChessHero";

const NOOP_SUB = () => () => {};
function getDomReduced(): boolean {
  if (typeof window === "undefined") return false;
  const root = document.documentElement;
  return (
    root.dataset.reduceMotion === "true" ||
    root.dataset.reduceEffects === "true" ||
    (typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}

/**
 * Monsoon (`monsoon`) — Full-bleed 3D rain-courtyard world matching Solstice's spatial craft.
 * - Chapter 0: 3D pine & travertine Staunton board above a rippling rain puddle shader
 *   with falling diagonal rain streaks and warm brass streetlamp lighting, backed by a
 *   subtle full-bleed `MONSOON` watermark (no rectangular box!).
 * - Below: open playable `LandingBoard` + bare hairline feature index (zero boxed cards).
 */
export function MonsoonLanding() {
  const { reduceMotion } = useReduceMotionPreference();
  const theme = useThemeOptional();
  const domReduced = useSyncExternalStore(NOOP_SUB, getDomReduced, () => false);
  const reduced = Boolean(reduceMotion || theme?.reduceEffects || domReduced);
  const puzzlesFeature = LANDING_FEATURES.find((f) => f.disabled);

  return (
    <div className="spatial-home-root monsoon-landing">
      <SpatialChessHero
        themeId="monsoon"
        reducedMotion={reduced}
        watermark="MONSOON"
        boardSectionId="monsoon-board"
        stageBackdrop={<MonsoonLanternAndDrops reducedMotion={reduced} />}
        stageOverlay={<MonsoonWaterStrip variant="hero" reducedMotion={reduced} />}
      />

      {/* Open playable-board band (zero enclosing card box) */}
      <section
        id="monsoon-board"
        aria-labelledby="monsoon-board-heading"
        className="spatial-board-band"
      >
        <div className="spatial-board-inner">
          <div className="spatial-board-copy">
            <h2
              id="monsoon-board-heading"
              className="text-3xl sm:text-5xl font-light tracking-tight leading-[1.06] text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Calm chess in the evening rain.
            </h2>
            <p className="text-base text-[var(--ink-dark-muted)] max-w-[46ch] leading-relaxed">
              Move a piece across the pine board right now against local Stockfish — no account required.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <PlayModeLink href="/play?mode=bot" mode="bot" className="spatial-cta-primary">
                <span>Spar vs Bot</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </PlayModeLink>
              <PlayModeLink href="/play?mode=local" mode="local" className="spatial-cta-ghost">
                <span>Pass &amp; Play</span>
              </PlayModeLink>
            </div>
          </div>

          <div className="spatial-board-slot">
            <LandingBoard />
          </div>
        </div>
      </section>

      {/* Open hairline weather & feature index (zero cards) */}
      <section
        aria-labelledby="monsoon-index-heading"
        className="spatial-open-band space-y-4"
      >
        <h2
          id="monsoon-index-heading"
          className="text-3xl sm:text-4xl font-light tracking-tight text-[var(--ink-light)] pb-4"
          style={{ fontFamily: "var(--font-display)" }}
        >
          From drizzle to clearing
        </h2>

        <div className="spatial-open-row">
          <span className="col-span-4 text-sm font-bold text-[var(--ink-gold)]">01 · Stockfish bots</span>
          <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">
            {LANDING_BOT_TIERS.map((t) => `${t.label} (${t.ratingLabel})`).join(" · ")}
          </p>
          <Link href="/play?mode=bot" className="col-span-2 text-sm font-bold text-[var(--ink-light)] hover:text-[var(--ink-gold)] lg:text-right">
            Play →
          </Link>
        </div>

        <div className="spatial-open-row">
          <span className="col-span-4 text-sm font-bold text-[var(--ink-gold)]">02 · Private duels</span>
          <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">
            Six-character room codes with live clocks, takeback requests, draw offers, and Elo tracking.
          </p>
          <Link href="/play?mode=friend" className="col-span-2 text-sm font-bold text-[var(--ink-light)] hover:text-[var(--ink-gold)] lg:text-right">
            Invite →
          </Link>
        </div>

        <div className="spatial-open-row">
          <span className="col-span-4 text-sm font-bold text-[var(--ink-gold)]">03 · Replay &amp; analysis</span>
          <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">
            Inspect completed games move by move with PGN replay and turning-point evaluation in History.
          </p>
          <Link href="/history" className="col-span-2 text-sm font-bold text-[var(--ink-light)] hover:text-[var(--ink-gold)] lg:text-right">
            Open →
          </Link>
        </div>

        {puzzlesFeature && (
          <div className="spatial-open-row opacity-70">
            <span className="col-span-4 text-sm font-bold text-[var(--ink-dark-muted)]">{puzzlesFeature.title}</span>
            <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">{puzzlesFeature.description}</p>
            <span className="col-span-2 text-xs font-bold uppercase tracking-wider text-[var(--ink-dark-muted)] lg:text-right">
              {puzzlesFeature.badge}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
