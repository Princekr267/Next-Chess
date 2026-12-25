"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { PlayModeLink } from "@/components/PlayModeLink";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import {
  fenToBoardMap,
  INITIAL_SQUARES,
  isLightSquare,
  PIECE_GLYPHS,
  type PieceCode,
} from "@/lib/landing-board";
import { LANDING_BOT_TIERS, LANDING_FEATURES } from "@/lib/landing-content";
import { OPERA_GAME_FRAMES, OPERA_GAME_META } from "@/lib/themes/hearth-story";
import "./hearth.css";
import { HearthDeskClock, HearthFireplaceEmbers } from "../../touches/HearthTouches";
import { HearthRoom } from "../../hearth/HearthRoom";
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

const MOVE_PAIRS = Array.from(
  { length: Math.ceil((OPERA_GAME_FRAMES.length - 1) / 2) },
  (_, idx) => ({
    num: idx + 1,
    white: OPERA_GAME_FRAMES[idx * 2 + 1]!,
    black: OPERA_GAME_FRAMES[idx * 2 + 2] ?? null,
  }),
);

function OperaMiniBoard({ fen }: { fen: string }) {
  const boardMap = useMemo<Readonly<Record<string, PieceCode>>>(
    () => fenToBoardMap(fen),
    [fen],
  );
  return (
    <div
      role="img"
      aria-label="Morphy Opera Game board position"
      className="w-full max-w-[300px] aspect-square grid grid-cols-8 grid-rows-8 rounded-lg overflow-hidden border-2 border-[var(--board-frame-border)]"
      style={{ backgroundColor: "var(--board-tray-bg)" }}
    >
      {INITIAL_SQUARES.map((sq) => {
        const piece = boardMap[sq];
        const light = isLightSquare(sq);
        return (
          <div
            key={sq}
            className="flex items-center justify-center"
            style={{ backgroundColor: light ? "var(--board-sq-light)" : "var(--board-sq-dark)" }}
          >
            {piece && (
              <span
                aria-hidden="true"
                className={`text-[clamp(14px,3.2vw,24px)] leading-none select-none ${
                  piece.startsWith("w") ? "text-[var(--surface-canvas-top)]" : "text-[var(--ink-dark)]"
                }`}
                style={{
                  WebkitTextStroke: piece.startsWith("w")
                    ? "0.9px rgba(var(--shadow-hue), 0.85)"
                    : "1.2px rgba(239, 209, 142, 0.82)",
                  paintOrder: "stroke fill",
                }}
              >
                {PIECE_GLYPHS[piece]}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * Hearth (`classic`) — Full-bleed 3D walnut study matching Solstice's spatial craft.
 * - Chapter 0: 3D walnut & brass Staunton board under warm amber lamp + dust motes
 *   playing Morphy's Opera Game opening as you scroll.
 * - Directly below: open playable `LandingBoard` + borderless ruled Opera Game scorebook
 *   + open typographic feature index (zero boxed SaaS card grids).
 */
export function HearthLanding() {
  const { reduceMotion } = useReduceMotionPreference();
  const theme = useThemeOptional();
  const domReduced = useSyncExternalStore(NOOP_SUB, getDomReduced, () => false);
  const reduced = Boolean(reduceMotion || theme?.reduceEffects || domReduced);
  const [ply, setPly] = useState(0);

  const activeFrame = OPERA_GAME_FRAMES[ply] ?? OPERA_GAME_FRAMES[0]!;
  const puzzlesFeature = LANDING_FEATURES.find((f) => f.id === "puzzles");

  return (
    <div className="spatial-home-root hearth-landing">
      <SpatialChessHero
        themeId="classic"
        reducedMotion={reduced}
        boardSectionId="hearth-board"
        stageBackdrop={
          <>
            <HearthRoom />
            <HearthFireplaceEmbers reducedMotion={reduced} />
          </>
        }
        stageOverlay={<HearthDeskClock reducedMotion={reduced} />}
      />

      {/* Open playable-board band (zero enclosing card box) */}
      <section
        id="hearth-board"
        aria-labelledby="hearth-board-heading"
        className="spatial-board-band"
      >
        <div className="spatial-board-inner">
          <div className="spatial-board-copy">
            <h2
              id="hearth-board-heading"
              className="text-3xl sm:text-5xl font-light tracking-tight leading-[1.06] text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Play one move at the desk.
            </h2>
            <p className="text-base text-[var(--ink-dark-muted)] max-w-[46ch] leading-relaxed">
              No sign-up, no waiting. Move a white piece and the local Stockfish worker replies immediately.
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

      {/* Open borderless Opera Game scorebook */}
      <section
        id="hearth-scorebook"
        aria-labelledby="hearth-scorebook-heading"
        className="spatial-open-band space-y-8"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[var(--surface-panel-border)] pb-6">
          <div className="space-y-2 max-w-2xl">
            <h2
              id="hearth-scorebook-heading"
              className="text-3xl sm:text-4xl font-light tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {OPERA_GAME_META.title} — {OPERA_GAME_META.year}
            </h2>
            <p className="text-sm sm:text-base text-[var(--ink-dark-muted)]">
              {OPERA_GAME_META.players} — {OPERA_GAME_META.result}. Precomputed public-domain score.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous Opera Game move"
              onClick={() => setPly((p) => Math.max(0, p - 1))}
              className="spatial-cta-ghost !min-w-[44px] !min-h-[44px] !p-0"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-mono font-bold text-[var(--ink-gold)] min-w-[72px] text-center">
              Ply {ply}/{OPERA_GAME_FRAMES.length - 1}
            </span>
            <button
              type="button"
              aria-label="Next Opera Game move"
              onClick={() => setPly((p) => Math.min(OPERA_GAME_FRAMES.length - 1, p + 1))}
              className="spatial-cta-ghost !min-w-[44px] !min-h-[44px] !p-0"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 flex flex-col items-center lg:items-start gap-3">
            <OperaMiniBoard fen={activeFrame.fen} />
            <p className="text-xs font-mono text-[var(--ink-gold)]">
              {activeFrame.move ? `Last move: ${activeFrame.move}` : "Starting position"}
            </p>
          </div>

          <div className="lg:col-span-7 hearth-scorebook p-5 sm:p-7">
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-0.5 font-mono text-sm">
              {MOVE_PAIRS.map((pair) => (
                <li key={pair.num} className="grid grid-cols-[2.2rem_1fr_1fr] items-center min-h-[34px]">
                  <span className="text-xs font-bold opacity-70">{pair.num}.</span>
                  <button
                    type="button"
                    onClick={() => setPly(pair.white.ply)}
                    className={`text-left font-bold px-1.5 py-0.5 rounded cursor-pointer hover:underline ${
                      ply === pair.white.ply ? "underline" : ""
                    }`}
                  >
                    {pair.white.move}
                  </button>
                  {pair.black ? (
                    <button
                      type="button"
                      onClick={() => setPly(pair.black!.ply)}
                      className={`text-left font-bold px-1.5 py-0.5 rounded cursor-pointer hover:underline ${
                        ply === pair.black.ply ? "underline" : ""
                      }`}
                    >
                      {pair.black.move}
                    </button>
                  ) : (
                    <span />
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>

        {/* Open hairline feature index (zero cards) */}
        <div className="pt-10">
          {LANDING_BOT_TIERS.slice(0, 1).map(() => (
            <div key="index-bots" className="spatial-open-row">
              <span className="col-span-4 text-sm font-bold text-[var(--ink-gold)]">Stockfish tiers</span>
              <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">
                {LANDING_BOT_TIERS.map((t) => `${t.label} (${t.ratingLabel})`).join(" · ")}
              </p>
              <Link href="/play?mode=bot" className="col-span-2 text-sm font-bold text-[var(--ink-light)] hover:text-[var(--ink-gold)] lg:text-right">
                Play →
              </Link>
            </div>
          ))}
          <div className="spatial-open-row">
            <span className="col-span-4 text-sm font-bold text-[var(--ink-gold)]">History &amp; analysis</span>
            <p className="col-span-6 text-sm text-[var(--ink-dark-muted)]">
              Step through saved games with move-by-move replay and evaluation.
            </p>
            <Link href="/history" className="col-span-2 text-sm font-bold text-[var(--ink-light)] hover:text-[var(--ink-gold)] lg:text-right">
              Open →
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
