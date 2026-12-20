"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Compass, Cpu, History, Users } from "lucide-react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { PlayModeLink } from "@/components/PlayModeLink";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { LANDING_BOT_TIERS, LANDING_FEATURES } from "@/lib/landing-content";
import { chapterIndex } from "@/lib/scroll/math";
import { usePointerVars } from "@/lib/scroll/usePointerVars";
import {
  FROST_EXAMPLE_CODE,
  frostActiveTierIndex,
  frostGaugeFill,
  frostTileOpacity,
  frostVeilOpacity,
} from "@/lib/themes/frost-story";
import "@/lib/scroll/primitives.css";
import "./frost.css";
import { Chapter } from "../shared/Chapter";
import { ChapterRail, type ChapterRailItem } from "../shared/ChapterRail";
import { LandingBoard } from "../shared/LandingBoard";
import { Reveal } from "../shared/Reveal";

const FROST_RAIL: readonly ChapterRailItem[] = [
  { id: "frost-stage", num: "01", label: "Window" },
  { id: "frost-modes", num: "02", label: "Formats" },
];

/**
 * Frost (`frost`) — "Winter Window" scroll-driven experience.
 * - Sticky stage (~280vh desktop, static flow on mobile / reduced motion):
 *   1. P < 0.30: Clearing frost pane (`opacity` + fine-pointer cutout) with `LandingBoard`.
 *   2. 0.30 <= P < 0.70: Etched ice gauge sweeping across real `DIFFICULTY_CONFIGS` tiers.
 *   3. P >= 0.70: Example private room-code tiles (`F4W8N2`, explicitly labelled).
 * - Post-stage: Asymmetric formats spread & `LANDING_FEATURES` ledger (incl. disabled puzzles).
 */
