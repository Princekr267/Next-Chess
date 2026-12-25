"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Chess, type Square } from "chess.js";
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { formatThemeLabel, getTacticThemes } from "@/lib/puzzles/catalog";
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

const VERDICTS: Record<RecordedPuzzleMove["classification"], { label: string; badge: string }> = {
  expected: { label: "Best move", badge: "camp-badge-teal" },
  valid_alternative: { label: "Also works", badge: "camp-badge-violet" },
  missed_opportunity: { label: "Missed tactic", badge: "camp-badge-yellow" },
  incorrect: { label: "Mistake", badge: "camp-badge-red" },
};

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
    formatThemeLabel(getTacticThemes(puzzle)[0] ?? "tactics"),
  );

  useEffect(() => {
    if (status === "revealed") return;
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
  }, [hintsUsed, puzzle.difficulty, puzzle.themes, recordedMoves, solutionSans, status]);

  const jumpTo = (idx: number) => {
    const clamped = Math.max(0, Math.min(timeline.length - 1, idx));
    setReplayStep(clamped);
    const frame = timeline[clamped];
    if (frame) {
      onReplayPosition(frame.fen, frame.lastMove);
    }
  };

  const steps = [
    { label: "Start of solution", to: 0, Icon: ChevronsLeft },
    { label: "Previous move", to: replayStep - 1, Icon: ChevronLeft },
    { label: "Next move", to: replayStep + 1, Icon: ChevronRight },
    { label: "End of solution", to: timeline.length - 1, Icon: ChevronsRight },
  ];

  return (
    <section aria-label="Review" className="camp-card-canvas space-y-6 rounded-3xl p-5 sm:p-6">
      <div>
        <h2 className="text-xl font-black text-[var(--mk-ink)]">
          {status === "solved" ? "Solved" : "Solution shown"} in {formatDuration(timeTakenMs)}
        </h2>
        <p className="mt-1 text-sm text-[var(--mk-ink-soft)]">
          {attempts} {attempts === 1 ? "move" : "moves"} tried
          {mode === "coach" ? `, ${hintsUsed} ${hintsUsed === 1 ? "hint" : "hints"} used` : ""}.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-[var(--mk-ink)]">
          {status === "revealed"
            ? `The winning line was ${solutionSans.join(" ")}. Step through it, then try again without looking.`
            : summaryText}
        </p>
        <p className="mt-2 text-sm font-bold text-[var(--mk-ink)]">Practise next: {practiceFocus}</p>
      </div>

      <div>
        <h3 className="mb-3 text-base font-black text-[var(--mk-ink)]">The solution</h3>
        <div className="mb-3 flex flex-wrap gap-2">
          {solutionSans.map((san, idx) => (
            <button
              key={`${idx}-${san}`}
              type="button"
              aria-pressed={replayStep === idx + 1}
              onClick={() => jumpTo(idx + 1)}
              className="clay-chip min-h-[44px] px-3.5 text-sm font-bold"
            >
              {idx + 1}. {san}
            </button>
          ))}
        </div>
        <div className="flex gap-2.5">
          {steps.map(({ label, to, Icon }) => (
            <button
              key={label}
              type="button"
              aria-label={label}
              onClick={() => jumpTo(to)}
              disabled={to < 0 || to >= timeline.length || to === replayStep}
              className="clay-stepper flex items-center justify-center disabled:opacity-40"
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      {recordedMoves.length > 0 && (
        <div>
          <h3 className="mb-1 text-base font-black text-[var(--mk-ink)]">Your moves</h3>
          <ol className="max-h-64 overflow-y-auto pr-1">
            {recordedMoves.map((m, idx) => {
              const verdict = VERDICTS[m.classification];
              return (
                <li key={`${idx}-${m.uci}`} className="mk-rule py-3 first:border-t-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-[var(--mk-ink)]">{m.san}</span>
                    <span className={`camp-badge !normal-case !tracking-normal ${verdict.badge}`}>{verdict.label}</span>
                  </div>
                  <p className="mt-1 text-sm leading-snug text-[var(--mk-ink-soft)]">{m.explanation}</p>
                </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}
