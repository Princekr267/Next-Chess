"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { PlayModeLink } from "@/components/PlayModeLink";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { LANDING_BOT_TIERS, LANDING_FEATURES } from "@/lib/landing-content";
import { chapterIndex } from "@/lib/scroll/math";
import {
  crackDrawProgress,
  EVAL_SWING_THRESHOLD,
  frostLadderLevel,
  frostLayerDriftPx,
  frostLayerOpacity,
  isJoinedLightOn,
  isMajorEvalSwing,
  SAMPLE_EVAL_POINTS,
  sampleEvalDrawProgress,
  veinJoinProgress,
} from "@/lib/themes/frost-story";
import "@/lib/scroll/primitives.css";
import "./frost.css";
import { ChapterRail, type ChapterRailItem } from "../shared/ChapterRail";
import { LandingBoard } from "../shared/LandingBoard";

const FROST_RAIL: readonly ChapterRailItem[] = [
  { id: "frost-stage", num: "01", label: "Window" },
  { id: "frost-analysis", num: "02", label: "Analysis" },
];

const ICE_HEIGHTS = [26, 30, 36, 42, 50] as const;

function buildEvalPolyline() {
  const w = 640;
  const h = 190;
  const padX = 28;
  const padY = 22;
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
 * Frost (`frost`) — "Winter Window" scroll-driven experience.
 * - Sticky stage (~300vh desktop, static flow on mobile / reduced motion):
 *   1. P < 0.30: Pre-masked corner/edge frost layers clear in staggered order;
 *      3 snow-speck depth layers move at distinct transform speeds; board sits in
 *      the one warm clear amber spot.
 *   2. 0.30 <= P < 0.70: Ice-thickness ladder from real `DIFFICULTY_CONFIGS` with a
 *      propagating hairline SVG crack (`stroke-dashoffset`).
 *   3. P >= 0.70: Two window panes (Host & Guest) joined by a frost vein; warm amber
 *      light switches on inside the Guest pane once joined.
 * - Post-stage: Precomputed sample-game evaluation line drawing as a frost crack
 *   with diamond swing marks (no runtime engine).
 */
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

export function FrostLanding() {
  const trackRef = useRef<HTMLElement | null>(null);
  const analysisRef = useRef<HTMLElement | null>(null);
  const { reduceMotion } = useReduceMotionPreference();
  const theme = useThemeOptional();
  const domReduced = useSyncExternalStore(NOOP_SUB, getDomReduced, () => false);
  const reduced = Boolean(reduceMotion || theme?.reduceEffects || domReduced);

  const [progress, setProgress] = useState(0);
  const [evalProgress, setEvalProgress] = useState(0);

  const evalChart = useMemo(() => buildEvalPolyline(), []);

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
        setEvalProgress(1);
      });
      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
      };
    }

    const flush = () => {
      rafId = null;
      const track = trackRef.current;
      if (track) {
        const total = Math.max(1, track.offsetHeight - window.innerHeight);
        const rect = track.getBoundingClientRect();
        const nextP = Math.max(0, Math.min(1, -rect.top / total));
        setProgress((prev) => (Math.abs(prev - nextP) > 0.002 ? nextP : prev));
      }

      const analysis = analysisRef.current;
      if (analysis) {
        const rect = analysis.getBoundingClientRect();
        const travel = Math.max(1, analysis.offsetHeight + window.innerHeight * 0.35);
        const raw = (window.innerHeight * 0.85 - rect.top) / travel;
        const nextEval = sampleEvalDrawProgress(raw);
        setEvalProgress((prev) => (Math.abs(prev - nextEval) > 0.004 ? nextEval : prev));
      }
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
  const ladderIdx = reduced ? 2 : frostLadderLevel(progress);
  const crackProg = reduced ? 1 : crackDrawProgress(progress);
  const veinProg = reduced ? 1 : veinJoinProgress(progress);
  const joinedLit = reduced || isJoinedLightOn(progress);
  const effectiveEvalProg = reduced ? 1 : evalProgress;
  const activeTier = LANDING_BOT_TIERS[ladderIdx]!;
  const puzzlesFeature = LANDING_FEATURES.find((f) => f.disabled);

  const handleSkip = () => {
    const el = document.getElementById("frost-analysis");
    if (!el) return;
    el.scrollIntoView({ behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <div className="frost-landing">
      <ChapterRail items={FROST_RAIL} />

      {/* 01 · STICKY WINTER WINDOW STAGE (~300vh desktop) */}
      <section
        id="frost-stage"
        ref={trackRef}
        data-chapter={String(activeChapter)}
        aria-labelledby="frost-hero-heading"
        className="frost-story-track"
      >
        <div className="frost-stage">
          <div className="frost-mullions" aria-hidden="true" />

          {/* 3-depth snow specks moving at distinct transform speeds */}
          <div
            className="frost-snow-1"
            aria-hidden="true"
            style={{ transform: reduced ? undefined : `translate3d(0, ${(progress * 26).toFixed(1)}px, 0)` }}
          />
          <div
            className="frost-snow-2"
            aria-hidden="true"
            style={{ transform: reduced ? undefined : `translate3d(0, ${(progress * 54).toFixed(1)}px, 0)` }}
          />
          <div
            className="frost-snow-3"
            aria-hidden="true"
            style={{ transform: reduced ? undefined : `translate3d(0, ${(progress * 88).toFixed(1)}px, 0)` }}
          />

          {/* 4 pre-masked frost corner/edge texture layers (fully cleared under reduced motion) */}
          {(["tl", "tr", "bl", "br"] as const).map((corner, idx) => (
            <div
              key={corner}
              aria-hidden="true"
              className={`frost-edge-mask frost-edge-${corner}`}
              style={{
                opacity: reduced ? 0 : frostLayerOpacity(progress, idx).toFixed(3),
                transform: reduced
                  ? undefined
                  : `translate3d(${frostLayerDriftPx(progress, idx).toFixed(1)}px, 0, 0)`,
              }}
            />
          ))}

          <div className="frost-sill" aria-hidden="true" />

          <button type="button" onClick={handleSkip} className="frost-stage-skip">
            Skip to analysis
          </button>

          <div className="relative z-10 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center pt-10 lg:pt-0">
            <div className="lg:col-span-6 space-y-5 text-left">
              <p className="frost-eyebrow">
                <span className="frost-eyebrow-rule" aria-hidden="true" />
                <span>
                  {reduced
                    ? "Frost · Clear Winter Window"
                    : activeChapter === 0
                      ? "01 · Clearing the pane"
                      : activeChapter === 1
                        ? "02 · Ice-thickness ladder"
                        : "03 · Joined window panes"}
                </span>
              </p>

              <h1
                id="frost-hero-heading"
                className="text-4xl sm:text-5xl lg:text-[52px] font-black tracking-tight leading-[1.05] text-[var(--ink-light)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Quiet glass.
                <br />
                Clear position.
              </h1>

              <p className="text-sm sm:text-base font-medium leading-relaxed text-[var(--ink-dark-muted)] max-w-prose">
                {reduced || activeChapter === 0
                  ? "Warm light on one carved clear spot inside a cold slate window. Move a piece against local Stockfish with no sign-up."
                  : activeChapter === 1
                    ? `Each ice layer matches a real Stockfish tier — currently reading ${activeTier.label} (${activeTier.ratingLabel}).`
                    : "Two private window panes linked by a six-character room code until both players join."}
              </p>

              {/* Chapter 2: Ice-thickness ladder + propagating hairline crack */}
              {(reduced || activeChapter === 1) && (
                <div className="frost-ladder max-w-md space-y-2 relative">
                  <svg
                    viewBox="0 0 16 200"
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2 top-3 bottom-3 w-4 h-[calc(100%-24px)]"
                  >
                    <path
                      d="M8 0 L5 42 L11 86 L4 134 L10 176 L7 200"
                      pathLength={1}
                      fill="none"
                      stroke="var(--fw-rime)"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                      strokeDasharray="1"
                      strokeDashoffset={(1 - crackProg).toFixed(3)}
                    />
                  </svg>
                  {LANDING_BOT_TIERS.map((tier, idx) => (
                    <div
                      key={tier.id}
                      data-active={idx === ladderIdx ? "true" : "false"}
                      className="frost-ice-layer pr-6"
                      style={{ height: `${ICE_HEIGHTS[idx]}px` }}
                    >
                      <span className="text-xs font-black text-[var(--ink-light)]">{tier.label}</span>
                      <span className="text-[11px] font-mono text-[var(--ink-gold)]">{tier.ratingLabel}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Chapter 3: Host & Guest panes joined by frost vein */}
              {(reduced || activeChapter === 2) && (
                <div className="grid grid-cols-[1fr_56px_1fr] items-center max-w-md pt-1">
                  <div className="frost-pair-pane text-center space-y-1" data-lit="true">
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">Host</span>
                    <p className="text-xs font-bold text-[var(--ink-light)]">Warm room</p>
                  </div>
                  <svg viewBox="0 0 56 24" className="w-full h-6" aria-hidden="true">
                    <path
                      d="M0 12 L16 8 L32 16 L46 10 L56 12"
                      pathLength={1}
                      fill="none"
                      stroke="var(--fw-rime)"
                      strokeWidth="2"
                      strokeDasharray="1"
                      strokeDashoffset={(1 - veinProg).toFixed(3)}
                    />
                  </svg>
                  <div
                    className="frost-pair-pane text-center space-y-1"
                    data-lit={joinedLit ? "true" : "false"}
                  >
                    <span className="text-[10px] font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">Guest</span>
                    <p className="text-xs font-bold text-[var(--ink-light)]">
                      {joinedLit ? "Joined" : "Waiting…"}
                    </p>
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

      {/* 02 · POST-STAGE: SAMPLE GAME EVALUATION CRACK LINE */}
      <section
        id="frost-analysis"
        ref={analysisRef}
        aria-labelledby="frost-analysis-heading"
        className="px-4 sm:px-6 py-16 sm:py-24 max-w-6xl mx-auto space-y-10"
      >
        <div className="max-w-2xl space-y-3">
          <p className="frost-eyebrow">
            <span className="frost-eyebrow-rule" aria-hidden="true" />
            <span>02 · Sample evaluation crack</span>
          </p>
          <h2
            id="frost-analysis-heading"
            className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            See every turning point
          </h2>
          <p className="text-sm sm:text-base text-[var(--ink-dark-muted)] max-w-prose">
            Post-game analysis traces swings in History. Below is a static precomputed sample game (no runtime engine); diamonds mark swings of {EVAL_SWING_THRESHOLD}+ pawns.
          </p>
        </div>

        <div className="frost-analysis-card p-5 sm:p-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[var(--ink-gold)]">
            <span>Sample game · White perspective (+6 to -6)</span>
            <span>Precomputed trace</span>
          </div>

          <svg
            viewBox={`0 0 ${evalChart.w} ${evalChart.h}`}
            role="img"
            aria-label="Sample game evaluation curve showing swing markers"
            className="w-full h-auto"
          >
            <line
              x1="28"
              y1={evalChart.midY}
              x2={evalChart.w - 28}
              y2={evalChart.midY}
              stroke="var(--fw-sash-strong)"
              strokeDasharray="4 4"
            />
            <path
              d={evalChart.path}
              pathLength={1}
              className="frost-crack-line"
              fill="none"
              stroke="var(--fw-rime)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDashoffset={(1 - effectiveEvalProg).toFixed(3)}
            />
            {evalChart.coords.map((pt, i) =>
              pt.swing ? (
                <g key={pt.ply} opacity={effectiveEvalProg >= i / evalChart.coords.length ? 1 : 0.2}>
                  <polygon
                    points={`${pt.x},${pt.y - 7} ${pt.x + 6},${pt.y} ${pt.x},${pt.y + 7} ${pt.x - 6},${pt.y}`}
                    fill="var(--fw-lamp)"
                    stroke="var(--fw-night)"
                    strokeWidth="1.5"
                  />
                  {pt.label && (
                    <text
                      x={pt.x}
                      y={pt.y - 12}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="var(--fw-lamp)"
                    >
                      {pt.label}
                    </text>
                  )}
                </g>
              ) : null,
            )}
          </svg>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--surface-panel-border)]">
            <Link href="/history" className="frost-btn-secondary">
              <span>Open match history</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
            {puzzlesFeature && (
              <button
                type="button"
                disabled
                className="frost-btn-secondary opacity-65 cursor-not-allowed"
              >
                {puzzlesFeature.title} · {puzzlesFeature.badge}
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
