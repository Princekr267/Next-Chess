"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { PlayModeLink } from "@/components/PlayModeLink";
import {
  fenToBoardMap,
  INITIAL_SQUARES,
  isLightSquare,
  PIECE_GLYPHS,
  type PieceCode,
} from "@/lib/landing-board";
import { chapterIndex } from "@/lib/scroll/math";
import {
  activeClockNotchIndex,
  boardFlipDegrees,
  CLOCK_DIAL_NOTCHES,
  EXAMPLE_ROOM_CODE,
  needleAngleFromProgress,
  OPERA_GAME_FRAMES,
  OPERA_GAME_META,
  scorebookRevealIndex,
  tileFlipProgress,
} from "@/lib/themes/hearth-story";
import "@/lib/scroll/primitives.css";
import "./hearth.css";
import { ChapterRail, type ChapterRailItem } from "../shared/ChapterRail";
import { LandingBoard } from "../shared/LandingBoard";

const HEARTH_RAIL: readonly ChapterRailItem[] = [
  { id: "hearth-stage", num: "01", label: "Study" },
  { id: "hearth-scorebook", num: "02", label: "Scorebook" },
];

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
      className="w-full max-w-[300px] aspect-square grid grid-cols-8 grid-rows-8 rounded-lg overflow-hidden border-2 border-[var(--board-frame-border)] mx-auto"
      style={{
        backgroundColor: "var(--board-tray-bg)",
        boxShadow: "0 14px 28px rgba(var(--shadow-hue), 0.52)",
      }}
    >
      {INITIAL_SQUARES.map((sq) => {
        const piece = boardMap[sq];
        const light = isLightSquare(sq);
        return (
          <div
            key={sq}
            className="flex items-center justify-center"
            style={{
              backgroundColor: light ? "var(--board-sq-light)" : "var(--board-sq-dark)",
            }}
          >
            {piece && (
              <span
                aria-hidden="true"
                className={`text-[clamp(14px,3.2vw,24px)] leading-none select-none ${
                  piece.startsWith("w")
                    ? "text-[var(--surface-canvas-top)]"
                    : "text-[var(--ink-dark)]"
                }`}
                style={{
                  WebkitTextStroke: piece.startsWith("w")
                    ? "0.9px rgba(var(--shadow-hue), 0.85)"
                    : undefined,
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
 * Hearth (`classic`) — "The Study" scroll-driven experience.
 * - Sticky stage (~300vh on desktop, static flow on mobile / reduced motion):
 *   1. P < 0.30: Sit down — playable `LandingBoard` under one oversized amber lamp pool
 *      moved ONLY via `transform` & `opacity`, drifting toward fine pointers while visible.
 *   2. 0.30 <= P < 0.70: Bots — wooden brass clock dial whose needle sweeps across real
 *      `DIFFICULTY_CONFIGS` notches as a pure function of P.
 *   3. P >= 0.70: Pass & play + Friends — board rotates 180 deg, then 6 letterpress
 *      example room-code tiles flip in (`rotateX`, staggered by P).
 * - Post-stage: Ruled paper scorebook filling with Paul Morphy's 1858 Opera Game synced
 *   to a precomputed FEN board (transform-based ink mask, zero engine).
 */
export function HearthLanding() {
  const trackRef = useRef<HTMLElement | null>(null);
  const lampRef = useRef<HTMLDivElement | null>(null);
  const scorebookRef = useRef<HTMLElement | null>(null);
  const { reduceMotion } = useReduceMotionPreference();
  const theme = useThemeOptional();
  const reduced = Boolean(reduceMotion || theme?.reduceEffects);

  const [progress, setProgress] = useState(0);
  const [ply, setPly] = useState(0);
  const [manualPly, setManualPly] = useState(false);

  // One rAF-coalesced scroll listener driving sticky stage P and scorebook ply
  useEffect(() => {
    if (typeof window === "undefined") return;
    const root = document.documentElement;
    const prefersReduced =
      reduced ||
      root.dataset.reduceMotion === "true" ||
      root.dataset.reduceEffects === "true" ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    let rafId: number | null = null;

    if (prefersReduced) {
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        setProgress(1);
        setPly(OPERA_GAME_FRAMES.length - 1);
      });
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
      };
    }

    const flushScroll = () => {
      rafId = null;
      const track = trackRef.current;
      if (track) {
        const total = Math.max(1, track.offsetHeight - window.innerHeight);
        const rect = track.getBoundingClientRect();
        const nextP = Math.max(0, Math.min(1, -rect.top / total));
        setProgress((prev) => (Math.abs(prev - nextP) > 0.002 ? nextP : prev));
      }

      const book = scorebookRef.current;
      if (book && !manualPly) {
        const rect = book.getBoundingClientRect();
        const travel = Math.max(1, book.offsetHeight + window.innerHeight * 0.4);
        const rawP = (window.innerHeight * 0.72 - rect.top) / travel;
        const nextPly = scorebookRevealIndex(rawP);
        setPly((prev) => (prev !== nextPly ? nextPly : prev));
      }
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(flushScroll);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [manualPly, reduced]);

  // Fine-pointer lamp pool drift: ONE rAF-coalesced listener attached ONLY while visible
  useEffect(() => {
    const track = trackRef.current;
    const lamp = lampRef.current;
    if (!track || !lamp || typeof window === "undefined") return;

    const root = document.documentElement;
    const skip =
      root.dataset.reduceMotion === "true" ||
      root.dataset.reduceEffects === "true" ||
      (typeof window.matchMedia === "function" &&
        (window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
          window.matchMedia("(pointer: coarse)").matches));
    if (skip) return;

    let rafId: number | null = null;
    let listening = false;
    let tx = 0;
    let ty = -60;

    const flush = () => {
      rafId = null;
      if (lampRef.current) {
        lampRef.current.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(1)`;
      }
    };

    const onMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      tx = ((e.clientX / w) - 0.5) * 180;
      ty = ((e.clientY / h) - 0.45) * 130;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    const attach = () => {
      if (listening) return;
      listening = true;
      window.addEventListener("pointermove", onMove, { passive: true });
    };

    const detach = () => {
      if (!listening) return;
      listening = false;
      window.removeEventListener("pointermove", onMove);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    let io: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((entries) => {
        if (entries[0]?.isIntersecting) attach();
        else detach();
      });
      io.observe(track);
    } else {
      attach();
    }

    return () => {
      io?.disconnect();
      detach();
    };
  }, []);

  const activeChapter = reduced ? 0 : chapterIndex(progress);
  const needleDeg = reduced ? CLOCK_DIAL_NOTCHES[2]!.angleDeg : needleAngleFromProgress(progress);
  const activeNotchIdx = reduced ? 2 : activeClockNotchIndex(progress);
  const activeNotch = CLOCK_DIAL_NOTCHES[activeNotchIdx]!;
  const flipDeg = reduced ? 0 : boardFlipDegrees(progress);
  const activeFrame = OPERA_GAME_FRAMES[ply] ?? OPERA_GAME_FRAMES[0]!;

  const jumpToScorebook = () => {
    const el = document.getElementById("hearth-scorebook");
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <div className="hearth-landing">
      <ChapterRail items={HEARTH_RAIL} />

      {/* ── STICKY STORY STAGE (~300vh on desktop, static flow on mobile / reduced motion) ── */}
      <section
        id="hearth-stage"
        ref={trackRef}
        data-chapter={String(activeChapter)}
        aria-labelledby="hearth-hero-heading"
        className="hearth-story-track"
      >
        <div className="hearth-stage">
          <div ref={lampRef} className="hearth-lamp-pool" aria-hidden="true" />
          <div className="hearth-desk-ledge" aria-hidden="true" />

          <button
            type="button"
            onClick={jumpToScorebook}
            className="hearth-stage-skip"
          >
            Skip to scorebook
          </button>

          <div className="relative z-10 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center pt-10 lg:pt-0">
            {/* Left narrative column: switches cleanly with P (all text visible under reduced motion) */}
            <div className="lg:col-span-6 space-y-5 text-left">
              <p className="hearth-eyebrow">
                <span className="hearth-eyebrow-rule" aria-hidden="true" />
                <span>
                  {reduced
                    ? "Hearth · Private Evening Study"
                    : activeChapter === 0
                      ? "01 · Sit down at the desk"
                      : activeChapter === 1
                        ? "02 · The wooden clock"
                        : "03 · Across the board & friends"}
                </span>
              </p>

              <h1
                id="hearth-hero-heading"
                className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.06] text-[var(--ink-light)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Sit at the desk.
                <br />
                Make the first move.
              </h1>

              <p className="text-sm sm:text-base font-medium leading-relaxed text-[var(--ink-dark-muted)] max-w-prose">
                {reduced || activeChapter === 0
                  ? "A dark walnut study lit by one brass lamp. Play an opening right here against a local Stockfish bot — zero sign-up required."
                  : activeChapter === 1
                    ? `Sweep the dial through five calibrated Stockfish bots: ${activeNotch.label} (${activeNotch.ratingLabel}).`
                    : "Rotate the board face-to-face for pass-and-play, or share a private six-character room code for live duels."}
              </p>

              {/* Chapter 2 Clock Dial (also visible statically under reduced motion) */}
              {(reduced || activeChapter === 1) && (
                <div className="hearth-clock-card p-5 max-w-md space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--ink-gold)]">
                    <span>Bot strength dial</span>
                    <span className="font-mono">{activeNotch.label} · {activeNotch.ratingLabel}</span>
                  </div>
                  <svg viewBox="0 0 260 132" className="w-full h-auto" aria-hidden="true">
                    {/* Brass bezel arc */}
                    <path
                      d="M28 118 A102 102 0 0 1 232 118"
                      fill="none"
                      stroke="var(--hearth-brass)"
                      strokeOpacity="0.45"
                      strokeWidth="3"
                    />
                    {CLOCK_DIAL_NOTCHES.map((notch, idx) => {
                      const rad = ((notch.angleDeg - 90) * Math.PI) / 180;
                      const x1 = 130 + Math.cos(rad) * 86;
                      const y1 = 118 + Math.sin(rad) * 86;
                      const x2 = 130 + Math.cos(rad) * 100;
                      const y2 = 118 + Math.sin(rad) * 100;
                      const lx = 130 + Math.cos(rad) * 68;
                      const ly = 118 + Math.sin(rad) * 68;
                      return (
                        <g key={notch.id}>
                          <line
                            x1={x1}
                            y1={y1}
                            x2={x2}
                            y2={y2}
                            stroke={idx === activeNotchIdx ? "var(--hearth-amber)" : "var(--hearth-brass)"}
                            strokeWidth={idx === activeNotchIdx ? "3" : "1.8"}
                          />
                          <text
                            x={lx}
                            y={ly}
                            textAnchor="middle"
                            fontSize="9"
                            fontWeight="800"
                            fill={idx === activeNotchIdx ? "var(--hearth-amber)" : "var(--ink-dark-muted)"}
                          >
                            {notch.label.slice(0, 3).toUpperCase()}
                          </text>
                        </g>
                      );
                    })}
                    {/* Sweeping brass needle (pure function of P) */}
                    <g
                      style={{
                        transform: `rotate(${needleDeg.toFixed(1)}deg)`,
                        transformOrigin: "130px 118px",
                      }}
                    >
                      <line
                        x1="130"
                        y1="118"
                        x2="130"
                        y2="34"
                        stroke="var(--hearth-amber)"
                        strokeWidth="3"
                        strokeLinecap="round"
                      />
                    </g>
                    <circle cx="130" cy="118" r="7" fill="var(--hearth-brass)" />
                  </svg>
                </div>
              )}

              {/* Chapter 3 Letterpress Room-Code Tiles */}
              {(reduced || activeChapter === 2) && (
                <div className="space-y-2.5 pt-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    Example room code (not a live room)
                  </p>
                  <div className="hearth-tile-rack flex items-center gap-2" aria-label={`Example room code ${EXAMPLE_ROOM_CODE}`}>
                    {EXAMPLE_ROOM_CODE.split("").map((char, idx) => {
                      const flip = reduced ? 1 : tileFlipProgress(progress, idx);
                      const rotateDeg = (1 - flip) * -86;
                      return (
                        <span
                          key={`${char}-${idx}`}
                          aria-hidden="true"
                          className="hearth-tile"
                          style={{
                            opacity: reduced ? 1 : Math.max(0.18, flip),
                            transform: `rotateX(${rotateDeg.toFixed(1)}deg)`,
                          }}
                        >
                          {char}
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <PlayModeLink
                  href="/play?mode=bot"
                  mode="bot"
                  className="camp-btn camp-btn-yellow min-h-[44px] px-6 py-3 text-sm font-black inline-flex items-center gap-2"
                >
                  <span>Spar vs Bot</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </PlayModeLink>
                <PlayModeLink
                  href="/play?mode=local"
                  mode="local"
                  className="camp-btn camp-btn-slate min-h-[44px] px-5 py-3 text-sm font-black"
                >
                  Pass &amp; Play
                </PlayModeLink>
              </div>
            </div>

            {/* Right column: Playable LandingBoard with ease-out settle + 180deg pass-and-play rotation */}
            <div className="lg:col-span-6 flex justify-center">
              <div
                className="hearth-board-settle w-full max-w-[420px]"
                style={{
                  transform: reduced ? undefined : `rotate(${flipDeg.toFixed(1)}deg)`,
                  transformOrigin: "center center",
                }}
              >
                <LandingBoard />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── POST-STAGE: RULED PAPER SCOREBOOK (Morphy's Opera Game, 1858) ── */}
      <section
        id="hearth-scorebook"
        ref={scorebookRef}
        aria-labelledby="hearth-scorebook-heading"
        className="px-4 sm:px-6 py-16 sm:py-24 max-w-6xl mx-auto"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div className="space-y-2 max-w-2xl">
            <p className="hearth-eyebrow">
              <span className="hearth-eyebrow-rule" aria-hidden="true" />
              <span>02 · From the scorebook</span>
            </p>
            <h2
              id="hearth-scorebook-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {OPERA_GAME_META.title} ({OPERA_GAME_META.year})
            </h2>
            <p className="text-sm sm:text-base text-[var(--ink-dark-muted)]">
              {OPERA_GAME_META.players} — {OPERA_GAME_META.result}. Public-domain score revealed as you scroll or step through moves below.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous Opera Game move"
              onClick={() => {
                setManualPly(true);
                setPly((p) => Math.max(0, p - 1));
              }}
              className="camp-btn camp-btn-slate min-w-[44px] min-h-[44px] !p-0 inline-flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <span className="text-xs font-mono font-bold text-[var(--ink-gold)] min-w-[68px] text-center">
              Ply {ply}/{OPERA_GAME_FRAMES.length - 1}
            </span>
            <button
              type="button"
              aria-label="Next Opera Game move"
              onClick={() => {
                setManualPly(true);
                setPly((p) => Math.min(OPERA_GAME_FRAMES.length - 1, p + 1));
              }}
              className="camp-btn camp-btn-slate min-w-[44px] min-h-[44px] !p-0 inline-flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Synced precomputed board */}
          <div className="lg:col-span-5 hearth-leather-card p-5 sm:p-6 space-y-4">
            <OperaMiniBoard fen={activeFrame.fen} />
            <div className="flex items-center justify-between text-xs font-bold text-[var(--ink-gold)]">
              <span>{activeFrame.move ? `Last move: ${activeFrame.move}` : "Starting position"}</span>
              <Link href="/modes" className="underline hover:text-[var(--ink-light)] min-h-[44px] inline-flex items-center">
                Play your own
              </Link>
            </div>
          </div>

          {/* Ruled paper sheet with transform-based ink reveal mask */}
          <div className="lg:col-span-7 hearth-scorebook p-5 sm:p-7">
            <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-0.5 font-mono text-sm">
              {MOVE_PAIRS.map((pair) => {
                const whiteInked = reduced || ply >= pair.white.ply;
                const blackInked = reduced || (pair.black !== null && ply >= pair.black.ply);
                return (
                  <li
                    key={pair.num}
                    className="grid grid-cols-[2.2rem_1fr_1fr] items-center min-h-[34px] border-b border-transparent"
                  >
                    <span className="text-xs font-bold opacity-70">{pair.num}.</span>
                    <button
                      type="button"
                      data-inked={whiteInked ? "true" : "false"}
                      onClick={() => {
                        setManualPly(true);
                        setPly(pair.white.ply);
                      }}
                      className="hearth-move-row text-left font-bold px-1.5 py-0.5 rounded cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)]"
                    >
                      <span>{pair.white.move}</span>
                      <span className="hearth-ink-mask" aria-hidden="true" />
                    </button>
                    {pair.black ? (
                      <button
                        type="button"
                        data-inked={blackInked ? "true" : "false"}
                        onClick={() => {
                          setManualPly(true);
                          setPly(pair.black!.ply);
                        }}
                        className="hearth-move-row text-left font-bold px-1.5 py-0.5 rounded cursor-pointer hover:underline focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)]"
                      >
                        <span>{pair.black.move}</span>
                        <span className="hearth-ink-mask" aria-hidden="true" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}
