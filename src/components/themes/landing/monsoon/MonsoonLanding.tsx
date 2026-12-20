"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight, Compass, Cpu, History, Users } from "lucide-react";
import { PlayModeLink } from "@/components/PlayModeLink";
import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";
import "@/lib/scroll/primitives.css";
import "./monsoon.css";
import { Chapter } from "../shared/Chapter";
import { ChapterRail, type ChapterRailItem } from "../shared/ChapterRail";
import { DrawLine } from "../shared/DrawLine";
import { LandingBoard } from "../shared/LandingBoard";
import { Reveal } from "../shared/Reveal";

const MONSOON_RAIL: readonly ChapterRailItem[] = [
  { id: "monsoon-hero", num: "01", label: "Glass" },
  { id: "monsoon-storm", num: "02", label: "Storm" },
  { id: "monsoon-leaf", num: "03", label: "Leaf" },
  { id: "monsoon-engine", num: "04", label: "Engine" },
];

const WEATHER_PHASES = [
  { num: "01", phase: "Drizzle", detail: "Quiet openings under the streetlamp." },
  { num: "02", phase: "Downpour", detail: "Sharp middlegame tactics across wet glass." },
  { num: "03", phase: "Clearing", detail: "Golden puddle light through the endgame." },
] as const;

const BOT_TIERS = [
  { key: "beginner", ...DIFFICULTY_CONFIGS.beginner, pct: 24 },
  { key: "easy", ...DIFFICULTY_CONFIGS.easy, pct: 42 },
  { key: "medium", ...DIFFICULTY_CONFIGS.medium, pct: 60 },
  { key: "hard", ...DIFFICULTY_CONFIGS.hard, pct: 80 },
  { key: "expert", ...DIFFICULTY_CONFIGS.expert, pct: 100 },
] as const;

/**
 * Monsoon landing experience — "Rain on Glass".
 * - Oversized clay-carved `MONSOON` letter wells revealing a parallax rainy streetlamp scene.
 * - Vertical fluted pebbled-glass slats (pure CSS gradients, zero SVG displacement filters).
 * - Playable `LandingBoard` with wet-table reflection and warm brass focus rim.
 * - 3-layer scroll-driven rain streak storm arc (drizzle -> downpour -> golden clearing).
 * - Botanical leaf chapter with scroll-bound swelling/falling droplet + ripple.
 * - Numbered `01-04` side rail, round clay arrow buttons, and beading droplets on glass cards.
 */
