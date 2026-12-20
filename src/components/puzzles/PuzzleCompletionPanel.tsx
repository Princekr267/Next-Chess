"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  GraduationCap,
  Lightbulb,
  Sparkles,
  Target,
} from "lucide-react";
import { formatThemeLabel } from "@/lib/puzzles/catalog";
import { buildFallbackPuzzleCoachResponse } from "@/lib/puzzles/coach-prompt";
import { http } from "@/lib/http";
import type {
  PuzzleItem,
  PuzzleSolvingMode,
  RecordedPuzzleMove,
} from "@/lib/puzzles/types";

interface PuzzleCompletionPanelProps {
  puzzle: PuzzleItem;
  mode: PuzzleSolvingMode;
  status: "solved" | "revealed";
  attempts: number;
  hintsUsed: number;
  timeTakenMs: number;
  recordedMoves: RecordedPuzzleMove[];
  onReplayPosition: (fen: string, lastMove: { from: Square; to: Square } | null) => void;
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.round(ms / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function buildReplayTimeline(puzzle: PuzzleItem): Array<{
  fen: string;
  san: string | null;
  lastMove: { from: Square; to: Square } | null;
}> {
  const game = new Chess(puzzle.fen);
  const setup = game.move({
    from: puzzle.setupMove.slice(0, 2) as Square,
    to: puzzle.setupMove.slice(2, 4) as Square,
    promotion: puzzle.setupMove.slice(4, 5) || undefined,
  });

  const timeline: Array<{
    fen: string;
    san: string | null;
    lastMove: { from: Square; to: Square } | null;
  }> = [
    {
      fen: game.fen(),
      san: null,
      lastMove: setup
        ? { from: setup.from, to: setup.to }
        : null,
    },
  ];

  for (const uci of puzzle.solutionMoves) {
    const m = game.move({
      from: uci.slice(0, 2) as Square,
      to: uci.slice(2, 4) as Square,
      promotion: uci.slice(4, 5) || undefined,
    });
    if (!m) break;
    timeline.push({
      fen: game.fen(),
      san: m.san,
      lastMove: { from: m.from, to: m.to },
    });
  }

  return timeline;
}

export function PuzzleCompletionPanel({
  puzzle,
  mode,
  status,
  attempts,
  hintsUsed,
  timeTakenMs,
  recordedMoves,
  onReplayPosition,
}: PuzzleCompletionPanelProps) {
  const timeline = useMemo(() => buildReplayTimeline(puzzle), [puzzle]);
  const [replayStep, setReplayStep] = useState<number>(timeline.length - 1);

  const solutionSans = useMemo(
    () => timeline.map((t) => t.san).filter((s): s is string => Boolean(s)),
    [timeline],
  );

  const [summaryText, setSummaryText] = useState<string>(() => {
    const fallback = buildFallbackPuzzleCoachResponse({
      kind: "post_puzzle_summary",
      difficulty: puzzle.difficulty,
      themes: puzzle.themes,
      solutionSans,
      mistakesCount: recordedMoves.filter(
        (m) => m.classification === "incorrect" || m.classification === "missed_opportunity",
      ).length,
      hintsUsed,
      playedMovesSummary: recordedMoves.map((m) => ({
        san: m.san,
        expectedSan: m.expectedSan,
        classification: m.classification,
        refutationSan: m.refutationSan,
      })),
      allowedSanMoves: [],
      allowedSquares: [],
    });
    return fallback.explanation;
  });
  const [practiceFocus, setPracticeFocus] = useState<string>(
    puzzle.themes[0] ? formatThemeLabel(puzzle.themes[0]) : "Tactical Vision",
  );

  useEffect(() => {
    let cancelled = false;
    const allowedSanSet = new Set<string>(solutionSans);
    const allowedSquareSet = new Set<string>();
    for (const m of recordedMoves) {
      allowedSanSet.add(m.san);
      allowedSanSet.add(m.expectedSan);
      if (m.refutationSan) allowedSanSet.add(m.refutationSan);
      allowedSquareSet.add(m.uci.slice(0, 2));
      allowedSquareSet.add(m.uci.slice(2, 4));
      allowedSquareSet.add(m.expectedUci.slice(0, 2));
      allowedSquareSet.add(m.expectedUci.slice(2, 4));
    }

    async function loadSummary() {
      try {
        const { data } = await http.post<{
          source: "ai" | "template";
          explanation: string;
          practiceFocus?: string;
        }>("/api/puzzles/coach", {
          kind: "post_puzzle_summary",
          difficulty: puzzle.difficulty,
          themes: puzzle.themes,
          solutionSans,
          mistakesCount: recordedMoves.filter(
            (m) => m.classification === "incorrect" || m.classification === "missed_opportunity",
          ).length,
          hintsUsed,
          playedMovesSummary: recordedMoves.map((m) => ({
            san: m.san,
            expectedSan: m.expectedSan,
            classification: m.classification,
            refutationSan: m.refutationSan,
          })),
          allowedSanMoves: Array.from(allowedSanSet),
          allowedSquares: Array.from(allowedSquareSet),
        });
        if (!cancelled) {
          setSummaryText(data.explanation);
          if (data.practiceFocus) setPracticeFocus(data.practiceFocus);
        }
      } catch {
        // Keep deterministic template summary
      }
    }

    void loadSummary();
    return () => {
      cancelled = true;
    };
  }, [hintsUsed, puzzle.difficulty, puzzle.themes, recordedMoves, solutionSans]);

  const jumpTo = (idx: number) => {
    const clamped = Math.max(0, Math.min(timeline.length - 1, idx));
    setReplayStep(clamped);
    const frame = timeline[clamped];
    if (frame) {
      onReplayPosition(frame.fen, frame.lastMove);
    }
  };

  return (
    <div className="space-y-4">
      {/* A. Overall Performance */}
      <div className="p-4 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black text-[var(--ink-light)]">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Overall Performance</span>
          </div>
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--clay-bg)] text-[var(--ink-gold)] border border-[var(--base-dark-border)]/40">
            {mode === "coach" ? "Coach Mode" : "Independent Mode"}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="p-2.5 rounded-xl bg-[var(--clay-bg)]">
            <div className="text-[10px] font-bold uppercase text-[var(--ink-dark-muted)]">
              Status
            </div>
            <div className="text-xs font-black text-emerald-400 mt-0.5">
              {status === "solved" ? "Solved" : "Revealed"}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--clay-bg)]">
            <div className="text-[10px] font-bold uppercase text-[var(--ink-dark-muted)]">
              Attempts
            </div>
            <div className="text-xs font-black text-[var(--ink-light)] mt-0.5">
              {attempts}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--clay-bg)]">
            <div className="text-[10px] font-bold uppercase text-[var(--ink-dark-muted)]">
              Hints Used
            </div>
            <div className="text-xs font-black text-[var(--ink-light)] mt-0.5">
              {hintsUsed}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[var(--clay-bg)]">
            <div className="text-[10px] font-bold uppercase text-[var(--ink-dark-muted)]">
              Time
            </div>
            <div className="text-xs font-black text-[var(--ink-light)] mt-0.5">
              {formatDuration(timeTakenMs)}
            </div>
          </div>
        </div>
      </div>

      {/* B. Move-by-Move Analysis */}
      {recordedMoves.length > 0 && (
        <div className="p-4 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-black text-[var(--ink-light)]">
            <Target className="w-4 h-4 text-[var(--ink-gold)]" aria-hidden="true" />
            <span>Move-by-Move Analysis ({recordedMoves.length})</span>
          </div>

          <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
            {recordedMoves.map((m, idx) => {
              const badge =
                m.classification === "expected"
                  ? { label: "Correct", cls: "bg-emerald-950/70 text-emerald-300 border-emerald-700/50" }
                  : m.classification === "valid_alternative"
                    ? { label: "Alternative", cls: "bg-sky-950/70 text-sky-300 border-sky-700/50" }
                    : m.classification === "missed_opportunity"
                      ? { label: "Missed Tactic", cls: "bg-amber-950/70 text-amber-300 border-amber-700/50" }
                      : { label: "Mistake", cls: "bg-rose-950/70 text-rose-300 border-rose-700/50" };

              return (
                <div
                  key={`${idx}-${m.uci}`}
                  className="p-2.5 rounded-xl bg-[var(--clay-bg)] border border-[var(--base-dark-border)]/30 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[var(--ink-light)]">
                      {idx + 1}. {m.san}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[var(--ink-dark-muted)] leading-snug">
                    {m.explanation}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* C. Best Solution (Replayable) */}
      <div className="p-4 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black text-[var(--ink-light)]">
            <Sparkles className="w-4 h-4 text-[var(--ink-gold)]" aria-hidden="true" />
            <span>Best Solution Replay</span>
          </div>
          <span className="text-[11px] font-bold text-[var(--ink-dark-muted)]">
            Step {replayStep} / {timeline.length - 1}
          </span>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {solutionSans.map((san, idx) => (
            <button
              key={`${idx}-${san}`}
              type="button"
              onClick={() => jumpTo(idx + 1)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                replayStep === idx + 1
                  ? "bg-[var(--ink-gold)] text-[var(--ink-warm-accent)]"
                  : "bg-[var(--clay-bg)] text-[var(--ink-light)] hover:bg-[var(--clay-bg-raised)]"
              }`}
            >
              {idx + 1}. {san}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => jumpTo(0)}
            disabled={replayStep === 0}
            className="p-2 rounded-xl bg-[var(--clay-bg)] text-[var(--ink-light)] disabled:opacity-40 cursor-pointer"
            aria-label="Start of solution"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpTo(replayStep - 1)}
            disabled={replayStep === 0}
            className="p-2 rounded-xl bg-[var(--clay-bg)] text-[var(--ink-light)] disabled:opacity-40 cursor-pointer"
            aria-label="Previous move"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpTo(replayStep + 1)}
            disabled={replayStep >= timeline.length - 1}
            className="p-2 rounded-xl bg-[var(--clay-bg)] text-[var(--ink-light)] disabled:opacity-40 cursor-pointer"
            aria-label="Next move"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => jumpTo(timeline.length - 1)}
            disabled={replayStep >= timeline.length - 1}
            className="p-2 rounded-xl bg-[var(--clay-bg)] text-[var(--ink-light)] disabled:opacity-40 cursor-pointer"
            aria-label="End of solution"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* D. Learning & Improvement */}
      <div className="p-4 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--ink-gold)]/30 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-black text-[var(--ink-light)]">
            <GraduationCap className="w-4 h-4 text-[var(--ink-gold)]" aria-hidden="true" />
            <span>Learning &amp; Improvement</span>
          </div>
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--clay-bg)] text-[var(--ink-gold)]">
            <Lightbulb className="w-3 h-3" aria-hidden="true" />
            Focus: {practiceFocus}
          </span>
        </div>
        <p className="text-xs text-[var(--ink-dark-muted)] leading-relaxed font-medium">
          {summaryText}
        </p>
      </div>
    </div>
  );
}
