"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { PlayModeLink } from "@/components/PlayModeLink";
import { EvergreenBrassCorners } from "@/components/themes/EvergreenEmblem";
import {
  EvergreenHeroPlacard,
  EvergreenLampOverlay,
} from "@/components/themes/EvergreenHeroPlacard";
import { SummerBoardCaustics } from "@/components/themes/SummerBoardCaustics";
import { SunControl } from "@/components/themes/SunControl";
import { useThemeOptional } from "@/components/themes/ThemeProvider";

const SummerHeroIsland = dynamic(
  () =>
    import("@/components/themes/SummerHeroIsland").then(
      (m) => m.SummerHeroIsland,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        aria-hidden="true"
        className="w-full aspect-square max-w-[360px] sm:max-w-[440px] lg:max-w-[490px] mx-auto rounded-[36px] bg-[var(--clay-bg-surface)] opacity-80"
      />
    ),
  },
);
import { authClient } from "@/lib/auth-client";
import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";
import {
  RotateCcw,
  ArrowRight,
  Play,
  Cpu,
  Swords,
} from "lucide-react";

export function TacticianHero() {
  const { data: session } = authClient.useSession();
  const theme = useThemeOptional();
  const [boardFlipped, setBoardFlipped] = useState<boolean>(false);
  const isSummer = Boolean(theme?.isMounted && theme.themeId === "summer");

  if (isSummer) {
    return (
      <section className="relative w-full min-h-[calc(100vh-5rem)] flex flex-col justify-center py-4 sm:py-6 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="w-full flex flex-col lg:flex-row items-center justify-between gap-6 lg:gap-10 z-10">
          {/* Left column: Headline, sub-line, primary coral CTA + ceramic CTA, SunControl */}
          <div className="theme-moment-arrive w-full lg:w-[46%] flex flex-col items-center lg:items-start text-center lg:text-left gap-3.5">
            <div className="clay-fade-in motion-reduce:animate-none inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--clay-bg-surface)] text-[var(--ink-dark)] text-[11px] font-bold border border-[var(--base-dark-border)]/40">
              <span
                className="w-1.5 h-1.5 rounded-full bg-[var(--accent-brand)]"
                aria-hidden="true"
              />
              <span>Next-Chess · Free browser play</span>
              {session?.user && (
                <span className="hidden sm:inline-block border-l border-[var(--base-dark-border)]/35 pl-1.5 font-semibold">
                  @{session.user.name || "player"}
                </span>
              )}
            </div>

            <h1
              style={{ animationDelay: "80ms" }}
              className="clay-hero-enter motion-reduce:animate-none text-3xl sm:text-4xl lg:text-[46px] font-black tracking-tight text-[var(--ink-dark)] leading-[1.08] max-w-xl"
            >
              Long afternoon. One more game?
            </h1>

            <p
              style={{ animationDelay: "140ms" }}
              className="clay-hero-enter motion-reduce:animate-none text-sm sm:text-base text-[var(--ink-dark-muted)] max-w-lg font-medium leading-relaxed"
            >
              Clear glazed tiles across Stockfish bots, local boards, and
              private friend rooms.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <PlayModeLink
                href="/play?mode=bot"
                mode="bot"
                className="camp-btn camp-btn-ember px-5 py-2.5 text-sm font-black inline-flex items-center gap-2 min-h-[44px]"
              >
                <span>Play a blitz</span>
                <ArrowRight className="w-4 h-4" />
              </PlayModeLink>

              <PlayModeLink
                href="/play?mode=local"
                mode="local"
                className="camp-btn camp-btn-white px-5 py-2.5 text-sm font-black inline-flex items-center gap-2 min-h-[44px]"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Local board</span>
              </PlayModeLink>
            </div>

            <SunControl
              variant="hero"
              className="mt-1 w-full max-w-[390px]"
            />
          </div>

          {/* Right column: Floating Glazed Terracotta Poolside Island */}
          <div className="w-full lg:w-[54%] flex justify-center">
            <SummerHeroIsland />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="relative w-full min-h-[calc(100vh-5rem)] flex flex-col justify-center items-center py-2 sm:py-3 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto">
      
      {/* ── AMBIENT CANDLELIGHT GLOW (classic / wood themes only) ───────────── */}
      {!isSummer && (
        <div
          className="absolute top-6 w-[300px] sm:w-[550px] lg:w-[750px] h-[300px] sm:h-[450px] lg:h-[600px] rounded-full pointer-events-none blur-3xl opacity-25"
          style={{
            background:
              "radial-gradient(ellipse at center, rgba(245, 228, 176, 0.35) 0%, rgba(245, 197, 160, 0.15) 50%, transparent 70%)",
          }}
        />
      )}

      {/* ── 1. HERO HEADER: CLEAN, PUNCHY COPY (REMOVED REDUNDANT BUTTONS) ── */}
      <div className="theme-moment-arrive text-center max-w-3xl mx-auto flex flex-col items-center gap-1.5 sm:gap-2 mb-3 sm:mb-4 relative z-10">
        
        {/* Status Pill */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <div
            className="clay-fade-in motion-reduce:animate-none inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[var(--clay-bg-surface)] text-[var(--ink-gold)] text-[11px] font-bold border border-[var(--base-dark-border)]/50 shadow-[4px_6px_12px_rgba(35,24,12,0.4),inset_1px_1px_2px_rgba(253,248,240,0.3)]"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400" aria-hidden="true" />
            <span>Next-Chess · Free browser play</span>
            {session?.user && (
              <span className="hidden sm:inline-block border-l border-amber-900/40 pl-1.5 text-amber-200/90 font-semibold">
                @{session.user.name || "player"}
              </span>
            )}
          </div>
          <EvergreenHeroPlacard />
        </div>

        {/* Main Headline */}
        <h1
          style={{ animationDelay: "80ms" }}
          className="clay-hero-enter motion-reduce:animate-none text-2xl sm:text-4xl lg:text-[44px] font-black tracking-tight text-[var(--ink-light)] leading-[1.12] max-w-2xl"
        >
          {isSummer ? (
            "Long afternoon. One more game?"
          ) : (
            <>
              Sit at the board.{" "}
              <span className="text-[var(--ink-gold)]">
                Play right away.
              </span>
            </>
          )}
        </h1>

        {/* Subtitle */}
        <p
          style={{ animationDelay: "160ms" }}
          className="clay-hero-enter motion-reduce:animate-none text-xs sm:text-sm text-[var(--ink-dark-muted)] max-w-xl font-medium leading-snug px-2"
        >
          {isSummer
            ? "Clear pool stone across bots, local boards, and friend rooms."
            : "Fireside bot sparring, couch pass-and-play, and artisanal carved pieces in pure browser 3D. Play instantly as a guest or duel friends with private room codes."}
        </p>

      </div>

      {/* ── 2. THE GRAND 3D CLAY WORKSTATION (RESTORED TO FULL RICH SIZE) ──── */}
      <div className="w-full flex flex-col lg:flex-row items-center justify-center gap-4 sm:gap-6 lg:gap-8 z-10">
        
        {/* ── A) LEFT BENEFIT CARD: BOT SPARRING HIGHLIGHT ──────────────────── */}
        <div
          style={{ animationDelay: "100ms" }}
          className="clay-fade-in motion-reduce:animate-none ice-surface snow-cap snow-cap-panel frost-corners w-full max-w-[280px] lg:w-68 bg-[var(--clay-bg-surface)] rounded-2xl p-4 sm:p-4.5 border border-[var(--base-dark-border)]/40 flex flex-col justify-between gap-3.5 shadow-[10px_16px_28px_rgba(25,15,6,0.48),-2px_-2px_10px_rgba(92,74,48,0.22),inset_1.5px_1.5px_3px_rgba(253,248,240,0.3)] order-2 lg:order-1"
        >
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="w-9 h-9 rounded-xl bg-amber-400/90 text-amber-950 flex items-center justify-center shadow-sm">
                <Cpu className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-amber-900/40 text-amber-200 border border-amber-700/50 text-[10px] font-bold">
                Stockfish WASM
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-black text-[var(--ink-light)] mb-1">
              Calibrated AI Bots
            </h3>
            <p className="text-xs text-[var(--ink-dark-muted)] leading-relaxed">
              From {DIFFICULTY_CONFIGS.beginner.label} warmups up to{" "}
              {DIFFICULTY_CONFIGS.expert.label} (~{DIFFICULTY_CONFIGS.expert.uciElo} Elo) in local
              Stockfish WASM with zero lag.
            </p>
          </div>

          <PlayModeLink
            href="/play?mode=bot"
            mode="bot"
            className="clay-press w-full py-2 px-3.5 rounded-xl bg-[var(--clay-bg)] hover:bg-[var(--clay-bg-raised)] text-[var(--ink-gold)] text-xs font-black flex items-center justify-between border border-[var(--base-dark-border)]/40 transition-colors shadow-sm"
          >
            <span>{isSummer ? "Play a blitz" : "Spar vs Bot"}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </PlayModeLink>
        </div>

        {/* ── B) CENTER STAGE: 3D CLAY CHESSBOARD (FULL MAJESTIC SIZE) ──────── */}
        <div className="relative flex flex-col items-center order-1 lg:order-2 w-full max-w-[360px] sm:max-w-[430px] md:max-w-[480px] lg:max-w-[500px]">
          
          {/* Perspective 3D Board Frame */}
          <div className={`perspective-board w-full flex justify-center p-0.5 sm:p-1 ${isSummer ? "summer-terrace-board" : ""}`}>
            <div className="board-angle snow-cap snow-cap-board frost-corners relative w-[330px] sm:w-[410px] md:w-[460px] lg:w-[480px] aspect-square bg-[var(--board-tray-bg)] rounded-2xl sm:rounded-3xl p-3 sm:p-5 border-4 sm:border-[6px] border-[var(--board-frame-border)] shadow-[8px_12px_20px_rgba(20,12,4,0.65),inset_2px_2px_5px_rgba(253,248,240,0.22),inset_-3px_-3px_6px_rgba(20,10,3,0.5)]">
              
              {/* Candlelight / Evergreen Lamp Reflection, Brass Inlays & Summer Props */}
              <div className="absolute inset-1.5 rounded-xl sm:rounded-2xl bg-gradient-to-tr from-transparent via-[var(--ink-gold)]/8 to-transparent pointer-events-none z-30" />
              <EvergreenLampOverlay />
              <EvergreenBrassCorners />
              <SummerBoardCaustics />

              {/* Ranks 8-1 on the left edge */}
              <div className="absolute left-1 sm:left-1.5 top-3.5 bottom-3.5 flex flex-col justify-around text-[9px] sm:text-[11px] font-black text-[var(--ink-gold)]/45 select-none z-10">
                {(boardFlipped ? [1, 2, 3, 4, 5, 6, 7, 8] : [8, 7, 6, 5, 4, 3, 2, 1]).map((rank) => (
                  <span key={rank}>{rank}</span>
                ))}
              </div>

              {/* Files a-h on the bottom edge */}
              <div className="absolute bottom-1 left-4 right-4 flex justify-around text-[9px] sm:text-[11px] font-black text-[var(--ink-gold)]/45 select-none z-10">
                {(boardFlipped ? ["h", "g", "f", "e", "d", "c", "b", "a"] : ["a", "b", "c", "d", "e", "f", "g", "h"]).map((file) => (
                  <span key={file}>{file}</span>
                ))}
              </div>

              {/* 8x8 Sculpted Ceramic Chess Grid */}
              <div className="summer-grid relative z-10 w-full h-full grid grid-cols-8 grid-rows-8 rounded-lg sm:rounded-xl overflow-hidden border border-[var(--board-grid-border)] bg-[var(--board-grid-border)] [&_span]:[text-shadow:0_2px_3px_rgba(20,10,3,0.42)]">
                
                {/* ── ROW 8 (Black Pieces Backline) ── */}
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♜</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♞</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♝</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♛</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♚</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♝</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♞</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♜</span></div>

                {/* ── ROW 7 (Black Pawns) ── */}
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♟</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♟</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♟</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♟</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♟</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♟</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♟</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] select-none">♟</span></div>

                {/* ── ROWS 6-3 (Open Board Squares) ── */}
                <div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div>
                <div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div>
                <div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div><div className="bg-[var(--board-sq-dark)]"></div><div className="bg-[var(--board-sq-light)] shadow-inner"></div>

                {/* ── ROW 2 (White Pawns) ── */}
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♙</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♙</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♙</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♙</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♙</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♙</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♙</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♙</span></div>

                {/* ── ROW 1 (White Backline) ── */}
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♖</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♘</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♗</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♕</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♔</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♗</span></div>
                <div className="bg-[var(--board-sq-dark)] flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♘</span></div>
                <div className="bg-[var(--board-sq-light)] shadow-inner flex items-center justify-center"><span className="text-xl sm:text-2xl md:text-[26px] lg:text-[28px] text-amber-100 select-none">♖</span></div>

              </div>
            </div>
          </div>

          {/* Clean Action Ribbon Under Board */}
          <div className="mt-2.5 w-full max-w-[300px] sm:max-w-[340px] md:max-w-[360px] bg-[var(--clay-bg-surface)] rounded-full px-4 py-1.5 flex items-center justify-between border border-[var(--base-dark-border)]/50 shadow-[6px_10px_20px_rgba(25,15,6,0.45),inset_1.5px_1.5px_3px_rgba(253,248,240,0.25)]">
            <button
              onClick={() => setBoardFlipped(!boardFlipped)}
              className="clay-press px-3.5 py-1 rounded-full bg-[var(--clay-bg)] text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)] text-xs font-black flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Flip Board View"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Flip Board</span>
            </button>

            <PlayModeLink
              href="/play?mode=local"
              mode="local"
              className="clay-press px-4 py-1 rounded-full bg-[var(--ink-gold)] text-[var(--ink-warm-accent)] text-xs font-black flex items-center gap-1.5 shadow hover:brightness-105 transition-[filter,transform]"
              title="Launch Live Board"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Play Board</span>
            </PlayModeLink>
          </div>

          {isSummer && (
            <SunControl
              variant="hero"
              className="mt-3 w-full max-w-[340px]"
            />
          )}

        </div>

        {/* ── C) RIGHT BENEFIT CARD: PASS & PLAY & FRIEND DUEL HIGHLIGHT ───── */}
        <div
          style={{ animationDelay: "100ms" }}
          className="clay-fade-in motion-reduce:animate-none ice-surface snow-cap snow-cap-panel frost-corners w-full max-w-[280px] lg:w-72 bg-[var(--clay-bg-surface)] rounded-2xl p-4 sm:p-5 border border-[var(--base-dark-border)]/40 flex flex-col justify-between gap-3.5 shadow-[10px_16px_28px_rgba(25,15,6,0.48),-2px_-2px_10px_rgba(92,74,48,0.22),inset_1.5px_1.5px_3px_rgba(253,248,240,0.3)] order-3"
        >
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <span className="w-9 h-9 rounded-xl bg-[var(--accent-teal)] text-[var(--surface-canvas-top)] flex items-center justify-center shadow-sm">
                <Swords className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-teal-950/70 text-teal-200 border border-teal-700/50 text-[10px] font-bold">
                Live sync
              </span>
            </div>
            <h3 className="text-sm sm:text-base font-black text-[var(--ink-light)] mb-1">
              Local & Online Duels
            </h3>
            <p className="text-xs text-[var(--ink-dark-muted)] leading-relaxed">
              Sit across one device for couch chess, or create a 6-digit room code with real-time live sync.
            </p>
          </div>

          <PlayModeLink
            href="/play?mode=friend"
            mode="friend"
            className="clay-press w-full py-2 px-3.5 rounded-xl bg-[var(--clay-bg)] hover:bg-[var(--clay-bg-raised)] text-[var(--ink-gold)] text-xs font-black flex items-center justify-between border border-[var(--base-dark-border)]/40 transition-colors shadow-sm"
          >
            <span>Duel a Friend</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </PlayModeLink>
        </div>

      </div>

    </section>
  );
}
