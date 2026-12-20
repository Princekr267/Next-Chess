"use client";

import Link from "next/link";
import { ArrowRight, Compass, Cpu, History, Users } from "lucide-react";
import { PlayModeLink } from "@/components/PlayModeLink";
import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";
import { usePointerVars } from "@/lib/scroll/usePointerVars";
import "@/lib/scroll/primitives.css";
import "./hearth.css";
import { Chapter } from "../shared/Chapter";
import { ChapterRail, type ChapterRailItem } from "../shared/ChapterRail";
import { DrawLine } from "../shared/DrawLine";
import { FanCards } from "../shared/FanCards";
import { LandingBoard } from "../shared/LandingBoard";
import { ParallaxLayer } from "../shared/ParallaxLayer";
import { Reveal } from "../shared/Reveal";

const HEARTH_RAIL: readonly ChapterRailItem[] = [
  { id: "hearth-hero", num: "01", label: "The Study" },
  { id: "hearth-modes", num: "02", label: "Modes" },
  { id: "hearth-engine", num: "03", label: "Engine" },
];

const BOT_BARS = [
  { label: DIFFICULTY_CONFIGS.beginner.label, h: 26 },
  { label: DIFFICULTY_CONFIGS.easy.label, h: 42 },
  { label: DIFFICULTY_CONFIGS.medium.label, h: 60 },
  { label: DIFFICULTY_CONFIGS.hard.label, h: 78 },
  { label: DIFFICULTY_CONFIGS.expert.label, h: 100 },
] as const;

/**
 * Hearth landing experience — "The Study".
 * - Night study with carved wooden board on a desk under a warm pointer-following lamp.
 * - Playable hero `LandingBoard` (SSR static snapshot -> lazy Stockfish on intent).
 * - Scroll-driven chapters, SVG hairline draw rules, desk-drawer cards, CTA.
 */
