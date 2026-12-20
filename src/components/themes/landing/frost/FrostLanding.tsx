"use client";

import Link from "next/link";
import { ArrowRight, Compass, Cpu, History, Users } from "lucide-react";
import { PlayModeLink } from "@/components/PlayModeLink";
import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";
import { usePointerVars } from "@/lib/scroll/usePointerVars";
import "@/lib/scroll/primitives.css";
import "./frost.css";
import { Chapter } from "../shared/Chapter";
import { ChapterRail, type ChapterRailItem } from "../shared/ChapterRail";
import { DrawLine } from "../shared/DrawLine";
import { LandingBoard } from "../shared/LandingBoard";
import { Reveal } from "../shared/Reveal";

const FROST_RAIL: readonly ChapterRailItem[] = [
  { id: "frost-hero", num: "01", label: "Window" },
  { id: "frost-modes", num: "02", label: "Modes" },
  { id: "frost-engine", num: "03", label: "Engine" },
];

const BOT_TIERS = [
  { key: "beginner", ...DIFFICULTY_CONFIGS.beginner, pct: 24 },
  { key: "easy", ...DIFFICULTY_CONFIGS.easy, pct: 42 },
  { key: "medium", ...DIFFICULTY_CONFIGS.medium, pct: 60 },
  { key: "hard", ...DIFFICULTY_CONFIGS.hard, pct: 80 },
  { key: "expert", ...DIFFICULTY_CONFIGS.expert, pct: 100 },
] as const;

/**
 * Frost landing experience — "Winter Window".
 * - Architectural dark-slate frosted pane framed by sash mullions and window sill.
 * - Frost veil clears on scroll (`scroll(root block)`) and around the pointer (compositor-only).
 * - Two sparse CSS-gradient snow layers drift on scroll (2 DOM nodes, zero blur filters).
 * - Asymmetric editorial layout: feature pane + ruled index ledger + horizontal bot scale.
 */