export function MonsoonLanding() {
  return (
    <div className="monsoon-landing">
      <ChapterRail items={MONSOON_RAIL} />

      {/* 01 · HERO: MONSOON LETTER WELLS + GLASS SLATS */}
      <section
        id="monsoon-hero"
        aria-labelledby="monsoon-hero-heading"
        className="monsoon-hero"
      >
        <div className="monsoon-glass-slats" aria-hidden="true" />

        <div className="relative z-10 max-w-6xl mx-auto w-full space-y-5 lg:space-y-6">
          {/* Clay-carved letter wells: rainy street & warm streetlamp bokeh shine through */}
          <div className="monsoon-wordmark-well" aria-hidden="true">
            <svg
              viewBox="0 0 1120 185"
              className="w-full max-h-[126px] h-auto block select-none"
              role="presentation"
            >
              <defs>
                <linearGradient id="ms-rain-sky" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: "var(--clay-bg-raised)" }} />
                  <stop offset="55%" style={{ stopColor: "var(--clay-bg-surface)" }} />
                  <stop offset="100%" style={{ stopColor: "var(--surface-well-deep)" }} />
                </linearGradient>
                <radialGradient id="ms-lamp-bokeh" cx="68%" cy="32%" r="42%">
                  <stop offset="0%" style={{ stopColor: "var(--ink-gold)" }} stopOpacity="0.9" />
                  <stop offset="35%" style={{ stopColor: "var(--accent-brand)" }} stopOpacity="0.45" />
                  <stop offset="100%" style={{ stopColor: "var(--clay-bg)" }} stopOpacity="0" />
                </radialGradient>
                <radialGradient id="ms-lamp-bokeh-2" cx="24%" cy="52%" r="28%">
                  <stop offset="0%" style={{ stopColor: "var(--ink-light)" }} stopOpacity="0.34" />
                  <stop offset="100%" style={{ stopColor: "var(--clay-bg)" }} stopOpacity="0" />
                </radialGradient>
                <clipPath id="ms-word-clip">
                  <text
                    x="560"
                    y="144"
                    textAnchor="middle"
                    fontSize="148"
                    fontWeight="900"
                    letterSpacing="8"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    MONSOON
                  </text>
                </clipPath>
              </defs>

              {/* Subtle carved recessed backing for depth */}
              <text
                x="560"
                y="147"
                textAnchor="middle"
                fontSize="148"
                fontWeight="900"
                letterSpacing="8"
                style={{ fontFamily: "var(--font-display)" }}
                fill="var(--surface-well-deep)"
                stroke="var(--accent-brand)"
                strokeOpacity="0.22"
                strokeWidth="2"
              >
                MONSOON
              </text>

              {/* Inner rainy street scene revealed through letters (parallaxed on scroll) */}
              <g clipPath="url(#ms-word-clip)">
                <rect x="0" y="-40" width="1120" height="265" fill="url(#ms-rain-sky)" />
                <g className="monsoon-wordmark-parallax">
                  <rect x="0" y="-40" width="1120" height="265" fill="url(#ms-lamp-bokeh)" />
                  <rect x="0" y="-40" width="1120" height="265" fill="url(#ms-lamp-bokeh-2)" />
                  {/* Illustrated wet leaves silhouette */}
                  <ellipse cx="140" cy="140" rx="165" ry="62" transform="rotate(-18 140 140)" fill="var(--board-sq-dark)" fillOpacity="0.82" />
                  <ellipse cx="960" cy="138" rx="180" ry="68" transform="rotate(14 960 138)" fill="var(--board-sq-dark)" fillOpacity="0.86" />
                  {/* Streetlamp post + glowing bulb */}
                  <rect x="758" y="42" width="6" height="160" fill="var(--ink-dark)" fillOpacity="0.72" />
                  <circle cx="761" cy="48" r="14" fill="var(--ink-gold)" fillOpacity="0.92" />
                  <circle cx="761" cy="48" r="34" fill="var(--accent-brand)" fillOpacity="0.26" />
                  {/* Wet pavement reflection streaks */}
                  <circle cx="290" cy="118" r="18" fill="var(--ink-light)" fillOpacity="0.16" />
                  <circle cx="485" cy="96" r="26" fill="var(--accent-brand)" fillOpacity="0.22" />
                  <circle cx="628" cy="136" r="22" fill="var(--ink-gold)" fillOpacity="0.22" />
                  <line x1="210" y1="0" x2="188" y2="200" stroke="var(--ink-light)" strokeOpacity="0.22" strokeWidth="1.5" />
                  <line x1="410" y1="0" x2="388" y2="200" stroke="var(--ink-light)" strokeOpacity="0.18" strokeWidth="1.5" />
                  <line x1="590" y1="0" x2="568" y2="200" stroke="var(--ink-light)" strokeOpacity="0.22" strokeWidth="1.5" />
                  <line x1="880" y1="0" x2="858" y2="200" stroke="var(--ink-gold)" strokeOpacity="0.22" strokeWidth="1.5" />
                </g>
              </g>

              {/* Hairline brass rim around carved letter wells */}
              <text
                x="560"
                y="144"
                textAnchor="middle"
                fontSize="148"
                fontWeight="900"
                letterSpacing="8"
                style={{ fontFamily: "var(--font-display)" }}
                fill="none"
                stroke="var(--ink-gold)"
                strokeOpacity="0.34"
                strokeWidth="1.2"
              >
                MONSOON
              </text>
            </svg>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-6">
              <p className="monsoon-eyebrow">
                <span className="monsoon-eyebrow-rule" aria-hidden="true" />
                <span>Monsoon · Rain on Glass</span>
              </p>

              <h1
                id="monsoon-hero-heading"
                className="text-3xl sm:text-5xl font-black tracking-tight leading-[1.08] text-[var(--ink-light)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Calm chess behind
                <br />
                the evening rain.
              </h1>

              <p className="text-base font-medium leading-relaxed text-[var(--ink-dark-muted)] max-w-prose">
                A quiet deep-green board lit by one warm streetlamp. Play an opening immediately against a local Stockfish worker — no sign-up required.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <PlayModeLink
                  href="/play?mode=bot"
                  mode="bot"
                  className="monsoon-btn-primary"
                >
                  <span>Play Stockfish</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </PlayModeLink>
                <PlayModeLink
                  href="/play?mode=local"
                  mode="local"
                  className="monsoon-btn-secondary"
                >
                  <span>Pass &amp; Play</span>
                </PlayModeLink>
                <a
                  href="#monsoon-storm"
                  aria-label="Scroll to storm arc and game modes"
                  className="monsoon-arrow-btn monsoon-arrow-hero"
                >
                  <ArrowDown className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col items-center lg:items-end">
              <div className="monsoon-board-frame w-full max-w-[400px]">
                <LandingBoard />
              </div>
              <div className="monsoon-board-reflection max-w-[400px]" aria-hidden="true" />
            </div>
          </div>
        </div>
      </section>

      {/* 02 · STORM ARC + MODES */}
      <Chapter
        id="monsoon-storm"
        className="monsoon-storm-band px-4 sm:px-6 py-16 sm:py-24"
        ariaLabelledBy="monsoon-storm-heading"
      >
        <div className="monsoon-rain-layer monsoon-rain-1" aria-hidden="true" />
        <div className="monsoon-rain-layer monsoon-rain-2" aria-hidden="true" />
        <div className="monsoon-rain-layer monsoon-rain-3" aria-hidden="true" />
        <div className="monsoon-puddle-glow" aria-hidden="true" />

        <div className="relative z-10 max-w-6xl mx-auto space-y-12">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <Reveal className="max-w-2xl space-y-3 monsoon-reveal">
              <p className="monsoon-eyebrow">
                <span className="monsoon-eyebrow-rule" aria-hidden="true" />
                <span>02 · Weather &amp; modes</span>
              </p>
              <h2
                id="monsoon-storm-heading"
                className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                From drizzle to golden clearing
              </h2>
            </Reveal>

            <a
              href="#monsoon-leaf"
              aria-label="Jump to leaf chapter"
              className="monsoon-arrow-btn self-start md:self-auto"
            >
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </a>
          </div>

          {/* Weather arc index strip (semantic list, zero boxy card soup) */}
          <ol className="grid grid-cols-1 md:grid-cols-3 gap-6 border-y border-[var(--surface-panel-border)] py-6">
            {WEATHER_PHASES.map((item) => (
              <li key={item.num} className="space-y-1">
                <span className="text-xs font-mono font-bold text-[var(--ink-gold)]">
                  {item.num} · {item.phase}
                </span>
                <p className="text-sm text-[var(--ink-dark-muted)]">{item.detail}</p>
              </li>
            ))}
          </ol>

          {/* Asymmetric mode showcase: wet glass card + brass-ruled ledger */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <Reveal className="lg:col-span-7 monsoon-reveal">
              <article className="monsoon-glass-card p-7 sm:p-10 space-y-6">
                <div className="flex items-center justify-between gap-3 border-b border-[var(--surface-panel-border)] pb-4">
                  <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    <Compass className="w-4 h-4" aria-hidden="true" />
                    <span>Over the board</span>
                  </span>
                  <span className="text-xs font-mono text-[var(--ink-dark-muted)]">Guest</span>
                </div>
                <h3 className="text-2xl sm:text-3xl font-black text-[var(--ink-light)]">
                  Pass-and-play on one table
                </h3>
                <p className="text-sm sm:text-base text-[var(--ink-dark-muted)] leading-relaxed max-w-prose">
                  Share one phone or laptop across the table with optional face-to-face rotation, undo limits, hints, and local save recovery.
                </p>
                <PlayModeLink
                  href="/play?mode=local"
                  mode="local"
                  className="monsoon-btn-secondary"
                >
                  <span>Open local board</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </PlayModeLink>
              </article>
            </Reveal>

            <Reveal className="lg:col-span-5 monsoon-reveal">
              <div className="monsoon-ledger">
                <article className="monsoon-ledger-row space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    <Users className="w-4 h-4" aria-hidden="true" />
                    <span>Private rooms</span>
                  </div>
                  <h3 className="text-xl font-black text-[var(--ink-light)]">
                    Six-character friend duels
                  </h3>
                  <p className="text-sm text-[var(--ink-dark-muted)] leading-relaxed">
                    Invite friends by room code or link with live clocks, takeback requests, draw offers, and Elo tracking.
                  </p>
                  <PlayModeLink
                    href="/play?mode=friend"
                    mode="friend"
                    className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-extrabold text-[var(--ink-gold)] hover:text-[var(--ink-light)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] rounded-md"
                  >
                    <span>Create a private room</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </PlayModeLink>
                </article>

                <article className="monsoon-ledger-row space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                    <Cpu className="w-4 h-4" aria-hidden="true" />
                    <span>Offline engine</span>
                  </div>
                  <h3 className="text-xl font-black text-[var(--ink-light)]">
                    Solo games vs Stockfish
                  </h3>
                  <p className="text-sm text-[var(--ink-dark-muted)] leading-relaxed">
                    Five calibrated strengths running inside your browser worker, paired with PGN replay afterward.
                  </p>
                  <PlayModeLink
                    href="/play?mode=bot"
                    mode="bot"
                    className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-extrabold text-[var(--ink-gold)] hover:text-[var(--ink-light)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] rounded-md"
                  >
                    <span>Start a bot match</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </PlayModeLink>
                </article>
              </div>
            </Reveal>
          </div>
        </div>
      </Chapter>

      {/* Brass hairline draw */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4">
        <DrawLine d="M0 10 L400 10" viewBox="0 0 400 20" length={400} className="monsoon-rule h-5" />
      </div>

      {/* 03 · LEAF & FALLING DROPLET CHAPTER */}
      <Chapter
        id="monsoon-leaf"
        className="px-4 sm:px-6 py-12 sm:py-20"
        ariaLabelledBy="monsoon-leaf-heading"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <Reveal className="lg:col-span-5 space-y-5 monsoon-reveal">
            <p className="monsoon-eyebrow">
              <span className="monsoon-eyebrow-rule" aria-hidden="true" />
              <span>03 · Stillness</span>
            </p>
            <h2
              id="monsoon-leaf-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Every move leaves a ripple
            </h2>
            <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)] leading-relaxed max-w-prose">
              Designed for unhurried thinking — muted deep greens, low-glare typography, and synthesized rain audio you can enable anytime in the navigation bar.
            </p>
            <a
              href="#monsoon-engine"
              aria-label="Jump to engine calibration section"
              className="monsoon-arrow-btn"
            >
              <ArrowDown className="w-4 h-4" aria-hidden="true" />
            </a>
          </Reveal>

          <Reveal className="lg:col-span-7 monsoon-reveal">
            <div className="monsoon-leaf-stage flex justify-center">
              <svg
                viewBox="0 0 380 280"
                className="w-full max-w-[380px] h-auto"
                aria-hidden="true"
              >
                {/* Broad illustrated botanical leaf */}
                <path
                  d="M42 74 C128 18, 250 38, 292 118 C210 132, 118 118, 42 74 Z"
                  fill="var(--board-sq-dark)"
                  stroke="var(--ink-gold)"
                  strokeOpacity="0.42"
                  strokeWidth="1.5"
                />
                <path
                  d="M46 74 Q168 88 286 116"
                  fill="none"
                  stroke="var(--ink-gold)"
                  strokeOpacity="0.45"
                  strokeWidth="1.4"
                />
                <line x1="112" y1="81" x2="148" y2="56" stroke="var(--ink-light)" strokeOpacity="0.16" strokeWidth="1" />
                <line x1="168" y1="90" x2="210" y2="68" stroke="var(--ink-light)" strokeOpacity="0.16" strokeWidth="1" />
                <line x1="214" y1="99" x2="246" y2="86" stroke="var(--ink-light)" strokeOpacity="0.16" strokeWidth="1" />

                {/* Swelling & falling droplet bound to scroll view() */}
                <path
                  className="monsoon-droplet"
                  d="M292 118 C299 128, 300 136, 292 140 C284 136, 285 128, 292 118 Z"
                  fill="var(--ink-gold)"
                />

                {/* Golden puddle ripple at arrival point */}
                <ellipse
                  className="monsoon-ripple"
                  cx="292"
                  cy="248"
                  rx="48"
                  ry="12"
                  fill="none"
                  stroke="var(--ink-gold)"
                  strokeWidth="1.8"
                />
                <ellipse
                  cx="292"
                  cy="248"
                  rx="76"
                  ry="18"
                  fill="none"
                  stroke="var(--ink-light)"
                  strokeOpacity="0.16"
                  strokeWidth="1"
                />
              </svg>
            </div>
          </Reveal>
        </div>
      </Chapter>

      {/* 04 · ENGINE CALIBRATION */}
      <Chapter
        id="monsoon-engine"
        className="px-4 sm:px-6 py-16 sm:py-24"
        ariaLabelledBy="monsoon-engine-heading"
      >
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <Reveal className="lg:col-span-7 monsoon-reveal">
            <div className="monsoon-glass-card p-6 sm:p-8 space-y-5">
              <div className="flex items-baseline justify-between gap-4 border-b border-[var(--surface-panel-border)] pb-3">
                <h3 className="text-sm font-extrabold uppercase tracking-widest text-[var(--ink-gold)]">
                  Stockfish tiers
                </h3>
                <span className="text-xs font-mono text-[var(--ink-dark-muted)]">UCI Elo target</span>
              </div>

              <ul className="space-y-4">
                {BOT_TIERS.map((tier, idx) => (
                  <li key={tier.key} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-4 text-xs sm:text-sm">
                      <span className="font-bold text-[var(--ink-light)]">{tier.label}</span>
                      <span className="font-mono font-bold text-[var(--ink-dark-muted)]">
                        {"uciElo" in tier && tier.uciElo !== undefined
                          ? `~${tier.uciElo}`
                          : `Skill ${tier.skillLevel} · d${tier.searchLimit.type === "depth" ? tier.searchLimit.depth : "?"}`}
                      </span>
                    </div>
                    <div className="monsoon-scale-track" aria-hidden="true">
                      <div
                        className={`monsoon-scale-fill ${idx === BOT_TIERS.length - 1 ? "monsoon-scale-fill-top" : ""}`}
                        style={{ width: `${tier.pct}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </Reveal>

          <Reveal className="lg:col-span-5 space-y-5 monsoon-reveal">
            <p className="monsoon-eyebrow">
              <span className="monsoon-eyebrow-rule" aria-hidden="true" />
              <span>04 · Offline worker</span>
            </p>
            <h2
              id="monsoon-engine-heading"
              className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Local strength, full replay
            </h2>
            <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)] leading-relaxed max-w-prose">
              Engine search stays in your browser Web Worker from {DIFFICULTY_CONFIGS.beginner.label} through {DIFFICULTY_CONFIGS.expert.label}. Review finished matches with keyboard-steppable PGN replay.
            </p>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--surface-panel-border)]">
              <div className="flex items-start gap-2.5">
                <Cpu className="w-4 h-4 mt-0.5 text-[var(--ink-gold)] shrink-0" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-light)]">WASM Engine</dt>
                  <dd className="text-xs text-[var(--ink-dark-muted)] mt-0.5">Lazy-loaded on first move</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <History className="w-4 h-4 mt-0.5 text-[var(--ink-gold)] shrink-0" aria-hidden="true" />
                <div>
                  <dt className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-light)]">PGN Replay</dt>
                  <dd className="text-xs text-[var(--ink-dark-muted)] mt-0.5">Move-by-move inspection</dd>
                </div>
              </div>
            </dl>
          </Reveal>
        </div>
      </Chapter>

      {/* CLOSING CTA */}
      <Chapter className="px-4 sm:px-6 pt-4 pb-20" ariaLabelledBy="monsoon-cta-heading">
        <Reveal className="max-w-5xl mx-auto monsoon-reveal">
          <div className="monsoon-cta-band p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h2
                id="monsoon-cta-heading"
                className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--ink-light)]"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Ready for a game in the rain?
              </h2>
              <p className="text-sm sm:text-base font-medium text-[var(--ink-dark-muted)]">
                Choose a bot tier, open pass-and-play, or invite a friend by room code.
              </p>
            </div>
            <Link href="/modes" className="monsoon-btn-primary shrink-0">
              <span>Choose a mode</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </Link>
          </div>
        </Reveal>
      </Chapter>
    </div>
  );
}