export function FrostLanding() {
  const trackRef = useRef<HTMLElement | null>(null);
  const stageRef = usePointerVars<HTMLDivElement>(true);
  const { reduceMotion } = useReduceMotionPreference();
  const theme = useThemeOptional();
  const reduced = Boolean(reduceMotion || theme?.reduceEffects);

  const [progress, setProgress] = useState(0);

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
      });
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
      };
    }

    const flush = () => {
      rafId = null;
      const track = trackRef.current;
      if (!track) return;
      const total = Math.max(1, track.offsetHeight - window.innerHeight);
      const rect = track.getBoundingClientRect();
      const nextP = Math.max(0, Math.min(1, -rect.top / total));
      setProgress((prev) => (Math.abs(prev - nextP) > 0.002 ? nextP : prev));
    };

    const schedule = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(flush);
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [reduced]);

  const activeChapter = reduced ? 0 : chapterIndex(progress);
  const veilOp = reduced ? 0.2 : frostVeilOpacity(progress);
  const gauge = reduced ? 0.65 : frostGaugeFill(progress);
  const activeTier = LANDING_BOT_TIERS[reduced ? 2 : frostActiveTierIndex(progress)]!;
  const snowFarY = reduced ? 0 : progress * 34;
  const snowNearY = reduced ? 0 : progress * 72;

  const puzzlesFeature = LANDING_FEATURES.find((f) => f.disabled);

  const handleSkip = () => {
    const el = document.getElementById("frost-modes");
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <div className="frost-landing">
      <ChapterRail items={FROST_RAIL} />

      {/* 01 · STICKY WINTER WINDOW STAGE */}
      <section
        id="frost-stage"
        ref={trackRef}
        data-chapter={String(activeChapter)}
        aria-labelledby="frost-hero-heading"
        className="frost-story-track"
      >
        <div ref={stageRef} className="frost-stage">
          <div className="frost-mullions" aria-hidden="true" />
          <div
            className="frost-snow-far"
            aria-hidden="true"
            style={{ transform: `translate3d(0, ${snowFarY.toFixed(1)}px, 0)` }}
          />
          <div
            className="frost-snow-near"
            aria-hidden="true"
            style={{ transform: `translate3d(0, ${snowNearY.toFixed(1)}px, 0)` }}
          />
          <div
            className="frost-pane-veil"
            aria-hidden="true"
            style={{ opacity: veilOp.toFixed(3) }}
          />
          <div className="frost-sill" aria-hidden="true" />

          <button type="button" onClick={handleSkip} className="frost-stage-skip">
            Skip to formats
          </button>

          <div className="relative z-10 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center pt-10 lg:pt-0">
            <div className="lg:col-span-6 space-y-5 text-left">
              <p className="frost-eyebrow">
                <span className="frost-eyebrow-rule" aria-hidden="true" />
                <span>
                  {reduced
                    ? "Frost · Winter Window"
                    : activeChapter === 0
                      ? "01 · Clearing glass"
                      : activeChapter === 1
                        ? "02 · Etched frost gauge"
                        : "03 · Private room invite"}
                </span>
              </p>

              <h1
                id="frost-hero-heading"
                className="text-4xl sm:text-5xl lg:text-[54px] font-black tracking-tight leading-[1.05] text-[var(--ink-light)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Quiet glass.
                <br />
                Clear position.
              </h1>

              <p className="text-base font-medium leading-relaxed text-[var(--ink-dark-muted)] max-w-prose">
                {reduced || activeChapter === 0
                  ? "Open a clean winter board directly in your browser. Move a piece against local Stockfish with no account and crisp ice contrast."
                  : activeChapter === 1
                    ? `Calibrated across five browser Stockfish strengths — currently reading ${activeTier.label} (${activeTier.ratingLabel}).`
                    : "Share a private six-character room code for live-synced clocks, takeback requests, and Elo tracking."}
              </p>

              {/* Chapter 2: Etched Frost Gauge */}
              {(reduced || activeChapter === 1) && (
                <div className="frost-pane-frame p-5 max-w-md space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="uppercase tracking-wider text-[var(--ink-gold)]">
                      Engine thermometer
                    </span>
                    <span className="font-mono text-[var(--ink-light)]">
                      {activeTier.label} · {activeTier.ratingLabel}
                    </span>
                  </div>
                  <div className="frost-gauge-track" aria-hidden="true">
                    <div
                      className="frost-gauge-fill"
                      style={{ transform: `scaleX(${Math.max(0.08, gauge).toFixed(3)})` }}
                    />
                  </div>
                  <div className="flex justify-between text-[10px] font-mono text-[var(--ink-dark-muted)]">
                    {LANDING_BOT_TIERS.map((tier) => (
                      <span key={tier.id}>{tier.label.slice(0, 3).toUpperCase()}</span>
                    ))}
                  </div>
                </div>
              )}

              {/* Chapter 3: Example Frost Room-Code Tiles */}
              {(reduced || activeChapter === 2) && (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    Example room code (not a live room)
                  </p>
                  <div className="flex items-center gap-2" aria-label={`Example room code ${FROST_EXAMPLE_CODE}`}>
                    {FROST_EXAMPLE_CODE.split("").map((ch, idx) => (
                      <span
                        key={`${ch}-${idx}`}
                        aria-hidden="true"
                        className="frost-tile"
                        style={{ opacity: reduced ? 1 : frostTileOpacity(progress, idx) }}
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <PlayModeLink href="/play?mode=bot" mode="bot" className="frost-btn-primary">
                  <span>Play Stockfish</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </PlayModeLink>
                <PlayModeLink href="/play?mode=local" mode="local" className="frost-btn-secondary">
                  <span>Pass &amp; Play</span>
                </PlayModeLink>
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center lg:justify-end">
              <LandingBoard />
            </div>
          </div>
        </div>
      </section>

      {/* 02 · FORMATS & FEATURE LEDGER */}
      <Chapter
        id="frost-modes"
        className="px-4 sm:px-6 py-16 sm:py-24"
        ariaLabelledBy="frost-modes-heading"
      >
        <div className="max-w-6xl mx-auto">
          <Reveal className="max-w-2xl mb-12 space-y-3">
            <p className="frost-eyebrow">
              <span className="frost-eyebrow-rule" aria-hidden="true" />
              <span>02 · Formats &amp; archive</span>
            </p>
            <h2
              id="frost-modes-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Built for quiet play
            </h2>
          </Reveal>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <Reveal className="lg:col-span-7">
              <article className="frost-pane-frame p-7 sm:p-10 space-y-6">
                <div className="flex items-center justify-between gap-4 border-b border-[var(--surface-panel-border)] pb-4">
                  <span className="inline-flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    <Compass className="w-4 h-4" aria-hidden="true" />
                    <span>Over the board</span>
                  </span>
                  <span className="text-xs font-mono text-[var(--ink-dark-muted)]">Guest</span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--ink-light)]">
                  Pass-and-play on a single screen
                </h3>
                <p className="text-sm sm:text-base text-[var(--ink-dark-muted)] leading-relaxed max-w-prose">
                  Share one phone or laptop across the table with optional face-to-face rotation, undo limits, hints, and automatic local save recovery.
                </p>
                <PlayModeLink href="/play?mode=local" mode="local" className="frost-btn-secondary">
                  <span>Open local board</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </PlayModeLink>
              </article>
            </Reveal>

            <Reveal className="lg:col-span-5">
              <div className="frost-ledger">
                <article className="frost-ledger-row space-y-2.5">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    <Users className="w-4 h-4" aria-hidden="true" />
                    <span>Private rooms</span>
                  </span>
                  <h3 className="text-xl font-black text-[var(--ink-light)]">
                    Six-character friend duels
                  </h3>
                  <p className="text-sm text-[var(--ink-dark-muted)]">
                    Live-synced clocks, takeback requests, draw offers, and Elo tracking.
                  </p>
                  <PlayModeLink
                    href="/play?mode=friend"
                    mode="friend"
                    className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-extrabold text-[var(--ink-gold)] hover:text-[var(--ink-light)]"
                  >
                    <span>Create a private room</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </PlayModeLink>
                </article>

                <article className="frost-ledger-row space-y-2.5">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    <History className="w-4 h-4" aria-hidden="true" />
                    <span>Match archive</span>
                  </span>
                  <h3 className="text-xl font-black text-[var(--ink-light)]">
                    Replay &amp; Stockfish analysis
                  </h3>
                  <p className="text-sm text-[var(--ink-dark-muted)]">
                    Step through saved PGNs and review critical moments inside History.
                  </p>
                  <Link
                    href="/history"
                    className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-extrabold text-[var(--ink-gold)] hover:text-[var(--ink-light)]"
                  >
                    <span>Open history</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </article>

                {puzzlesFeature && (
                  <article className="frost-ledger-row space-y-2 opacity-75">
                    <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-dark-muted)]">
                      <Cpu className="w-4 h-4" aria-hidden="true" />
                      <span>{puzzlesFeature.badge}</span>
                    </span>
                    <h3 className="text-lg font-black text-[var(--ink-light)]">
                      {puzzlesFeature.title}
                    </h3>
                    <p className="text-sm text-[var(--ink-dark-muted)]">
                      {puzzlesFeature.description}
                    </p>
                    <button
                      type="button"
                      disabled
                      className="frost-btn-secondary opacity-60 cursor-not-allowed"
                    >
                      {puzzlesFeature.ctaLabel}
                    </button>
                  </article>
                )}
              </div>
            </Reveal>
          </div>

          <Reveal className="mt-16">
            <div className="frost-cta-band p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <h2
                  className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--ink-light)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Ready for a clear board?
                </h2>
                <p className="text-sm sm:text-base text-[var(--ink-dark-muted)]">
                  Pick a bot strength, open pass-and-play, or invite a friend with a room code.
                </p>
              </div>
              <Link href="/modes" className="frost-btn-primary shrink-0">
                <span>Choose a mode</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>
      </Chapter>
    </div>
  );
}