export function FrostLanding() {
  const heroRef = usePointerVars<HTMLElement>(true);

  return (
    <div className="frost-landing">
      <ChapterRail items={FROST_RAIL} />

      {/* 01 · HERO: WINTER WINDOW */}
      <section
        id="frost-hero"
        ref={heroRef}
        aria-labelledby="frost-hero-heading"
        className="frost-hero"
      >
        <div className="frost-mullions" aria-hidden="true" />
        <div className="frost-snow-far" aria-hidden="true" />
        <div className="frost-snow-near" aria-hidden="true" />
        <div className="frost-pane-veil" aria-hidden="true" />
        <div className="frost-sill" aria-hidden="true" />

        <div className="relative z-10 max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6 text-left">
            <p className="frost-eyebrow">
              <span className="frost-eyebrow-rule" aria-hidden="true" />
              <span>Frost · Winter Window</span>
            </p>

            <h1
              id="frost-hero-heading"
              className="text-4xl sm:text-5xl lg:text-[56px] font-black tracking-tight leading-[1.05] text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Quiet glass.
              <br />
              Clear position.
            </h1>

            <p className="text-base font-medium leading-relaxed text-[var(--ink-dark-muted)] max-w-prose">
              Open a clean winter board directly in your browser. Move a piece against the local Stockfish worker with no account, no clutter, and crisp ice contrast.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <PlayModeLink
                href="/play?mode=bot"
                mode="bot"
                className="frost-btn-primary"
              >
                <span>Play Stockfish</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </PlayModeLink>
              <PlayModeLink
                href="/play?mode=local"
                mode="local"
                className="frost-btn-secondary"
              >
                <span>Pass &amp; Play</span>
              </PlayModeLink>
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center lg:justify-end">
            <LandingBoard />
          </div>
        </div>
      </section>

      {/* Window sash hairline draw */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-2">
        <DrawLine d="M0 10 L400 10" viewBox="0 0 400 20" length={400} className="frost-rule h-5" />
      </div>

      {/* 02 · MODES: FEATURE PANE + RULED INDEX LEDGER */}
      <Chapter
        id="frost-modes"
        className="px-4 sm:px-6 py-16 sm:py-24"
        ariaLabelledBy="frost-modes-heading"
      >
        <div className="max-w-6xl mx-auto">
          <Reveal className="max-w-2xl mb-12 space-y-3 frost-crystallize">
            <p className="frost-eyebrow">
              <span className="frost-eyebrow-rule" aria-hidden="true" />
              <span>02 · Formats</span>
            </p>
            <h2
              id="frost-modes-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Three ways to start a game
            </h2>
            <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)] max-w-prose">
              Local play and bot matches run immediately as a guest. Sign in only when you want saved history, Elo tracking, and friend codes.
            </p>
          </Reveal>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            {/* Dominant left pane: Pass-and-play */}
            <Reveal className="lg:col-span-7 frost-crystallize">
              <article className="frost-pane-frame p-7 sm:p-10 space-y-6">
                <div className="flex items-center justify-between gap-4 border-b border-[var(--surface-panel-border)] pb-4">
                  <span className="inline-flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    <Compass className="w-4 h-4" aria-hidden="true" />
                    <span>Over the board</span>
                  </span>
                  <span className="text-xs font-mono font-bold text-[var(--ink-dark-muted)]">
                    01
                  </span>
                </div>

                <div className="space-y-3">
                  <h3 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--ink-light)]">
                    Pass-and-play on a single screen
                  </h3>
                  <p className="text-sm sm:text-base text-[var(--ink-dark-muted)] leading-relaxed max-w-prose">
                    Share one phone or laptop across the table with optional face-to-face rotation, undo limits, hints, and automatic local save recovery.
                  </p>
                </div>

                <dl className="grid grid-cols-3 gap-4 border-t border-[var(--surface-panel-border)] pt-5 text-xs">
                  <div>
                    <dt className="font-bold uppercase tracking-wider text-[var(--ink-dark-muted)]">Players</dt>
                    <dd className="mt-1 font-black text-[var(--ink-light)]">2 local</dd>
                  </div>
                  <div>
                    <dt className="font-bold uppercase tracking-wider text-[var(--ink-dark-muted)]">Sign-in</dt>
                    <dd className="mt-1 font-black text-[var(--ink-light)]">Not required</dd>
                  </div>
                  <div>
                    <dt className="font-bold uppercase tracking-wider text-[var(--ink-dark-muted)]">Saves</dt>
                    <dd className="mt-1 font-black text-[var(--ink-light)]">In browser</dd>
                  </div>
                </dl>

                <div className="pt-1">
                  <PlayModeLink
                    href="/play?mode=local"
                    mode="local"
                    className="frost-btn-secondary"
                  >
                    <span>Open local board</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </PlayModeLink>
                </div>
              </article>
            </Reveal>

            {/* Right ruled ledger (breaks card-grid monotony) */}
            <Reveal className="lg:col-span-5 frost-crystallize">
              <div className="frost-ledger">
                <article className="frost-ledger-row space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                      <Users className="w-4 h-4" aria-hidden="true" />
                      <span>Private rooms</span>
                    </span>
                    <span className="text-xs font-mono font-bold text-[var(--ink-dark-muted)]">02</span>
                  </div>
                  <h3 className="text-xl font-black text-[var(--ink-light)]">
                    Six-character friend duels
                  </h3>
                  <p className="text-sm text-[var(--ink-dark-muted)] leading-relaxed">
                    Share a room code or invite link for live-synced clocks, takeback requests, draw offers, and Elo scoring.
                  </p>
                  <div className="pt-1">
                    <PlayModeLink
                      href="/play?mode=friend"
                      mode="friend"
                      className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-extrabold text-[var(--ink-gold)] hover:text-[var(--ink-light)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] rounded-md"
                    >
                      <span>Create a private room</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </PlayModeLink>
                  </div>
                </article>

                <article className="frost-ledger-row space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                      <Cpu className="w-4 h-4" aria-hidden="true" />
                      <span>Browser engine</span>
                    </span>
                    <span className="text-xs font-mono font-bold text-[var(--ink-dark-muted)]">03</span>
                  </div>
                  <h3 className="text-xl font-black text-[var(--ink-light)]">
                    Solo sparring against Stockfish
                  </h3>
                  <p className="text-sm text-[var(--ink-dark-muted)] leading-relaxed">
                    Five calibrated strengths running offline in a Web Worker — pause, analyze, and replay every move afterward.
                  </p>
                  <div className="pt-1">
                    <PlayModeLink
                      href="/play?mode=bot"
                      mode="bot"
                      className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-extrabold text-[var(--ink-gold)] hover:text-[var(--ink-light)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] rounded-md"
                    >
                      <span>Start a bot match</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </PlayModeLink>
                  </div>
                </article>
              </div>
            </Reveal>
          </div>
        </div>
      </Chapter>

      {/* 03 · ENGINE CALIBRATION (full-bleed tonal break, horizontal scale) */}
      <Chapter
        id="frost-engine"
        className="frost-band-muted px-4 sm:px-6 py-16 sm:py-24"
        ariaLabelledBy="frost-engine-heading"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          {/* Left: horizontal strength calibration ledger */}
          <Reveal className="lg:col-span-7 frost-crystallize">
            <div className="frost-pane-frame p-6 sm:p-8 space-y-5">
              <div className="flex items-baseline justify-between gap-4 border-b border-[var(--surface-panel-border)] pb-3">
                <h3 className="text-sm font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                  Stockfish tiers
                </h3>
                <span className="text-xs font-mono text-[var(--ink-dark-muted)]">
                  UCI Elo target
                </span>
              </div>

              <ul className="space-y-4">
                {BOT_TIERS.map((tier, idx) => (
                  <li key={tier.key} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-4 text-xs sm:text-sm">
                      <span className="font-bold text-[var(--ink-light)]">
                        {tier.label}
                      </span>
                      <span className="font-mono font-bold text-[var(--ink-dark-muted)]">
                        {"uciElo" in tier && tier.uciElo !== undefined
                          ? `~${tier.uciElo}`
                          : `Skill ${tier.skillLevel} · d${tier.searchLimit.type === "depth" ? tier.searchLimit.depth : "?"}`}
                      </span>
                    </div>
                    <div className="frost-scale-track" aria-hidden="true">
                      <div
                        className={`frost-scale-fill ${idx === BOT_TIERS.length - 1 ? "frost-scale-fill-top" : ""}`}
                        style={{ width: `${tier.pct}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          {/* Right: concise engine & replay spec */}
          <Reveal className="lg:col-span-5 space-y-5 frost-crystallize">
            <p className="frost-eyebrow">
              <span className="frost-eyebrow-rule" aria-hidden="true" />
              <span>03 · Offline worker</span>
            </p>
            <h2
              id="frost-engine-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Measured thinking, zero server wait
            </h2>
            <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)] leading-relaxed max-w-prose">
              Engine search stays inside your browser Web Worker from {DIFFICULTY_CONFIGS.beginner.label} warmups through {DIFFICULTY_CONFIGS.expert.label}. Step back through finished games with PGN replay and evaluation.
            </p>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--surface-panel-border)]">
              <div className="flex items-start gap-2.5">
                <Cpu className="w-4 h-4 mt-0.5 text-[var(--ink-gold)] shrink-0" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-light)]">
                    WASM Engine
                  </dt>
                  <dd className="text-xs text-[var(--ink-dark-muted)] mt-0.5">
                    Lazy-loaded on first move
                  </dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <History className="w-4 h-4 mt-0.5 text-[var(--ink-gold)] shrink-0" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-light)]">
                    PGN Replay
                  </dt>
                  <dd className="text-xs text-[var(--ink-dark-muted)] mt-0.5">
                    Keyboard-steppable move log
                  </dd>
                </div>
              </div>
            </dl>
          </Reveal>
        </div>
      </Chapter>

      {/* CLOSING CTA */}
      <Chapter className="px-4 sm:px-6 py-16 sm:py-20" ariaLabelledBy="frost-cta-heading">
        <Reveal className="max-w-5xl mx-auto frost-crystallize">
          <div className="frost-cta-band p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2
                id="frost-cta-heading"
                className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--ink-light)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Ready for a clear board?
              </h2>
              <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)]">
                Pick a bot strength, open pass-and-play, or invite a friend with a room code.
              </p>
            </div>
            <Link href="/modes" className="frost-btn-primary shrink-0">
              <span>Choose a mode</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
      </Chapter>
    </div>
  );
}