export function HearthLanding() {
  const heroRef = usePointerVars<HTMLElement>(true);

  return (
    <div className="hearth-landing">
      <ChapterRail items={HEARTH_RAIL} />

      {/* 01 · HERO: THE STUDY */}
      <section
        id="hearth-hero"
        ref={heroRef}
        aria-labelledby="hearth-hero-heading"
        className="hearth-hero"
      >
        <div className="hearth-grain" aria-hidden="true" />

        {/* Layered study parallax silhouettes (window arch + bookshelf spine blocks) */}
        <ParallaxLayer
          from="-18px"
          to="18px"
          className="absolute left-4 top-20 hidden lg:block opacity-20"
        >
          <svg width="116" height="190" viewBox="0 0 116 190" fill="none">
            <rect x="6" y="6" width="104" height="178" rx="52" stroke="var(--ink-gold)" strokeWidth="2" />
            <line x1="58" y1="6" x2="58" y2="184" stroke="var(--ink-gold)" strokeWidth="1.5" />
            <line x1="6" y1="96" x2="110" y2="96" stroke="var(--ink-gold)" strokeWidth="1.5" />
          </svg>
        </ParallaxLayer>

        <ParallaxLayer
          from="20px"
          to="-20px"
          className="absolute right-6 bottom-28 hidden lg:block opacity-15"
        >
          <svg width="140" height="96" viewBox="0 0 140 96" fill="none">
            <rect x="4" y="20" width="16" height="72" rx="3" fill="var(--ink-gold)" />
            <rect x="24" y="8" width="20" height="84" rx="3" fill="var(--ink-gold)" />
            <rect x="48" y="28" width="18" height="64" rx="3" fill="var(--ink-gold)" />
            <rect x="70" y="14" width="22" height="78" rx="3" fill="var(--ink-gold)" />
            <rect x="96" y="24" width="16" height="68" rx="3" fill="var(--ink-gold)" />
          </svg>
        </ParallaxLayer>

        <div className="hearth-desk-band" aria-hidden="true" />

        <div className="relative z-10 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Copy column */}
          <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--clay-bg-surface)] border border-[var(--surface-panel-border)] text-[var(--ink-gold)] text-xs font-bold">
              <span className="w-2 h-2 rounded-full bg-[var(--accent-brand)]" aria-hidden="true" />
              <span>Hearth · Free browser chess</span>
            </div>

            <h1
              id="hearth-hero-heading"
              className="text-3xl sm:text-5xl lg:text-[54px] font-black tracking-tight leading-[1.08] text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Sit at the desk.
              <br />
              Make the first move.
            </h1>

            <p className="text-sm sm:text-base font-medium leading-relaxed text-[var(--ink-dark-muted)] max-w-xl mx-auto lg:mx-0">
              A warm evening study for calm chess. Play a real opening right here against a local Stockfish bot — zero sign-up required.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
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

          {/* Interactive playable hero board */}
          <div className="lg:col-span-6 flex justify-center">
            <LandingBoard />
          </div>
        </div>
      </section>

      {/* Hairline rule drawn on scroll */}
      <div className="max-w-5xl mx-auto px-4 py-6">
        <DrawLine d="M0 10 L400 10" viewBox="0 0 400 20" length={400} className="hearth-rule h-5" />
      </div>

      {/* 02 · CHAPTER: THREE DRAWERS / GAME MODES */}
      <Chapter id="hearth-modes" className="px-4 py-14 sm:py-20" ariaLabelledBy="hearth-modes-heading">
        <div className="max-w-6xl mx-auto">
          <Reveal className="max-w-2xl mb-10">
            <span className="camp-badge camp-badge-yellow mb-3">02 · At the table</span>
            <h2
              id="hearth-modes-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)] mb-2"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Two drawers, ready to open
            </h2>
            <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)]">
              Every practice mode starts immediately as a guest. Create an account only when you want Elo ratings, match history, and friend codes.
            </p>
          </Reveal>

          <FanCards className="grid grid-cols-1 md:grid-cols-12 gap-5">
            <Reveal className="md:col-span-7">
              <article className="hearth-drawer-card p-6 sm:p-8 h-full flex flex-col justify-between gap-6">
                <div>
                  <div className="hearth-drawer-pull mb-5" aria-hidden="true" />
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <span className="w-11 h-11 rounded-xl bg-[var(--accent-brand)] text-[var(--ink-dark)] flex items-center justify-center">
                      <Compass className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-black uppercase tracking-wider text-[var(--ink-gold)]">
                      Guest friendly
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black text-[var(--ink-light)] mb-2">
                    Pass-and-play on one board
                  </h3>
                  <p className="text-sm text-[var(--ink-dark-muted)] leading-relaxed max-w-prose">
                    Set the phone or laptop between two players with optional face-to-face header rotation, configurable hints, undo limits, and local save persistence.
                  </p>
                </div>
                <PlayModeLink
                  href="/play?mode=local"
                  mode="local"
                  className="camp-btn camp-btn-slate min-h-[44px] self-start px-5 py-2.5 text-xs font-black inline-flex items-center gap-2"
                >
                  <span>Open local board</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </PlayModeLink>
              </article>
            </Reveal>

            <Reveal className="md:col-span-5">
              <article className="hearth-drawer-card p-6 sm:p-8 h-full flex flex-col justify-between gap-6">
                <div>
                  <div className="hearth-drawer-pull mb-5" aria-hidden="true" />
                  <div className="flex items-center justify-between gap-3 mb-4">
                    <span className="w-11 h-11 rounded-xl bg-[var(--clay-bg)] border border-[var(--surface-panel-border)] text-[var(--ink-gold)] flex items-center justify-center">
                      <Users className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <span className="text-xs font-black uppercase tracking-wider text-[var(--ink-gold)]">
                      Live sync
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-[var(--ink-light)] mb-2">
                    Private 6-character duels
                  </h3>
                  <p className="text-sm text-[var(--ink-dark-muted)] leading-relaxed">
                    Invite friends by room code, link, or email with real-time clocks, takeback requests, and fair-play Elo tracking.
                  </p>
                </div>
                <PlayModeLink
                  href="/play?mode=friend"
                  mode="friend"
                  className="camp-btn camp-btn-yellow min-h-[44px] self-start px-5 py-2.5 text-xs font-black inline-flex items-center gap-2"
                >
                  <span>Duel a friend</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </PlayModeLink>
              </article>
            </Reveal>
          </FanCards>
        </div>
      </Chapter>

      {/* 03 · CHAPTER: STOCKFISH ENGINE + REPLAY */}
      <Chapter id="hearth-engine" className="px-4 py-14 sm:py-20" ariaLabelledBy="hearth-engine-heading">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <Reveal className="md:col-span-6 space-y-4">
            <span className="camp-badge camp-badge-teal">03 · Zero server lag</span>
            <h2
              id="hearth-engine-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Five calibrated Stockfish bots
            </h2>
            <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)] leading-relaxed max-w-prose">
              Running offline inside a browser Web Worker from {DIFFICULTY_CONFIGS.beginner.label} warmups up to {DIFFICULTY_CONFIGS.expert.label} (~{DIFFICULTY_CONFIGS.expert.uciElo} Elo). Afterwards, inspect every game with move-by-move replay and post-game evaluation.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-1 text-xs font-bold text-[var(--ink-gold)]">
              <span className="inline-flex items-center gap-1.5">
                <Cpu className="w-4 h-4" aria-hidden="true" />
                <span>WASM Web Worker</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <History className="w-4 h-4" aria-hidden="true" />
                <span>PGN Replay &amp; Analysis</span>
              </span>
            </div>
          </Reveal>

          <Reveal className="md:col-span-6">
            <div className="hearth-drawer-card p-6 sm:p-8">
              <div className="flex items-end gap-3 h-40" aria-hidden="true">
                {BOT_BARS.map((bar, idx) => (
                  <div
                    key={bar.label}
                    className={`flex-1 hearth-ladder-bar ${idx === BOT_BARS.length - 1 ? "hearth-ladder-bar-top" : ""}`}
                    style={{ height: `${bar.h}%` }}
                  />
                ))}
              </div>
              <div className="mt-3 flex justify-between text-[11px] font-bold text-[var(--ink-dark-muted)]">
                <span>{BOT_BARS[0].label}</span>
                <span>{BOT_BARS[BOT_BARS.length - 1].label} (~{DIFFICULTY_CONFIGS.expert.uciElo})</span>
              </div>
            </div>
          </Reveal>
        </div>
      </Chapter>

      {/* CLOSING CTA */}
      <Chapter className="px-4 pt-6 pb-20">
        <Reveal className="max-w-4xl mx-auto">
          <div className="hearth-cta-band p-8 sm:p-12 text-center space-y-5">
            <h2
              className="text-2xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Ready for a quiet game?
            </h2>
            <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)] max-w-lg mx-auto">
              Pick a bot, open a local board, or create a private room code in seconds.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/modes"
                className="camp-btn camp-btn-yellow min-h-[44px] px-7 py-3 text-sm font-black inline-flex items-center gap-2"
              >
                <span>Choose a mode</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </Reveal>
      </Chapter>
    </div>
  );
}
