"use client";

import React from "react";
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Clock,
  Eye,
  Lightbulb,
  Loader2,
  RotateCcw,
  Target,
  X,
  XCircle,
} from "lucide-react";
import {
  DIFFICULTY_META,
  formatThemeLabel,
  getTacticThemes,
} from "@/lib/puzzles/catalog";
import type { HintLevel, PuzzleHintContent } from "@/lib/puzzles/hints";
import type { PuzzleItem } from "@/lib/puzzles/types";

export interface PuzzleFeedback {
  kind: "info" | "success" | "error" | "warning";
  text: string;
}

interface PuzzleInfoCardProps {
  variant?: "card" | "floating";
  puzzle: PuzzleItem;
  isCoachMode: boolean;
  modeRating: number;
  isSaved: boolean;
  onToggleSave: () => void;
  status: "playing" | "solved" | "revealed";
  feedback: PuzzleFeedback;
  isEvaluating: boolean;
  activeHint: PuzzleHintContent | null;
  highestHintLevel: 0 | HintLevel;
  cooldownRemaining: number;
  setupApplied: boolean;
  onRequestHint: () => void;
  onRevealSolution: () => void;
  onReset: () => void;
  onNextPuzzle?: () => void;
  onClose?: () => void;
}

/**
 * Displays the current puzzle summary, move feedback, hints, themes, and primary actions.
 * Supports a full sidebar card (`card`) and a compact translucent board overlay (`floating`).
 */
export function PuzzleInfoCard({
  variant = "card",
  puzzle,
  isCoachMode,
  modeRating,
  isSaved,
  onToggleSave,
  status,
  feedback,
  isEvaluating,
  activeHint,
  highestHintLevel,
  cooldownRemaining,
  setupApplied,
  onRequestHint,
  onRevealSolution,
  onReset,
  onNextPuzzle,
  onClose,
}: PuzzleInfoCardProps) {
  const isFloating = variant === "floating";

  // On a phone the card sits between the board and the Exit button, and the
  // toolbar has the same actions, so while solving only the feedback stays.
  const phoneExtra = isFloating && status === "playing" ? "max-lg:portrait:hidden" : "";

  const containerClass = isFloating
    ? "w-full max-h-full overflow-y-auto rounded-2xl border border-[var(--base-dark-border)]/45 bg-[var(--surface-panel-dark)]/75 backdrop-blur-md shadow-xl p-3.5 sm:p-4 space-y-2.5"
    : "camp-card-dark space-y-4 rounded-3xl p-5 sm:p-6";

  const titleClass = isFloating
    ? "text-base sm:text-lg font-black leading-tight text-[var(--ink-light)]"
    : "text-2xl font-black leading-tight text-[var(--ink-light)]";

  const btnMinH = isFloating ? "min-h-[44px] !py-1.5 !px-3 !text-xs" : "min-h-[48px] !text-sm";

  return (
    <section
      aria-label="This puzzle"
      data-puzzle-info-variant={variant}
      className={containerClass}
    >
      <div className={`flex items-start justify-between gap-2.5 ${phoneExtra}`}>
        <div className="min-w-0">
          <h1 className={titleClass}>{puzzle.title}</h1>
          <p className={`mt-1 ${isFloating ? "text-xs" : "text-sm"} text-[var(--ink-dark-muted)]`}>
            {DIFFICULTY_META[puzzle.difficulty].label}, rated {puzzle.rating}. Your{" "}
            {isCoachMode ? "coach" : "solo"} rating:{" "}
            <strong className="font-black tabular-nums text-[var(--ink-light)]">{modeRating}</strong>
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            aria-pressed={isSaved}
            onClick={onToggleSave}
            className={`clay-chip inline-flex items-center gap-1.5 font-bold ${
              isFloating ? "min-h-[44px] px-2.5 text-xs" : "min-h-[44px] px-4 text-sm"
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-current" : ""}`} aria-hidden="true" />
            {isSaved ? "Saved" : "Save"}
          </button>

          {isFloating && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Dismiss puzzle overlay"
              title="Dismiss"
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[var(--base-dark-border)]/40 bg-black/20 text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      <div
        role="status"
        className={`mk-alert ${isFloating ? "!py-2 !px-3 !text-xs" : ""}`}
        data-tone={
          feedback.kind === "success" ? "ok" : feedback.kind === "info" ? "plain" : "bad"
        }
      >
        {isEvaluating ? (
          <Loader2 className="animate-spin motion-reduce:animate-none" aria-hidden="true" />
        ) : feedback.kind === "success" ? (
          <CheckCircle2 aria-hidden="true" />
        ) : feedback.kind === "info" ? (
          <Target aria-hidden="true" />
        ) : (
          <XCircle aria-hidden="true" />
        )}
        <span>{feedback.text}</span>
      </div>

      {activeHint && status === "playing" && (
        <div className={`mk-row ${isFloating ? "px-3 py-2" : "px-4 py-3"}`}>
          <h2 className={`${isFloating ? "text-xs" : "text-sm"} font-bold text-[var(--mk-on-dark)]`}>
            {activeHint.title}
          </h2>
          <p className={`mt-1 ${isFloating ? "text-xs" : "text-sm"} leading-relaxed text-[var(--ink-light)]`}>
            {activeHint.text}
          </p>
        </div>
      )}

      {(isCoachMode || status !== "playing") && (
        <p className={`${isFloating ? "text-xs" : "text-sm"} leading-relaxed text-[var(--ink-dark-muted)] ${phoneExtra}`}>
          <span className="font-bold text-[var(--ink-light)]">Themes: </span>
          {getTacticThemes(puzzle).map(formatThemeLabel).join(", ")}
        </p>
      )}

      <div className={`flex flex-wrap ${isFloating ? "gap-2" : "gap-3 pt-1"} ${phoneExtra}`}>
        {status === "playing" ? (
          <>
            {isCoachMode && highestHintLevel < 3 && (
              <button
                type="button"
                onClick={onRequestHint}
                disabled={!setupApplied || cooldownRemaining > 0 || isEvaluating}
                className={`camp-btn camp-btn-yellow flex-1 ${btnMinH}`}
              >
                {cooldownRemaining > 0 ? (
                  <Clock className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Lightbulb className="h-4 w-4" aria-hidden="true" />
                )}
                {cooldownRemaining > 0
                  ? `Hint ${highestHintLevel + 1} in ${cooldownRemaining}s`
                  : `Hint ${highestHintLevel + 1} of 3`}
              </button>
            )}
            <button
              type="button"
              onClick={onRevealSolution}
              disabled={!setupApplied || isEvaluating}
              className={`camp-btn camp-btn-slate flex-1 ${btnMinH}`}
            >
              <Eye className="h-4 w-4" aria-hidden="true" />
              Show solution
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onReset} className={`camp-btn camp-btn-slate ${btnMinH}`}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Try again
            </button>
            {onNextPuzzle && (
              <button
                type="button"
                onClick={onNextPuzzle}
                className={`camp-btn camp-btn-yellow flex-1 ${btnMinH}`}
              >
                Next puzzle
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
