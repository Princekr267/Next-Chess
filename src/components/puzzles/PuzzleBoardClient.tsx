"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chess, type Square } from "chess.js";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Brain,
  CheckCircle2,
  Clock,
  Eye,
  GraduationCap,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  MemoizedChessboard,
  type PieceDropArgs,
  type SquareClickArgs,
} from "@/components/chess/MemoizedChessboard";
import {
  PromotionModal,
  type PromotionPiece,
} from "@/components/chess/PromotionModal";
import {
  DIFFICULTY_META,
  formatThemeLabel,
  getPlayerColorForPuzzle,
} from "@/lib/puzzles/catalog";
import { buildDefaultMoveFeedback } from "@/lib/puzzles/evaluator";
import {
  buildPuzzleHint,
  HINT_COOLDOWN_SECONDS,
  type HintLevel,
  type PuzzleHintContent,
} from "@/lib/puzzles/hints";
import { recommendNextPuzzle } from "@/lib/puzzles/recommender";
import { getRatingForMode, getStreakForMode } from "@/lib/puzzles/storage";
import { http } from "@/lib/http";
import type {
  PuzzleDifficulty,
  PuzzleItem,
  PuzzleSolvingMode,
  RecordedPuzzleMove,
  UserPuzzleState,
} from "@/lib/puzzles/types";
import { PuzzleCompletionPanel } from "./PuzzleCompletionPanel";
import { usePuzzleEngine } from "./usePuzzleEngine";
import { usePuzzleState } from "./usePuzzleState";

interface PuzzleBoardClientProps {
  puzzle: PuzzleItem;
  initialDifficulty?: PuzzleDifficulty;
  initialMode?: PuzzleSolvingMode;
}

function parseUciMove(uci: string): {
  from: Square;
  to: Square;
  promotion?: PromotionPiece;
} {
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    promotion: (uci.slice(4, 5) as PromotionPiece) || undefined,
  };
}

function getSanForUci(fen: string, uci: string): string {
  try {
    const probe = new Chess(fen);
    const move = probe.move(parseUciMove(uci));
    return move ? move.san : uci;
  } catch {
    return uci;
  }
}

