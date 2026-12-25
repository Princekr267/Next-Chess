"use client";

import { useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { PlayModeLink } from "@/components/PlayModeLink";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { LANDING_BOT_TIERS, LANDING_FEATURES } from "@/lib/landing-content";
import {
  EVAL_SWING_THRESHOLD,
  isMajorEvalSwing,
  SAMPLE_EVAL_POINTS,
} from "@/lib/themes/frost-story";
import { createIcicleFringe } from "@/lib/themes/frost/icicles";
import "./frost.css";
import { IcicleFringeArt } from "../../frost/IcicleFringeArt";
import { FrostHeroIcicles, FrostIceSheet } from "../../touches/FrostTouches";
import { LandingBoard } from "../shared/LandingBoard";
import { SpatialChessHero } from "../shared/SpatialChessHero";

const SHELF_FRINGE = createIcicleFringe({ width: 1120, seed: 8, ledge: 13, maxLength: 78, crown: 16 });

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

function buildEvalPath() {
  const w = 760;
  const h = 190;
  const padX = 24;
  const padY = 24;
  const chartW = w - padX * 2;
  const chartH = h - padY * 2;
  const coords = SAMPLE_EVAL_POINTS.map((pt, i) => {
    const x = padX + (i / (SAMPLE_EVAL_POINTS.length - 1)) * chartW;
    const clamped = Math.max(-6, Math.min(6, pt.evalPawns));
    const y = padY + chartH / 2 - (clamped / 6) * (chartH / 2);
    return { ...pt, x, y, swing: isMajorEvalSwing(i) };
  });
  const path = coords.map((c, i) => `${i === 0 ? "M" : "L"} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(" ");
  return { w, h, midY: padY + chartH / 2, path, coords };
}

/**
 * Frost (`frost`) — Full-bleed 3D winter window world matching Solstice's spatial craft.
 * - Chapter 0: 3D slate & alabaster Staunton board over glacial ice disc + falling snow
 *   playing the Ruy Lopez as you scroll into warm amber window light.
 * - Below: open playable `LandingBoard` + borderless sample evaluation crack trace
 *   + open typographic feature index (zero boxed SaaS card grids).
 */
export function FrostLanding() {
  const { reduceMotion } = useReduceMotionPreference();
  const theme = useThemeOptional();
  const domReduced = useSyncExternalStore(NOOP_SUB, getDomReduced, () => false);
  const reduced = Boolean(reduceMotion || theme?.reduceEffects || domReduced);
  const evalChart = useMemo(() => buildEvalPath(), []);
  const puzzlesFeature = LANDING_FEATURES.find((f) => f.id === "puzzles");

  return (
    <div className="spatial-home-root frost-landing">
      <SpatialChessHero
        themeId="frost"
        reducedMotion={reduced}
        boardSectionId="frost-board"
        stageOverlay={<FrostHeroIcicles reducedMotion={reduced} />}
      />

      {/* Open playable-board band (zero enclosing card box) */}
      <section
        id="frost-board"
        aria-labelledby="frost-board-heading"
        className="spatial-board-band"
      >
        <div className="spatial-board-inner">
          <div className="spatial-board-copy">
            <h2
              id="frost-board-heading"
              className="text-3xl sm:text-5xl font-light tracking-tight leading-[1.06] text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Quiet glass. Clear position.
            </h2>
            <p className="text-base text-[var(--ink-dark-muted)] max-w-[46ch] leading-relaxed">
              Play directly on the ice board with no sign-up required. The local Stockfish worker answers every move.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <PlayModeLink href="/play?mode=bot" mode="bot" className="spatial-cta-primary">
                <span>Play Stockfish</span>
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
        {/* Ice shelf between the board and the analysis below */}
        <div className="frost-shelf">
          <FrostIceSheet reducedMotion={reduced} />
          <div aria-hidden="true" className="frost-shelf-snow">
            <IcicleFringeArt fringe={SHELF_FRINGE} width={1120} height={96} idPrefix="shelf" stretch />
          </div>
        </div>
      </section>

      {/* Borderless sample evaluation crack curve + open hairline index */}
      <section
        id="frost-analysis"
        aria-labelledby="frost-analysis-heading"
        className="spatial-open-band space-y-8"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--surface-panel-border)] pb-6">
          <div className="space-y-2 max-w-2xl">
            <h2
              id="frost-analysis-heading"
              className="text-3xl sm:text-4xl font-light tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Sample evaluation crack
            </h2>
            <p className="text-sm sm:text-base text-[var(--ink-dark-muted)]">
              Precomputed sample game trace (no runtime engine). Diamonds mark swings of {EVAL_SWING_THRESHOLD}+ pawns.
            </p>
          </div>
          <Link href="/history" className="spatial-cta-ghost">
            <span>Open history</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <svg
          viewBox={`0 0 ${evalChart.w} ${evalChart.h}`}
          role="img"
          aria-label="Sample game evaluation curve showing swing markers"
          className="w-full h-auto"
        >
          <line
            x1="24"
            y1={evalChart.midY}
            x2={evalChart.w - 24}
            y2={evalChart.midY}
            stroke="var(--surface-panel-border)"
            strokeDasharray="4 4"
          />
          <path
            d={evalChart.path}
            fill="none"
            stroke="var(--ink-light)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {evalChart.coords.map((pt) =>
            pt.swing ? (
              <g key={pt.ply}>
                <polygon
                  points={`${pt.x},${pt.y - 7} ${pt.x + 6},${pt.y} ${pt.x},${pt.y + 7} ${pt.x - 6},${pt.y}`}
                  fill="var(--ink-gold)"
                  stroke="var(--clay-bg)"
                  strokeWidth="1.5"
                />
                {pt.label && (
                  <text
                    x={pt.x}
                    y={pt.y - 12}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="700"
                    fill="var(--ink-gold)"
                  >
                    {pt.label}
                  </text>
                )}
              </g>
            ) : null,
          )}
        </svg>

        <div className="pt-4">
          <div className="spatial-open-row">
            <span className="col-span-4 text-sm font-bold text-[var(--ink-gold)]">Stockfish tiers</span>
            <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">
              {LANDING_BOT_TIERS.map((t) => `${t.label} (${t.ratingLabel})`).join(" · ")}
            </p>
            <Link href="/play?mode=bot" className="col-span-2 text-sm font-bold text-[var(--ink-light)] hover:text-[var(--ink-gold)] lg:text-right">
              Play →
            </Link>
          </div>
          <div className="spatial-open-row">
            <span className="col-span-4 text-sm font-bold text-[var(--ink-gold)]">Private duels</span>
            <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">
              Six-character room codes with live clocks, takeback requests, and Elo tracking.
            </p>
            <Link href="/play?mode=friend" className="col-span-2 text-sm font-bold text-[var(--ink-light)] hover:text-[var(--ink-gold)] lg:text-right">
              Invite →
            </Link>
          </div>
          {puzzlesFeature?.href && (
            <div className="spatial-open-row">
              <span className="col-span-4 text-sm font-bold text-[var(--ink-gold)]">{puzzlesFeature.title}</span>
              <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">{puzzlesFeature.description}</p>
              <Link href={puzzlesFeature.href} className="col-span-2 text-sm font-bold text-[var(--ink-light)] hover:text-[var(--ink-gold)] lg:text-right">
                Solve →
              </Link>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
