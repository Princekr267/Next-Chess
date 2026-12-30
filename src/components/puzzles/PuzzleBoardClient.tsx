"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chess, type Square } from "chess.js";
import {
  ArrowLeft,
  ArrowRight,
  BarChart2,
  Bookmark,
  Eye,
  Lightbulb,
  Maximize2,
  RotateCcw,
} from "lucide-react";
import {
  MemoizedChessboard,
  type PieceDropArgs,
  type SquareClickArgs,
} from "@/components/chess/MemoizedChessboard";
import {
  FOCUS_WRAPPER_CLASS,
  FOCUS_WRAPPER_STYLE,
  FocusLayout,
  type FocusActionItem,
} from "@/components/chess/FocusLayout";
import { useFocusMode } from "@/components/chess/useFocusMode";
import {
  PromotionModal,
  type PromotionPiece,
} from "@/components/chess/PromotionModal";
import { getPlayerColorForPuzzle } from "@/lib/puzzles/catalog";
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
} from "@/lib/puzzles/types";
import { useSound } from "@/components/audio/AudioProvider";
import { PuzzleCompletionPanel } from "./PuzzleCompletionPanel";
import { PuzzleInfoCard, type PuzzleFeedback } from "./PuzzleInfoCard";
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

  const { playMoveSound, playSound } = useSound();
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
  const [feedback, setFeedback] = useState<PuzzleFeedback>({
    kind: "info",
    text: `Find the best move for ${playerColor === "white" ? "White" : "Black"}.`,
  });

  const {
    wrapperRef,
    isFocusMode,
    isMobile,
    isLandscape,
    boardSizePx,
    exitFocusMode,
    toggleFocusMode,
  } = useFocusMode();
  const focusBoardStyle = useMemo<React.CSSProperties>(
    () => ({ width: `${boardSizePx}px`, maxWidth: "100%" }),
    [boardSizePx],
  );
  const [moveWidgetVisible, setMoveWidgetVisible] = useState(false);
  const [moveWidgetNonce, setMoveWidgetNonce] = useState(0);
  const [showCompletionDrawer, setShowCompletionDrawer] = useState(false);

  const revealMoveWidget = useCallback(() => {
    setMoveWidgetVisible(true);
    setMoveWidgetNonce((n) => n + 1);
  }, []);

  const clearTimers = useCallback(() => {
    for (const t of timersRef.current) clearTimeout(t);
    timersRef.current = [];
  }, []);

  // Reset floating widget to hidden whenever entering fullscreen mode
  useEffect(() => {
    if (isFocusMode) {
      queueMicrotask(() => setMoveWidgetVisible(false));
    } else {
      queueMicrotask(() => setShowCompletionDrawer(false));
    }
  }, [isFocusMode]);

  // Auto-hide the floating widget 5s after a mid-puzzle move, or 10s with a hint to read
  useEffect(() => {
    if (!isFocusMode || !moveWidgetVisible) return;
    if (status !== "playing" || isEvaluating) return;
    const timer = setTimeout(() => {
      setMoveWidgetVisible(false);
    }, activeHint ? 10_000 : 5000);
    return () => clearTimeout(timer);
  }, [activeHint, isEvaluating, isFocusMode, moveWidgetNonce, moveWidgetVisible, status]);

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
    setMoveWidgetVisible(false);
    setShowCompletionDrawer(false);
    setFeedback({
      kind: "info",
      text: `Find the best move for ${playerColor === "white" ? "White" : "Black"}.`,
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
  }, [clearTimers, playerColor, puzzle.fen, puzzle.setupMove]);

  useEffect(() => {
    startTimeRef.current = Date.now();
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

  const isSaved = state.savedIds.includes(puzzle.id);
  const modeRating = getRatingForMode(state, activeMode);
  const modeStreak = getStreakForMode(state, activeMode);

  const solvedIds = useMemo(() => {
    const set = new Set<string>();
    for (const [id, rec] of Object.entries(state.progressById)) {
      if (rec.status === "solved") set.add(id);
    }
    return set;
  }, [state.progressById]);

  const nextRecommendation = useMemo(
    () =>
      recommendNextPuzzle({
        preferredDifficulty: activeDifficulty,
        userPuzzleRating: modeRating,
        streak: modeStreak,
        solvedIds,
        themeStats: state.themeStats,
        excludeId: puzzle.id,
      }),
    [
      activeDifficulty,
      modeRating,
      modeStreak,
      solvedIds,
      state.themeStats,
      puzzle.id,
    ],
  );

  const finalizeSolve = useCallback(
    (usedAltLine: boolean) => {
      const elapsed = Math.max(1000, Date.now() - startTimeRef.current);
      // A puzzle earns rating once, so a replay must not claim that it did.
      const solvedBefore = state.progressById[puzzle.id]?.status === "solved";
      setCompletionTimeMs(elapsed);
      setStatus("solved");
      const outcome =
        hadMistake || highestHintLevel > 0 ? "solved_retry" : "solved_clean";
      setFeedback({
        kind: "success",
        text: usedAltLine
          ? "Puzzle solved with a valid alternative strategy!"
          : outcome === "solved_retry"
            ? "Puzzle solved!"
            : solvedBefore
              ? "Puzzle solved cleanly! It counted towards your rating the first time."
              : "Puzzle solved cleanly! Your rating increased.",
      });
      void recordOutcome(puzzle.id, outcome, {
        mode: activeMode,
        hintsUsed: highestHintLevel,
        timeTakenMs: elapsed,
      });
    },
    [activeMode, hadMistake, highestHintLevel, puzzle.id, recordOutcome, state.progressById],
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

        playMoveSound(current.move({ from, to, promotion }), current);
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
          revealMoveWidget();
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
        revealMoveWidget();

        const replyUci = puzzle.solutionMoves[nextIdx];
        const t = setTimeout(() => {
          const reply = parseUciMove(replyUci);
          const applied = gameRef.current.move(reply);
          if (applied) {
            playMoveSound(applied, gameRef.current);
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
        playSound("illegal");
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
          text: "Not the solution. Try another move.",
        });
        revealMoveWidget();
        return;
      }

      // 3. Coach Mode: Stockfish analyses unfamiliar move, then LLM communicates findings
      setIsEvaluating(true);
      setFeedback({
        kind: "info",
        text: `Coach is analysing ${played.san} with Stockfish...`,
      });
      revealMoveWidget();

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
          revealMoveWidget();
          return;
        }

        setHadMistake(true);
        playSound("illegal");
        setFeedback({
          kind: classification === "missed_opportunity" ? "warning" : "error",
          text: explanation,
        });
        revealMoveWidget();
      } finally {
        setIsEvaluating(false);
      }
    },
    [
      evaluateUnfamiliarMove,
      finalizeSolve,
      isCoachMode,
      isEvaluating,
      playMoveSound,
      playSound,
      playerTurnChar,
      puzzle.difficulty,
      puzzle.solutionMoves,
      puzzle.themes,
      revealMoveWidget,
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
    if (!setupApplied || status !== "playing" || isEvaluating || cooldownRemaining > 0) return;
    // The opponent is still replying: a hint now would describe their move.
    if (gameRef.current.turn() !== playerTurnChar) return;
    const nextLevel = Math.min(3, highestHintLevel + 1) as HintLevel;
    const expected = puzzle.solutionMoves[solutionIndex];
    if (!expected) return;

    const hint = buildPuzzleHint(nextLevel, puzzle, gameRef.current.fen(), expected);
    setHighestHintLevel(nextLevel);
    setActiveHint(hint);
    revealMoveWidget();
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
    isEvaluating,
    playerTurnChar,
    puzzle,
    revealMoveWidget,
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
      text: "Solution shown. Play through it below, then try again.",
    });
    revealMoveWidget();
    void recordOutcome(puzzle.id, "failed", {
      mode: activeMode,
      hintsUsed: highestHintLevel,
      timeTakenMs: elapsed,
    });
  }, [
    activeMode,
    clearTimers,
    highestHintLevel,
    puzzle.id,
    puzzle.solutionMoves,
    recordOutcome,
    revealMoveWidget,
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

  const goToNextPuzzle = useMemo(() => {
    if (!nextRecommendation) return undefined;
    return () =>
      router.push(
        `/puzzles/${nextRecommendation.puzzle.id}?difficulty=${nextRecommendation.effectiveDifficulty}&mode=${activeMode}`,
      );
  }, [activeMode, nextRecommendation, router]);

  const infoCardProps = {
    puzzle,
    isCoachMode,
    modeRating,
    isSaved,
    onToggleSave: () => void toggleSave(puzzle.id),
    status,
    feedback,
    isEvaluating,
    activeHint,
    highestHintLevel,
    cooldownRemaining,
    setupApplied,
    onRequestHint: handleRequestHint,
    onRevealSolution: handleRevealSolution,
    onReset: resetPuzzle,
    onNextPuzzle: goToNextPuzzle,
  };

  const promotionModal = pendingPromotion && (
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
  );

  if (isFocusMode) {
    const focusToolbarActions: FocusActionItem[] =
      status === "playing"
        ? [
          ...(isCoachMode && highestHintLevel < 3
            ? [
              {
                key: "hint",
                label:
                  cooldownRemaining > 0
                    ? `Hint (${cooldownRemaining}s)`
                    : `Hint ${highestHintLevel + 1}/3`,
                icon: <Lightbulb className="w-4 h-4" />,
                onClick: handleRequestHint,
                disabled: !setupApplied || cooldownRemaining > 0 || isEvaluating,
                tone: "yellow" as const,
                shortcut: "H",
              },
            ]
            : []),
          {
            key: "reveal",
            label: "Solution",
            icon: <Eye className="w-4 h-4" />,
            onClick: handleRevealSolution,
            disabled: !setupApplied || isEvaluating,
          },
        ]
        : [
          {
            key: "retry",
            label: "Try again",
            icon: <RotateCcw className="w-4 h-4" />,
            onClick: resetPuzzle,
          },
          ...(goToNextPuzzle
            ? [
              {
                key: "next",
                label: "Next puzzle",
                icon: <ArrowRight className="w-4 h-4" />,
                onClick: goToNextPuzzle,
                tone: "yellow" as const,
              },
            ]
            : []),
          {
            key: "analysis",
            label: "Analysis",
            icon: <BarChart2 className="w-4 h-4" />,
            onClick: () => setShowCompletionDrawer((prev) => !prev),
          },
        ];

    const focusMenuActions: FocusActionItem[] = [
      {
        key: "save",
        label: isSaved ? "Saved" : "Save puzzle",
        icon: <Bookmark className={`w-4 h-4 ${isSaved ? "fill-current" : ""}`} />,
        onClick: () => void toggleSave(puzzle.id),
        keepMenuOpen: true,
      },
      {
        key: "all-puzzles",
        label: "All puzzles",
        icon: <ArrowLeft className="w-4 h-4" />,
        onClick: () => router.push("/play?mode=puzzles"),
      },
    ];

    return (
      <div
        ref={wrapperRef}
        className={FOCUS_WRAPPER_CLASS}
        style={FOCUS_WRAPPER_STYLE}
      >
        <FocusLayout
          onExit={() => void exitFocusMode()}
          isMobile={isMobile}
          isLandscape={isLandscape}
          boardSizePx={boardSizePx}
          isGameOver={status !== "playing"}
          hasEssentialOverlay={Boolean(pendingPromotion)}
          topPlayer={<div aria-hidden="true" />}
          bottomPlayer={<div aria-hidden="true" />}
          board={
            <div style={focusBoardStyle} className="relative">
              <MemoizedChessboard
                boardId={`puzzle-${puzzle.id}-focus`}
                position={fen}
                orientation={playerColor}
                squareStyles={squareStyles}
                checkedKingSquare={checkedKingSquare}
                checkTriggerKey={fen}
                onPieceDrop={handlePieceDrop}
                onSquareClick={handleSquareClick}
              />
              {moveWidgetVisible && (
                <div
                  data-testid="puzzle-floating-widget"
                  className={`pointer-events-auto absolute inset-x-2 top-2 z-20 mx-auto max-w-[380px] ${
                    // On a phone it would cover the squares you still have to play on.
                    status === "playing" ? "max-lg:portrait:top-auto max-lg:portrait:bottom-full max-lg:portrait:mb-3" : ""
                  } lg:inset-x-auto lg:left-full lg:top-0 lg:ml-4 lg:w-[280px] xl:w-[320px]`}
                >
                  <PuzzleInfoCard
                    variant="floating"
                    {...infoCardProps}
                    onClose={() => setMoveWidgetVisible(false)}
                  />
                </div>
              )}
            </div>
          }
          toolbarActions={focusToolbarActions}
          menuActions={focusMenuActions}
          drawerOpen={showCompletionDrawer}
          onToggleDrawer={() => setShowCompletionDrawer((prev) => !prev)}
          onShortcutHint={() => {
            if (isCoachMode && status === "playing" && highestHintLevel < 3) {
              handleRequestHint();
            }
          }}
          drawer={
            status !== "playing" ? (
              <div className="h-full overflow-y-auto rounded-2xl bg-[var(--surface-panel-dark-elevated)] p-2">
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
              </div>
            ) : undefined
          }
          overlays={promotionModal}
        />
      </div>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:py-8">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 lg:sticky lg:top-3 lg:z-[var(--z-nav)] lg:pointer-events-none">
        <Link href="/play?mode=puzzles" className="camp-btn camp-btn-slate pointer-events-auto min-h-[44px] !px-4 !text-sm">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          All puzzles
        </Link>

        <button
          type="button"
          onClick={() => void toggleFocusMode()}
          aria-label="Enter focus mode (F)"
          title="Focus mode (F)"
          className="camp-btn camp-btn-slate pointer-events-auto min-h-[44px] !px-4 !text-sm"
        >
          <Maximize2 className="h-4 w-4" aria-hidden="true" />
          Focus mode
        </button>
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
          <PuzzleInfoCard variant="card" {...infoCardProps} />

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

      {promotionModal}
    </main>
  );
}