export function PuzzleBoardClient({
  puzzle,
  initialDifficulty,
  initialMode,
}: PuzzleBoardClientProps) {
  const router = useRouter();
  const {
    state,
    preferredDifficulty,
    preferredMode,
    toggleSave,
    recordOutcome,
  } = usePuzzleState();
  const { warmUp, evaluateUnfamiliarMove } = usePuzzleEngine();

  const activeDifficulty = initialDifficulty ?? preferredDifficulty;
  const activeMode = initialMode ?? preferredMode;
  const isCoachMode = activeMode === "coach";

  const playerColor = useMemo(() => getPlayerColorForPuzzle(puzzle), [puzzle]);
  const playerTurnChar = playerColor === "white" ? "w" : "b";

  const gameRef = useRef<Chess>(new Chess(puzzle.fen));
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);
  const startTimeRef = useRef<number>(0);

  const [fen, setFen] = useState<string>(puzzle.fen);
  const [setupApplied, setSetupApplied] = useState(false);
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [lastMove, setLastMove] = useState<{ from: Square; to: Square } | null>(null);
  const [hintSquare, setHintSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
  } | null>(null);

  const [attemptsCount, setAttemptsCount] = useState(0);
  const [hadMistake, setHadMistake] = useState(false);
  const [recordedMoves, setRecordedMoves] = useState<RecordedPuzzleMove[]>([]);
  const [isEvaluating, setIsEvaluating] = useState(false);

  // 3-Level Hint State
  const [highestHintLevel, setHighestHintLevel] = useState<0 | HintLevel>(0);
  const [activeHint, setActiveHint] = useState<PuzzleHintContent | null>(null);
  const [cooldownRemaining, setCooldownRemaining] = useState(0);

  const [status, setStatus] = useState<"playing" | "solved" | "revealed">("playing");
  const [completionTimeMs, setCompletionTimeMs] = useState(0);
  const [feedback, setFeedback] = useState<{
    kind: "info" | "success" | "error" | "warning";
    text: string;
  }>({
    kind: "info",
    text: isCoachMode
      ? `Coach Mode active: Find the best move for ${playerColor === "white" ? "White" : "Black"}.`
      : `Independent Mode: Find the best move for ${playerColor === "white" ? "White" : "Black"}.`,
  });
  const [latestState, setLatestState] = useState<UserPuzzleState | null>(null);

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  // Cooldown tick for Hint 2 / Hint 3
  useEffect(() => {
    if (cooldownRemaining <= 0) return;
    const t = setTimeout(() => {
      setCooldownRemaining((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearTimeout(t);
  }, [cooldownRemaining]);

  const resetPuzzle = useCallback(() => {
    clearTimers();
    const fresh = new Chess(puzzle.fen);
    gameRef.current = fresh;
    startTimeRef.current = Date.now();
    setFen(fresh.fen());
    setSetupApplied(false);
    setSolutionIndex(0);
    setSelectedSquare(null);
    setLastMove(null);
    setHintSquare(null);
    setPendingPromotion(null);
    setAttemptsCount(0);
    setHadMistake(false);
    setRecordedMoves([]);
    setIsEvaluating(false);
    setHighestHintLevel(0);
    setActiveHint(null);
    setCooldownRemaining(0);
    setCompletionTimeMs(0);
    setStatus("playing");
    setFeedback({
      kind: "info",
      text: isCoachMode
        ? `Coach Mode active: Find the best move for ${playerColor === "white" ? "White" : "Black"}.`
        : `Independent Mode: Find the best move for ${playerColor === "white" ? "White" : "Black"}.`,
    });

    const t = setTimeout(() => {
      const setup = parseUciMove(puzzle.setupMove);
      const moved = fresh.move(setup);
      if (moved) {
        setFen(fresh.fen());
        setLastMove({ from: setup.from, to: setup.to });
      }
      setSetupApplied(true);
    }, 320);
    timersRef.current.push(t);
  }, [clearTimers, isCoachMode, playerColor, puzzle.fen, puzzle.setupMove]);

  useEffect(() => {
    const setupTimer = setTimeout(() => {
      const fresh = new Chess(puzzle.fen);
      const setup = parseUciMove(puzzle.setupMove);
      const moved = fresh.move(setup);
      if (moved) {
        gameRef.current = fresh;
        setFen(fresh.fen());
        setLastMove({ from: setup.from, to: setup.to });
      }
      setSetupApplied(true);
      timersRef.current = timersRef.current.filter((timer) => timer !== setupTimer);
    }, 320);
    timersRef.current.push(setupTimer);

    if (isCoachMode) {
      warmUp();
    }
    return () => clearTimers();
  }, [clearTimers, isCoachMode, puzzle.fen, puzzle.setupMove, warmUp]);

  const effectiveState = latestState ?? state;
  const isSaved = effectiveState.savedIds.includes(puzzle.id);
  const modeRating = getRatingForMode(effectiveState, activeMode);
  const modeStreak = getStreakForMode(effectiveState, activeMode);

  const solvedIds = useMemo(() => {
    const set = new Set<string>();
    for (const [id, rec] of Object.entries(effectiveState.progressById)) {
      if (rec.status === "solved") set.add(id);
    }
    return set;
  }, [effectiveState.progressById]);

  const nextRecommendation = useMemo(
    () =>
      recommendNextPuzzle({
        preferredDifficulty: activeDifficulty,
        userPuzzleRating: modeRating,
        streak: modeStreak,
        solvedIds,
        themeStats: effectiveState.themeStats,
        excludeId: puzzle.id,
      }),
    [
      activeDifficulty,
      modeRating,
      modeStreak,
      solvedIds,
      effectiveState.themeStats,
      puzzle.id,
    ],
  );

  const finalizeSolve = useCallback(
    (usedAltLine: boolean) => {
      const elapsed = Math.max(1000, Date.now() - startTimeRef.current);
      setCompletionTimeMs(elapsed);
      setStatus("solved");
      const outcome =
        hadMistake || highestHintLevel > 0 ? "solved_retry" : "solved_clean";
      setFeedback({
        kind: "success",
        text: usedAltLine
          ? "Puzzle solved with a valid alternative strategy!"
          : outcome === "solved_clean"
            ? "Puzzle solved cleanly! Your rating increased."
            : "Puzzle solved!",
      });
      void recordOutcome(puzzle.id, outcome, {
        mode: activeMode,
        hintsUsed: highestHintLevel,
        timeTakenMs: elapsed,
      }).then((updated) => {
        if (updated) setLatestState(updated);
      });
    },
    [activeMode, hadMistake, highestHintLevel, puzzle.id, recordOutcome],
  );

  const processPlayerMove = useCallback(
    async (from: Square, to: Square, promotion?: PromotionPiece) => {
      if (!setupApplied || status !== "playing" || isEvaluating) return;
      const current = gameRef.current;
      if (current.turn() !== playerTurnChar) return;

      const fenBefore = current.fen();
      const probe = new Chess(fenBefore);
      let played;
      try {
        played = probe.move({ from, to, promotion });
      } catch {
        return;
      }
      if (!played) return;

      const playedUci = `${played.from}${played.to}${played.promotion ?? ""}`;
      const expectedUci = puzzle.solutionMoves[solutionIndex];
      if (!expectedUci) return;
      const expectedSan = getSanForUci(fenBefore, expectedUci);
      const isExpected = playedUci === expectedUci;
      const isCheckmate = probe.isCheckmate();

      setAttemptsCount((c) => c + 1);
      setSelectedSquare(null);

      // 1. Fast path: exact expected solution or immediate checkmate
      if (isExpected || isCheckmate) {
        const classification = isExpected ? "expected" : "valid_alternative";
        const explanation = buildDefaultMoveFeedback({
          classification,
          playedSan: played.san,
          expectedSan,
          difficulty: puzzle.difficulty,
        });

        current.move({ from, to, promotion });
        setFen(current.fen());
        setLastMove({ from, to });
        setHintSquare(null);
        setRecordedMoves((prev) => [
          ...prev,
          {
            stepIndex: solutionIndex,
            uci: playedUci,
            san: played.san,
            expectedUci,
            expectedSan,
            classification,
            explanation,
          },
        ]);

        const nextIdx = solutionIndex + 1;
        if (nextIdx >= puzzle.solutionMoves.length || current.isCheckmate()) {
          finalizeSolve(!isExpected && isCheckmate);
          return;
        }

        setSolutionIndex(nextIdx);
        if (isCoachMode) {
          setFeedback({
            kind: "success",
            text: explanation,
          });
        } else {
          setFeedback({
            kind: "info",
            text: "Move accepted. Continue the sequence.",
          });
        }

        const replyUci = puzzle.solutionMoves[nextIdx];
        const t = setTimeout(() => {
          const reply = parseUciMove(replyUci);
          const applied = gameRef.current.move(reply);
          if (applied) {
            setFen(gameRef.current.fen());
            setLastMove({ from: reply.from, to: reply.to });
            setSolutionIndex(nextIdx + 1);
          }
        }, 300);
        timersRef.current.push(t);
        return;
      }

      // 2. Non-expected move: Independent Mode records & lets player retry without coaching
      if (!isCoachMode) {
        setHadMistake(true);
        setRecordedMoves((prev) => [
          ...prev,
          {
            stepIndex: solutionIndex,
            uci: playedUci,
            san: played.san,
            expectedUci,
            expectedSan,
            classification: "incorrect",
            explanation: `Played ${played.san} instead of ${expectedSan}.`,
          },
        ]);
        setFeedback({
          kind: "error",
          text: "Not the solution — try another move.",
        });
        return;
      }

      // 3. Coach Mode: Stockfish analyses unfamiliar move, then LLM communicates findings
      setIsEvaluating(true);
      setFeedback({
        kind: "info",
        text: `Coach is analysing ${played.san} with Stockfish...`,
      });

      try {
        const expectedProbe = new Chess(fenBefore);
        expectedProbe.move(parseUciMove(expectedUci));

        let classification: "expected" | "valid_alternative" | "missed_opportunity" | "incorrect" =
          "incorrect";
        let expectedCp = 0;
        let playedCp = 0;
        let mateExpected: number | null = null;
        let matePlayed: number | null = null;
        let refutationSan: string | undefined;

        try {
          const evalRes = await evaluateUnfamiliarMove({
            playedUci,
            expectedUci,
            isCheckmate: false,
            afterPlayedFen: probe.fen(),
            afterExpectedFen: expectedProbe.fen(),
          });
          classification = evalRes.classification;
          expectedCp = evalRes.expectedCp;
          playedCp = evalRes.playedCp;
          mateExpected = evalRes.mateExpected;
          matePlayed = evalRes.matePlayed;
          if (evalRes.refutationUci) {
            refutationSan = getSanForUci(probe.fen(), evalRes.refutationUci);
          }
        } catch {
          // Graceful fallback if Stockfish worker fails or times out
          classification = "incorrect";
        }

        let explanation = buildDefaultMoveFeedback({
          classification,
          playedSan: played.san,
          expectedSan,
          refutationSan,
          difficulty: puzzle.difficulty,
        });

        try {
          const allowedSans = [played.san, expectedSan];
          if (refutationSan) allowedSans.push(refutationSan);
          const allowedSquares = [
            played.from,
            played.to,
            expectedUci.slice(0, 2),
            expectedUci.slice(2, 4),
          ];

          const { data } = await http.post<{
            source: "ai" | "template";
            explanation: string;
          }>("/api/puzzles/coach", {
            kind: "move_feedback",
            difficulty: puzzle.difficulty,
            themes: puzzle.themes,
            playedSan: played.san,
            expectedSan,
            classification,
            ...(refutationSan ? { refutationSan } : {}),
            allowedSanMoves: allowedSans,
            allowedSquares,
          });
          explanation = data.explanation;
        } catch {
          // Keep deterministic Stockfish template feedback
        }

        setRecordedMoves((prev) => [
          ...prev,
          {
            stepIndex: solutionIndex,
            uci: playedUci,
            san: played.san,
            expectedUci,
            expectedSan,
            classification,
            evalBeforeCp: expectedCp,
            evalAfterCp: playedCp,
            mateBefore: mateExpected ?? undefined,
            mateAfter: matePlayed ?? undefined,
            refutationSan,
            explanation,
          },
        ]);

        if (classification === "valid_alternative") {
          current.move({ from, to, promotion });
          setFen(current.fen());
          setLastMove({ from, to });
          setHintSquare(null);
          finalizeSolve(true);
          return;
        }

        setHadMistake(true);
        setFeedback({
          kind: classification === "missed_opportunity" ? "warning" : "error",
          text: explanation,
        });
      } finally {
        setIsEvaluating(false);
      }
    },
    [
      evaluateUnfamiliarMove,
      finalizeSolve,
      isCoachMode,
      isEvaluating,
      playerTurnChar,
      puzzle.difficulty,
      puzzle.solutionMoves,
      puzzle.themes,
      setupApplied,
      solutionIndex,
      status,
    ],
  );

  const tryMoveOrPromptPromotion = useCallback(
    (from: Square, to: Square): boolean => {
      if (!setupApplied || status !== "playing" || isEvaluating) return false;
      const current = gameRef.current;
      if (current.turn() !== playerTurnChar) return false;

      const piece = current.get(from);
      const isPromotion =
        piece?.type === "p" &&
        ((piece.color === "w" && to[1] === "8") ||
          (piece.color === "b" && to[1] === "1"));

      const probe = new Chess(current.fen());
      let legalMove;
      try {
        legalMove = probe.move({ from, to, promotion: isPromotion ? "q" : undefined });
      } catch {
        return false;
      }
      if (!legalMove) return false;

      if (isPromotion) {
        setPendingPromotion({ from, to });
        return true;
      }

      const playedUci = `${legalMove.from}${legalMove.to}`;
      const expectedUci = puzzle.solutionMoves[solutionIndex];
      const willAcceptImmediately = playedUci === expectedUci || probe.isCheckmate();

      void processPlayerMove(from, to);
      // Only return true to react-chessboard when the move is immediately committed;
      // returning false on wrong/unfamiliar moves snaps the piece back cleanly without desync.
      return willAcceptImmediately;
    },
    [
      isEvaluating,
      playerTurnChar,
      processPlayerMove,
      puzzle.solutionMoves,
      setupApplied,
      solutionIndex,
      status,
    ],
  );

  const handlePieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropArgs): boolean => {
      if (!targetSquare) return false;
      return tryMoveOrPromptPromotion(sourceSquare as Square, targetSquare as Square);
    },
    [tryMoveOrPromptPromotion],
  );

  const handleSquareClick = useCallback(
    ({ square }: SquareClickArgs) => {
      if (!setupApplied || status !== "playing" || isEvaluating) return;
      const sq = square as Square;
      const current = gameRef.current;
      if (current.turn() !== playerTurnChar) return;

      if (selectedSquare) {
        if (selectedSquare === sq) {
          setSelectedSquare(null);
          return;
        }
        const pieceAtTarget = current.get(sq);
        if (!pieceAtTarget || pieceAtTarget.color !== playerTurnChar) {
          void tryMoveOrPromptPromotion(selectedSquare, sq);
          return;
        }
      }

      const piece = current.get(sq);
      if (piece && piece.color === playerTurnChar) {
        setSelectedSquare(sq);
      } else {
        setSelectedSquare(null);
      }
    },
    [
      isEvaluating,
      playerTurnChar,
      selectedSquare,
      setupApplied,
      status,
      tryMoveOrPromptPromotion,
    ],
  );

  const handleRequestHint = useCallback(() => {
    if (!setupApplied || status !== "playing" || cooldownRemaining > 0) return;
    const nextLevel = Math.min(3, highestHintLevel + 1) as HintLevel;
    const expected = puzzle.solutionMoves[solutionIndex];
    if (!expected) return;

    const hint = buildPuzzleHint(nextLevel, puzzle, gameRef.current.fen(), expected);
    setHighestHintLevel(nextLevel);
    setActiveHint(hint);
    if (hint.highlightSquare) {
      setHintSquare(hint.highlightSquare);
      setSelectedSquare(hint.highlightSquare);
    }

    const upcomingLevel = nextLevel + 1;
    if (upcomingLevel === 2 || upcomingLevel === 3) {
      setCooldownRemaining(HINT_COOLDOWN_SECONDS[upcomingLevel]);
    }
  }, [
    cooldownRemaining,
    highestHintLevel,
    puzzle,
    setupApplied,
    solutionIndex,
    status,
  ]);

  const handleRevealSolution = useCallback(() => {
    if (!setupApplied || status !== "playing") return;
    clearTimers();
    const elapsed = Math.max(1000, Date.now() - startTimeRef.current);
    setCompletionTimeMs(elapsed);
    setStatus("revealed");
    setHintSquare(null);
    setSelectedSquare(null);

    const remaining = puzzle.solutionMoves.slice(solutionIndex);
    remaining.forEach((uci, idx) => {
      const t = setTimeout(() => {
        const parsed = parseUciMove(uci);
        const moved = gameRef.current.move(parsed);
        if (moved) {
          setFen(gameRef.current.fen());
          setLastMove({ from: parsed.from, to: parsed.to });
        }
      }, idx * 420);
      timersRef.current.push(t);
    });

    setFeedback({
      kind: "error",
      text: "Solution revealed. Review the analysis below and try the next puzzle.",
    });
    void recordOutcome(puzzle.id, "failed", {
      mode: activeMode,
      hintsUsed: highestHintLevel,
      timeTakenMs: elapsed,
    }).then((updated) => {
      if (updated) setLatestState(updated);
    });
  }, [
    activeMode,
    clearTimers,
    highestHintLevel,
    puzzle.id,
    puzzle.solutionMoves,
    recordOutcome,
    setupApplied,
    solutionIndex,
    status,
  ]);

  const squareStyles = useMemo(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (lastMove) {
      styles[lastMove.from] = { backgroundColor: "rgba(250, 204, 21, 0.28)" };
      styles[lastMove.to] = { backgroundColor: "rgba(250, 204, 21, 0.38)" };
    }
    if (hintSquare) {
      styles[hintSquare] = {
        backgroundColor: "rgba(56, 189, 248, 0.45)",
        boxShadow: "inset 0 0 0 3px rgba(56, 189, 248, 0.9)",
      };
    }
    if (selectedSquare) {
      styles[selectedSquare] = { backgroundColor: "rgba(251, 191, 36, 0.45)" };
      const displayGame = new Chess(fen);
      const legalMoves = displayGame.moves({
        square: selectedSquare,
        verbose: true,
      });
      for (const m of legalMoves) {
        styles[m.to] = {
          ...styles[m.to],
          backgroundImage: m.captured
            ? "radial-gradient(circle, transparent 58%, rgba(251, 191, 36, 0.7) 60%)"
            : "radial-gradient(circle, rgba(251, 191, 36, 0.65) 22%, transparent 24%)",
        };
      }
    }
    return styles;
  }, [fen, hintSquare, lastMove, selectedSquare]);

  const checkedKingSquare = useMemo(() => {
    const probe = new Chess(fen);
    if (!probe.inCheck()) return null;
    const turn = probe.turn();
    const board = probe.board();
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const sq = board[r][c];
        if (sq && sq.type === "k" && sq.color === turn) {
          return sq.square;
        }
      }
    }
    return null;
  }, [fen]);

  return (
    <main className="min-h-[calc(100vh-130px)] w-full max-w-6xl mx-auto px-4 py-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/puzzles"
          className="inline-flex items-center gap-2 text-sm font-bold text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to Puzzle Hub</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-[var(--clay-bg-surface)] text-[var(--ink-light)] border border-[var(--base-dark-border)]/40">
            {isCoachMode ? (
              <GraduationCap className="w-3.5 h-3.5 text-[var(--ink-gold)]" aria-hidden="true" />
            ) : (
              <Brain className="w-3.5 h-3.5 text-[var(--ink-gold)]" aria-hidden="true" />
            )}
            <span>{isCoachMode ? "Coach Mode" : "Independent Mode"}</span>
          </span>

          <span className="px-3 py-1 rounded-full text-xs font-black bg-[var(--clay-bg-surface)] text-[var(--ink-gold)] border border-[var(--base-dark-border)]/40">
            {isCoachMode ? "Coach" : "Solo"} Rating: {modeRating}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Chessboard Column */}
        <div className="lg:col-span-7 flex flex-col items-center">
          <div className="w-full max-w-[540px]">
            <MemoizedChessboard
              boardId={`puzzle-${puzzle.id}`}
              position={fen}
              orientation={playerColor}
              squareStyles={squareStyles}
              checkedKingSquare={checkedKingSquare}
              checkTriggerKey={fen}
              onPieceDrop={handlePieceDrop}
              onSquareClick={handleSquareClick}
            />
          </div>
        </div>

        {/* Coach / Info & Completion Column */}
        <div className="lg:col-span-5 space-y-4">
          <div className="p-5 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="camp-badge camp-badge-yellow text-[11px]">
                    {DIFFICULTY_META[puzzle.difficulty].label}
                  </span>
                  <span className="text-xs font-bold text-[var(--ink-dark-muted)]">
                    Rating {puzzle.rating} · #{puzzle.id}
                  </span>
                </div>
                <h1 className="text-2xl font-black text-[var(--ink-light)]">
                  {puzzle.title}
                </h1>
              </div>

              <button
                type="button"
                onClick={() => void toggleSave(puzzle.id)}
                className={`px-3 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer border transition-colors ${
                  isSaved
                    ? "bg-[var(--ink-gold)]/20 text-[var(--ink-gold)] border-[var(--ink-gold)]/50"
                    : "bg-[var(--clay-bg)] text-[var(--ink-dark-muted)] border-[var(--base-dark-border)]/40 hover:text-[var(--ink-light)]"
                }`}
              >
                <Bookmark
                  className={`w-4 h-4 ${isSaved ? "fill-current" : ""}`}
                  aria-hidden="true"
                />
                <span>{isSaved ? "Saved" : "Save"}</span>
              </button>
            </div>

            {/* Live Coach / Feedback Banner */}
            <div
              className={`p-3.5 rounded-xl border text-sm font-bold flex items-start gap-2.5 ${
                feedback.kind === "success"
                  ? "bg-emerald-950/60 border-emerald-700/60 text-emerald-200"
                  : feedback.kind === "error"
                    ? "bg-rose-950/60 border-rose-700/60 text-rose-200"
                    : feedback.kind === "warning"
                      ? "bg-amber-950/60 border-amber-700/60 text-amber-200"
                      : "bg-[var(--clay-bg)] border-[var(--base-dark-border)]/40 text-[var(--ink-light)]"
              }`}
            >
              {isEvaluating ? (
                <Loader2 className="w-5 h-5 shrink-0 text-[var(--ink-gold)] animate-spin mt-0.5" aria-hidden="true" />
              ) : feedback.kind === "success" ? (
                <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-400 mt-0.5" aria-hidden="true" />
              ) : feedback.kind === "error" || feedback.kind === "warning" ? (
                <XCircle className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" aria-hidden="true" />
              ) : (
                <Sparkles className="w-5 h-5 shrink-0 text-[var(--ink-gold)] mt-0.5" aria-hidden="true" />
              )}
              <span className="leading-snug">{feedback.text}</span>
            </div>

            {/* Active 3-Level Hint Display (Coach Mode) */}
            {activeHint && status === "playing" && (
              <div className="p-3.5 rounded-xl bg-sky-950/40 border border-sky-700/50 space-y-1">
                <div className="text-[11px] font-black uppercase tracking-wider text-sky-300">
                  {activeHint.title}
                </div>
                <p className="text-xs text-sky-100 font-medium leading-relaxed">
                  {activeHint.text}
                </p>
              </div>
            )}

            {/* Tactical Themes (hidden during Independent Mode until solved so we don't spoil) */}
            {(isCoachMode || status !== "playing") && (
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-dark-muted)] mb-2">
                  Tactical Themes
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {puzzle.themes.map((t) => (
                    <span
                      key={t}
                      className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[var(--clay-bg)] text-[var(--ink-dark-muted)] border border-[var(--base-dark-border)]/30"
                    >
                      {formatThemeLabel(t)}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-2 border-t border-[var(--base-dark-border)]/30 flex flex-wrap gap-2.5">
              {status === "playing" ? (
                <>
                  {isCoachMode && highestHintLevel < 3 && (
                    <button
                      type="button"
                      onClick={handleRequestHint}
                      disabled={!setupApplied || cooldownRemaining > 0 || isEvaluating}
                      className="px-3.5 py-2 rounded-xl bg-[var(--clay-bg)] hover:bg-[var(--clay-bg-raised)] disabled:opacity-50 text-[var(--ink-light)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border border-[var(--base-dark-border)]/40"
                    >
                      {cooldownRemaining > 0 ? (
                        <>
                          <Clock className="w-3.5 h-3.5 text-[var(--ink-gold)]" aria-hidden="true" />
                          <span>Hint {highestHintLevel + 1} in {cooldownRemaining}s</span>
                        </>
                      ) : (
                        <>
                          <Lightbulb className="w-3.5 h-3.5 text-[var(--ink-gold)]" aria-hidden="true" />
                          <span>Hint {highestHintLevel + 1} / 3</span>
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleRevealSolution}
                    disabled={!setupApplied || isEvaluating}
                    className="px-3.5 py-2 rounded-xl bg-[var(--clay-bg)] hover:bg-[var(--clay-bg-raised)] text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border border-[var(--base-dark-border)]/40"
                  >
                    <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Show Solution</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={resetPuzzle}
                    className="px-4 py-2.5 rounded-xl bg-[var(--clay-bg)] hover:bg-[var(--clay-bg-raised)] text-[var(--ink-light)] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer border border-[var(--base-dark-border)]/40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                  {nextRecommendation && (
                    <button
                      type="button"
                      onClick={() =>
                        router.push(
                          `/puzzles/${nextRecommendation.puzzle.id}?difficulty=${nextRecommendation.effectiveDifficulty}&mode=${activeMode}`,
                        )
                      }
                      className="camp-btn camp-btn-yellow px-5 py-2.5 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer flex-1 justify-center"
                    >
                      <span>Next Recommended Puzzle</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Post-Puzzle Completion & Analysis Screen */}
          {status !== "playing" && (
            <PuzzleCompletionPanel
              puzzle={puzzle}
              mode={activeMode}
              status={status}
              attempts={attemptsCount}
              hintsUsed={highestHintLevel}
              timeTakenMs={completionTimeMs}
              recordedMoves={recordedMoves}
              onReplayPosition={(replayFen, replayLastMove) => {
                setFen(replayFen);
                setLastMove(replayLastMove);
              }}
            />
          )}
        </div>
      </div>

      {pendingPromotion && (
        <PromotionModal
          isOpen={true}
          color={playerTurnChar}
          fromSquare={pendingPromotion.from}
          toSquare={pendingPromotion.to}
          onSelectPiece={(piece) => {
            const { from, to } = pendingPromotion;
            setPendingPromotion(null);
            void processPlayerMove(from, to, piece);
          }}
          onCancel={() => setPendingPromotion(null)}
        />
      )}
    </main>
  );
}
