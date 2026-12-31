"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Chess, Square } from "chess.js";
import { useRouter } from "next/navigation";
import {
  Bug,
  Flag,
  History,
  Lightbulb,
  Loader2,
  Lock,
  LogOut,
  Maximize2,
  Palette,
  RotateCcw,
  Undo2,
} from "lucide-react";
import { useReportProblem } from "@/components/report/ReportProblemProvider";
import { useSound } from "@/components/audio/AudioProvider";
import { useTheme } from "@/components/themes/ThemeProvider";

import { StockfishEngine, type EngineSearchResult } from "@/lib/engine/StockfishEngine";
import { DIFFICULTY_CONFIGS, type DifficultyId } from "@/lib/engine/difficulty";
import type { UciMove } from "@/lib/engine/uci";

import { buildSquareStyles } from "./board-styles";
import { PlayerCard } from "./PlayerCard";
import { SideCapturedPieces } from "./CapturedPieces";
import { OpeningChip } from "./OpeningChip";
import { useOpening } from "./useOpening";
import { computeCaptureSummary } from "@/lib/captured";
import { deriveClientReasonCode, formatSanMovetext, type ResultReasonCode } from "@/lib/match-records";
import { MoveHistory } from "./MoveHistory";
import { GameResultCard } from "./GameResultCard";
import { GameResultModal } from "./GameResultModal";
import { PromotionModal, PromotionPiece } from "./PromotionModal";
import { MemoizedChessboard } from "./MemoizedChessboard";
import { findCheckedKingSquare } from "@/lib/crystal";
import {
  FOCUS_WRAPPER_CLASS,
  FOCUS_WRAPPER_STYLE,
  FocusLayout,
  type FocusActionItem,
} from "./FocusLayout";
import { useFocusMode } from "./useFocusMode";
import { ReadOnlyRulesSheet } from "./ReadOnlyRulesSheet";
import { useToast } from "@/components/ui/toast";
import { ErrorBanner } from "@/components/ui/error-banner";
import { OverlayPortal } from "@/components/ui/OverlayPortal";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import {
  canUse,
  DEFAULT_GAME_SETTINGS,
  formatAssistLabel,
  formatQuotaSummary,
  type GameSettings,
} from "@/lib/game-settings";
import {
  formatEvalLabel,
  getBotGameOutcome,
  getUndoPlyCount,
  toWhitePerspectiveScore,
  type BotDifficultyId,
  type WhitePerspectiveScore,
} from "./bot-helpers";

/** Minimal engine interface so tests can inject a fake engine without Web Workers. */
export interface BotEngine {
  init(): Promise<void>;
  getBestMove(fen: string, options: { difficulty: DifficultyId }): Promise<EngineSearchResult>;
  stop(): void;
  destroy(): void;
}

interface BotChessGameProps {
  session: {
    user?: {
      id: string;
      name?: string | null;
      email?: string | null;
    } | null;
  } | null;
  /** Pre-game settings chosen on the Play page (defaults to Standard). */
  initialSettings?: GameSettings;
  /** Pre-game bot difficulty chosen on the Play page. */
  initialDifficulty?: BotDifficultyId;
  /** Pre-game side chosen on the Play page. */
  initialPlayerColor?: "white" | "black";
  /** Return to the prefilled pre-game setup screen (e.g. on New Game). */
  onReturnToSetup?: () => void;
  /** Start an immediate rematch with the same settings straight on the board. */
  onRematch?: () => void;
  /** Optional engine factory for unit tests (defaults to `new StockfishEngine()`). */
  createEngine?: () => BotEngine;
  /** Minimum bot think time in ms so fast searches don't teleport (default: 350ms). */
  minThinkDelayMs?: number;
}

const DEFAULT_BOARD_STYLE: React.CSSProperties = { maxWidth: "min(98vw, 560px)" };

const DynamicAnalysisView = dynamic(
  () => import("./AnalysisView").then((m) => m.AnalysisView),
  { ssr: false },
);

export function BotChessGame({
  session,
  initialSettings,
  initialDifficulty = "medium",
  initialPlayerColor = "white",
  onReturnToSetup,
  onRematch,
  createEngine,
  minThinkDelayMs = 350,
}: BotChessGameProps) {
  const router = useRouter();
  const toast = useToast();
  const game = useMemo(() => new Chess(), []);
  const toastErrorRef = useRef(toast.error);
  useEffect(() => {
    toastErrorRef.current = toast.error;
  }, [toast.error]);

  // Core board & match state
  const [fen, setFen] = useState(() => game.fen());
  const [moves, setMoves] = useState<string[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [playerColor, setPlayerColor] = useState<"white" | "black">(initialPlayerColor);
  const [difficulty] = useState<BotDifficultyId>(initialDifficulty);
  const [resigned, setResigned] = useState(false);
  const [gameCounter, setGameCounter] = useState(0);
  const [mountKey] = useState(() => `bot-${Date.now()}`);
  const gameSessionKey = `${mountKey}-${gameCounter}`;

  // Engine & search state
  const engineRef = useRef<BotEngine | null>(null);
  const createEngineRef = useRef(createEngine);
  const epochRef = useRef(0);
  const activeSearchRef = useRef<Promise<EngineSearchResult> | null>(null);

  const [engineStatus, setEngineStatus] = useState<"loading" | "ready" | "error">("loading");
  const [engineError, setEngineError] = useState<string | null>(null);
  const [isBotThinking, setIsBotThinking] = useState(false);
  const [isHintLoading, setIsHintLoading] = useState(false);
  const [hintMove, setHintMove] = useState<UciMove | null>(null);
  const [evalScore, setEvalScore] = useState<WhitePerspectiveScore | null>(null);

  const settings = initialSettings ?? DEFAULT_GAME_SETTINGS;
  const [hintsUsed, setHintsUsed] = useState(0);
  const [undosUsed, setUndosUsed] = useState(0);
  const [showRulesSheet, setShowRulesSheet] = useState(false);

  // Match persistence
  const savedRef = useRef(false);
  const [savedMatchId, setSavedMatchId] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  // Capture summary & opening book (lazy chunk loaded after first move)
  const captureSummary = useMemo(() => {
    void fen;
    return computeCaptureSummary(fen, game.history({ verbose: true }));
  }, [fen, game]);
  const hasCapturedRow =
    captureSummary.whiteCaptured.length > 0 ||
    captureSummary.blackCaptured.length > 0 ||
    captureSummary.materialDiff !== 0;
  const opening = useOpening(fen, moves);

  // UI & layout states
  const {
    wrapperRef: gameWrapperRef,
    isFocusMode,
    isMobile,
    isLandscape,
    boardSizePx,
    exitFocusMode,
    toggleFocusMode,
  } = useFocusMode({ hasCapturedRow });
  const focusBoardStyle = useMemo<React.CSSProperties>(
    () => ({ width: `${boardSizePx}px`, maxWidth: "100%" }),
    [boardSizePx],
  );
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [showAnalysisOverlay, setShowAnalysisOverlay] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: "w" | "b";
  } | null>(null);

  const playerName = session?.user?.name || "You";
  const { openReport } = useReportProblem();
  const { openThemePicker } = useTheme();
  const { playSound, playMoveSound } = useSound();
  const playMoveSoundRef = useRef(playMoveSound);
  useEffect(() => {
    playMoveSoundRef.current = playMoveSound;
  }, [playMoveSound]);
  const botName = `Base Bot (${DIFFICULTY_CONFIGS[difficulty].label})`;
  const botColor: "white" | "black" = playerColor === "white" ? "black" : "white";

  const openAnalysisOverlay = useCallback(async () => {
    await exitFocusMode();
    setShowAnalysisOverlay(true);
  }, [exitFocusMode]);

  const inMemoryPgn = useMemo(() => formatSanMovetext(moves), [moves]);

  const turnColor: "white" | "black" = game.turn() === "w" ? "white" : "black";
  const isPlayerTurn = turnColor === playerColor;
  const userHasMoved = moves.length >= (playerColor === "white" ? 1 : 2);
  const isAssisted = hintsUsed > 0 || undosUsed > 0;
  const outcome = getBotGameOutcome(game, playerColor, resigned);
  const isCheck = game.inCheck() && !outcome;
  const checkedKingSquare = isCheck ? findCheckedKingSquare(game) : null;

  // Initialize Stockfish Web Worker once (React Strict Mode safe)
  useEffect(() => {
    let cancelled = false;
    const engine = createEngineRef.current
      ? createEngineRef.current()
      : new StockfishEngine();
    engineRef.current = engine;

    engine
      .init()
      .then(() => {
        if (!cancelled) {
          setEngineStatus("ready");
          setEngineError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const message =
            err instanceof Error ? err.message : "Failed to start bot engine.";
          setEngineStatus("error");
          setEngineError(message);
          toastErrorRef.current("Bot engine failed to start", { description: message });
        }
      });

    return () => {
      cancelled = true;
      engine.destroy();
      if (engineRef.current === engine) {
        engineRef.current = null;
      }
    };
  }, []);

  // Save finished bot match to /api/matches (unrated)
  const saveMatch = useCallback(
    async (explicitOutcome?: "win" | "loss" | "draw", explicitReasonCode?: ResultReasonCode | null) => {
      if (savedRef.current || !session?.user) return;
      const currentOutcome = explicitOutcome ?? getBotGameOutcome(game, playerColor, resigned)?.result;
      if (!currentOutcome) return;

      const reasonCode =
        explicitReasonCode !== undefined
          ? explicitReasonCode
          : deriveClientReasonCode(game, { resigned });
      const pgn = formatSanMovetext(game.history());

      savedRef.current = true;
      setSaveStatus("saving");

      try {
        const res = await fetch("/api/matches", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            opponentType: "bot",
            botDifficulty: difficulty,
            playerColor,
            player2Name: `Base Bot (${DIFFICULTY_CONFIGS[difficulty].label})`,
            result: currentOutcome,
            pgn,
            reasonCode,
          }),
        });
        if (!res.ok) throw new Error("Failed to save match");
        const data = (await res.json().catch(() => null)) as { match?: { id?: number } } | null;
        // A new game may have started while this one was saving.
        if (!savedRef.current) return;
        setSavedMatchId(data?.match?.id ?? null);
        setSaveStatus("saved");
      } catch (err) {
        console.error("Failed to save bot match:", err);
        savedRef.current = false;
        setSaveStatus("error");
        toast.error("Could not save match", {
          description: "Your game finished, but saving to history failed.",
        });
      }
    },
    [difficulty, game, playerColor, resigned, session, toast],
  );

  // Stop any running engine search and wait for it to settle before starting another.
  const runExclusiveSearch = useCallback(
    async (
      targetFen: string,
      searchDifficulty: DifficultyId,
      myEpoch: number,
    ): Promise<EngineSearchResult | null> => {
      const engine = engineRef.current;
      if (!engine) return null;

      if (activeSearchRef.current) {
        engine.stop();
        try {
          await activeSearchRef.current;
        } catch {
          // Previous search may reject if aborted/destroyed; safe to ignore here.
        }
      }

      if (myEpoch !== epochRef.current || !engineRef.current) {
        return null;
      }

      const promise = engine.getBestMove(targetFen, { difficulty: searchDifficulty });
      activeSearchRef.current = promise;

      try {
        return await promise;
      } finally {
        if (activeSearchRef.current === promise) {
          activeSearchRef.current = null;
        }
      }
    },
    [],
  );

  // Automatically trigger the bot's move whenever it's the bot's turn
  useEffect(() => {
    if (engineStatus !== "ready" || outcome || isPlayerTurn) {
      return;
    }

    let cancelled = false;
    const myEpoch = epochRef.current;
    const fenToSearch = game.fen();
    const sideToMove = game.turn();

    async function makeBotMove() {
      setIsBotThinking(true);
      setHintMove(null);
      setEngineError(null);
      const startedAt = Date.now();

      try {
        const result = await runExclusiveSearch(fenToSearch, difficulty, myEpoch);
        if (cancelled || myEpoch !== epochRef.current || !result) {
          return;
        }

        // Wait a short minimum duration so instant low-depth moves feel natural
        const remainingDelay = minThinkDelayMs - (Date.now() - startedAt);
        if (remainingDelay > 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, remainingDelay));
        }

        if (cancelled || myEpoch !== epochRef.current) {
          return;
        }

        const whiteScore = toWhitePerspectiveScore(result, sideToMove);
        if (whiteScore) {
          setEvalScore(whiteScore);
        }

        if (result.move) {
          const appliedBotMove = game.move({
            from: result.move.from,
            to: result.move.to,
            promotion: result.move.promotion,
          });
          // Play bot move sound ONLY when applied to the board (after minThinkDelayMs)
          playMoveSoundRef.current(appliedBotMove, game);
          setFen(game.fen());
          setMoves(game.history());
          setSelectedSquare(null);

          const finished = getBotGameOutcome(game, playerColor, false);
          if (finished) {
            void saveMatch(finished.result, deriveClientReasonCode(game));
          }
        }
      } catch (err: unknown) {
        if (!cancelled && myEpoch === epochRef.current) {
          setEngineError(
            err instanceof Error ? err.message : "Bot failed to compute a move.",
          );
        }
      } finally {
        if (!cancelled && myEpoch === epochRef.current) {
          setIsBotThinking(false);
        }
      }
    }

    void makeBotMove();

    return () => {
      cancelled = true;
    };
  }, [
    difficulty,
    engineStatus,
    fen,
    game,
    isPlayerTurn,
    minThinkDelayMs,
    outcome,
    playerColor,
    runExclusiveSearch,
    saveMatch,
  ]);

  // ---- Game control handlers ----

  function resetGame(nextColor: "white" | "black" = playerColor) {
    epochRef.current += 1;
    engineRef.current?.stop();
    game.reset();
    setPlayerColor(nextColor);
    setFen(game.fen());
    setMoves([]);
    setSelectedSquare(null);
    setPendingPromotion(null);
    setHintMove(null);
    setEvalScore(null);
    setResigned(false);
    setGameCounter((c) => c + 1);
    setIsBotThinking(false);
    setIsHintLoading(false);
    setHintsUsed(0);
    setUndosUsed(0);
    setConfirmReset(false);
    setConfirmResign(false);
    setConfirmExit(false);
    savedRef.current = false;
    setSavedMatchId(null);
    setSaveStatus("idle");
    if (engineStatus === "ready") {
      setEngineError(null);
    }
  }

  function handleNewGame() {
    if (!userHasMoved || outcome) {
      if (onReturnToSetup) {
        onReturnToSetup();
      } else {
        resetGame(playerColor);
      }
      return;
    }
    if (confirmReset) {
      if (onReturnToSetup) {
        onReturnToSetup();
      } else {
        resetGame(playerColor);
      }
    } else {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
    }
  }

  const canUndoByRule = canUse(settings.undo, undosUsed);
  const canHintByRule = canUse(settings.hints, hintsUsed);

  function handleUndo() {
    const undoCount = getUndoPlyCount(moves.length, playerColor, isPlayerTurn);
    if (undoCount === 0 || outcome || isBotThinking || !canUndoByRule) return;

    epochRef.current += 1;
    engineRef.current?.stop();
    for (let i = 0; i < undoCount; i += 1) {
      game.undo();
    }
    setUndosUsed((prev) => prev + 1);
    playSound("takebackAccepted");
    setFen(game.fen());
    setMoves(game.history());
    setSelectedSquare(null);
    setPendingPromotion(null);
    setHintMove(null);
    setEvalScore(null);
  }

  async function handleHint() {
    if (
      engineStatus !== "ready" ||
      !isPlayerTurn ||
      isBotThinking ||
      isHintLoading ||
      outcome ||
      !canHintByRule
    ) {
      return;
    }

    const myEpoch = epochRef.current;
    const fenToSearch = game.fen();
    const sideToMove = game.turn();
    setIsHintLoading(true);
    setEngineError(null);

    try {
      const result = await runExclusiveSearch(fenToSearch, "full", myEpoch);
      if (myEpoch !== epochRef.current || !result) return;

      const whiteScore = toWhitePerspectiveScore(result, sideToMove);
      if (whiteScore) {
        setEvalScore(whiteScore);
      }
      setHintMove(result.move);
      if (result.move) {
        playSound("hintUsed");
        setHintsUsed((prev) => prev + 1);
      }
    } catch (err: unknown) {
      if (myEpoch === epochRef.current) {
        setEngineError(err instanceof Error ? err.message : "Failed to compute hint.");
      }
    } finally {
      if (myEpoch === epochRef.current) {
        setIsHintLoading(false);
      }
    }
  }

  function handleResign() {
    if (!userHasMoved || outcome) return;
    if (!confirmResign) {
      setConfirmResign(true);
      setTimeout(() => setConfirmResign(false), 4000);
      return;
    }
    epochRef.current += 1;
    engineRef.current?.stop();
    setConfirmResign(false);
    setIsBotThinking(false);
    setPendingPromotion(null);
    setHintMove(null);
    setResigned(true);
    playSound("resign");
    void saveMatch("loss", "resignation");
  }

  function handleExitGame() {
    if (!userHasMoved || outcome) {
      void exitFocusMode();
      router.push("/modes");
      return;
    }
    if (!confirmExit) {
      setConfirmExit(true);
      setTimeout(() => setConfirmExit(false), 4000);
      return;
    }
    void exitFocusMode();
    router.push("/modes");
  }

  // ---- Player move handlers ----

  function commitPlayerMove(from: string, to: string, promotion?: PromotionPiece): boolean {
    try {
      const move = game.move({ from, to, promotion });
      if (!move) {
        playSound("illegal");
        return false;
      }

      playMoveSound(move, game);
      setFen(game.fen());
      setMoves(game.history());
      setSelectedSquare(null);
      setHintMove(null);
      setEngineError(null);

      const finished = getBotGameOutcome(game, playerColor, false);
      if (finished) {
        void saveMatch(finished.result);
      }
      return true;
    } catch {
      return false;
    }
  }

  function isPromotionMove(from: string, to: string): boolean {
    const piece = game.get(from as Square);
    if (!piece || piece.type !== "p") return false;
    if (piece.color === "w" && !to.endsWith("8")) return false;
    if (piece.color === "b" && !to.endsWith("1")) return false;

    const legalMoves = game.moves({ square: from as Square, verbose: true });
    return legalMoves.some((m) => m.to === to && !!m.promotion);
  }

  function handleSelectPromotionPiece(pieceChoice: PromotionPiece) {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    commitPlayerMove(from, to, pieceChoice);
    setPendingPromotion(null);
  }

  function onPieceDrop({
    sourceSquare,
    targetSquare,
  }: {
    piece: { isSparePiece: boolean; position: string; pieceType: string };
    sourceSquare: string;
    targetSquare: string | null;
  }): boolean {
    if (!targetSquare || outcome || !isPlayerTurn || isBotThinking) {
      return false;
    }

    if (isPromotionMove(sourceSquare, targetSquare)) {
      if (settings.autoQueen) {
        return commitPlayerMove(sourceSquare, targetSquare, "q");
      }
      setPendingPromotion({
        from: sourceSquare as Square,
        to: targetSquare as Square,
        color: game.turn(),
      });
      return false;
    }

    return commitPlayerMove(sourceSquare, targetSquare);
  }

  function onSquareClick({ square }: { square: string }) {
    if (outcome || !isPlayerTurn || isBotThinking) return;

    const clicked = square as Square;
    if (selectedSquare) {
      if (isPromotionMove(selectedSquare, clicked)) {
        if (settings.autoQueen) {
          commitPlayerMove(selectedSquare, clicked, "q");
          return;
        }
        setPendingPromotion({
          from: selectedSquare,
          to: clicked,
          color: game.turn(),
        });
        return;
      }

      if (commitPlayerMove(selectedSquare, clicked)) {
        return;
      }
    }

    const piece = game.get(clicked);
    const myPieceColor = playerColor === "white" ? "w" : "b";
    if (piece && piece.color === myPieceColor) {
      setSelectedSquare(clicked);
    } else {
      setSelectedSquare(null);
    }
  }

  // Merge selection, last-move highlight, legal dots, and hint highlights
  const customSquareStyles = useMemo(() => {
    void fen;
    const last = settings.highlightLastMove
      ? game.history({ verbose: true }).at(-1) ?? null
      : null;
    return buildSquareStyles(selectedSquare, game, pendingPromotion, {
      showLegalMoves: settings.showLegalMoves,
      lastMove: last ? { from: last.from, to: last.to } : null,
      hintMove,
      hintReveal: settings.hintReveal,
    });
  }, [
    fen,
    game,
    hintMove,
    pendingPromotion,
    selectedSquare,
    settings.highlightLastMove,
    settings.hintReveal,
    settings.showLegalMoves,
  ]);

  const undoCount = getUndoPlyCount(moves.length, playerColor, isPlayerTurn);
  const undoDisabled = undoCount === 0 || !!outcome || isBotThinking || !canUndoByRule;
  const hintDisabled =
    engineStatus !== "ready" ||
    !isPlayerTurn ||
    isBotThinking ||
    isHintLoading ||
    !!outcome ||
    !canHintByRule;
  const undoLabel = formatAssistLabel("Undo", settings.undo, undosUsed);
  const hintLabel = isHintLoading
    ? "Thinking…"
    : formatAssistLabel("Hint", settings.hints, hintsUsed);

  const renderBoard = (wrapperStyle?: React.CSSProperties) => (
    <MemoizedChessboard
      boardId="bot-board"
      position={fen}
      orientation={playerColor}
      squareStyles={customSquareStyles}
      wrapperStyle={wrapperStyle}
      checkedKingSquare={checkedKingSquare}
      checkTriggerKey={fen}
      onPieceDrop={onPieceDrop}
      onSquareClick={onSquareClick}
    />
  );

  const renderRulesChip = () => (
    <button
      type="button"
      onClick={() => setShowRulesSheet(true)}
      aria-label="View active match rules"
      className="camp-btn camp-btn-slate min-h-[44px] w-full !justify-between !px-3.5 !py-1.5 !text-xs"
    >
      <span className="flex items-center gap-1.5 truncate">
        <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="truncate">
          Rules · Hints: {formatQuotaSummary(settings.hints, hintsUsed)} · Undo:{" "}
          {formatQuotaSummary(settings.undo, undosUsed)}
        </span>
      </span>
      <span className="shrink-0 underline underline-offset-4">View</span>
    </button>
  );

  const renderRulesSheet = () => (
    <ReadOnlyRulesSheet
      isOpen={showRulesSheet}
      mode="bot"
      settings={settings}
      subtitle={`${DIFFICULTY_CONFIGS[difficulty].label} bot · Playing as ${playerColor === "white" ? "White" : "Black"}`}
      hintsSummary={formatQuotaSummary(settings.hints, hintsUsed)}
      undoSummary={formatQuotaSummary(settings.undo, undosUsed)}
      onClose={() => setShowRulesSheet(false)}
    />
  );

  const renderPromotionModal = () => (
    <PromotionModal
      isOpen={!!pendingPromotion}
      color={pendingPromotion?.color || "w"}
      fromSquare={pendingPromotion?.from || ""}
      toSquare={pendingPromotion?.to || ""}
      onSelectPiece={handleSelectPromotionPiece}
      onCancel={() => {
        setPendingPromotion(null);
        setSelectedSquare(null);
      }}
    />
  );

  const botStatusBadge = (
    <div className="flex items-center gap-2">
      {settings.showEngineEval && evalScore && (
        <span
          className="text-[11px] font-mono font-black px-2 py-0.5 rounded-md bg-[var(--surface-well)] border border-amber-900/50 text-amber-200"
          title="Bot evaluation (White perspective)"
        >
          Eval {formatEvalLabel(evalScore)}
        </span>
      )}
      {engineStatus === "loading" && (
        <span className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
          <Loader2 className="w-3 h-3 animate-spin" /> Loading AI
        </span>
      )}
      {isBotThinking && (
        <span className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
          <Loader2 className="w-3 h-3 animate-spin" /> Thinking…
        </span>
      )}
    </div>
  );

  const botReasonForModal = deriveClientReasonCode(game, { resigned }) ?? outcome?.reason ?? null;
  const renderGameResultModal = () => (
    <GameResultModal
      mode="bot"
      outcome={outcome?.result ?? null}
      reason={botReasonForModal}
      game={game}
      gameKey={gameSessionKey}
      playEndSound={false}
      saveStatus={saveStatus}
      isSignedIn={Boolean(session?.user)}
      isAssisted={isAssisted}
      onRematch={onRematch}
      onPrimaryAction={onReturnToSetup ?? (() => resetGame(playerColor))}
      onAnalyze={moves.length > 0 ? () => void openAnalysisOverlay() : undefined}
      onExit={handleExitGame}
    />
  );

  if (isFocusMode) {
    const focusToolbarActions: FocusActionItem[] = [
      {
        key: "undo",
        label: undoLabel,
        icon: <Undo2 className="w-4 h-4" />,
        onClick: handleUndo,
        disabled: undoDisabled,
        shortcut: "U",
        tooltip: "Undo last turn (U)",
      },
      {
        key: "hint",
        label: hintLabel,
        icon: <Lightbulb className="w-4 h-4 text-amber-300" />,
        onClick: handleHint,
        disabled: hintDisabled,
        shortcut: "H",
        tooltip: "Ask Bot for a hint (H)",
      },
      {
        key: "moves",
        label: `Moves (${moves.length})`,
        icon: <History className="w-4 h-4" />,
        onClick: () => setShowMobileHistory((prev) => !prev),
        shortcut: "M",
        tooltip: "Move history (M)",
      },
    ];

    const focusMenuActions: FocusActionItem[] = [
      {
        key: "rules",
        label: "Match Rules",
        icon: <Lock className="w-3.5 h-3.5 text-amber-300" />,
        onClick: () => setShowRulesSheet(true),
      },
      {
        key: "theme",
        label: "Theme",
        icon: <Palette className="w-3.5 h-3.5 text-amber-300" />,
        onClick: openThemePicker,
      },
      {
        key: "report",
        label: "Report a problem",
        icon: <Bug className="w-3.5 h-3.5 text-amber-300" />,
        onClick: () => openReport({ mode: "bot" }),
      },
      {
        key: "new",
        label: confirmReset ? "Reset Board?" : "New Game",
        icon: <RotateCcw className="w-3.5 h-3.5" />,
        onClick: handleNewGame,
        tone: confirmReset ? "danger" : "yellow",
        keepMenuOpen: userHasMoved && !outcome && !confirmReset,
      },
      {
        key: "resign",
        label: confirmResign ? "Confirm Resign?" : "Resign",
        icon: <Flag className="w-3.5 h-3.5" />,
        onClick: handleResign,
        disabled: !userHasMoved || !!outcome,
        tone: confirmResign ? "danger" : "default",
        keepMenuOpen: !confirmResign,
      },
      {
        key: "exit",
        label: confirmExit ? "Confirm Exit?" : "Exit Game",
        icon: <LogOut className="w-3.5 h-3.5" />,
        onClick: handleExitGame,
        tone: confirmExit ? "danger" : "default",
        keepMenuOpen: userHasMoved && !outcome && !confirmExit,
      },
    ];

    return (
      <div
        ref={gameWrapperRef}
        className={FOCUS_WRAPPER_CLASS}
        style={FOCUS_WRAPPER_STYLE}
      >
        <FocusLayout
          onExit={() => void exitFocusMode()}
          isMobile={isMobile}
          isLandscape={isLandscape}
          boardSizePx={boardSizePx}
          isGameOver={Boolean(outcome)}
          isCheck={isCheck}
          hasEssentialOverlay={Boolean(pendingPromotion || showRulesSheet || outcome || engineError)}
          topPlayer={
            <PlayerCard
              color={botColor}
              name={botName}
              isTurn={!outcome && !isPlayerTurn}
              isCompact
              accessorySlot={botStatusBadge}
              capturedSlot={<SideCapturedPieces summary={captureSummary} side={botColor} compact={isMobile} />}
              reserveCapturedSpace
              inputId="bot-opponent-fs"
            />
          }
          board={renderBoard(focusBoardStyle)}
          bottomPlayer={
            <PlayerCard
              color={playerColor}
              name={playerName}
              isTurn={!outcome && isPlayerTurn}
              isCompact
              isYou
              capturedSlot={<SideCapturedPieces summary={captureSummary} side={playerColor} compact={isMobile} />}
              reserveCapturedSpace
              inputId="bot-you-fs"
            />
          }
          toolbarActions={focusToolbarActions}
          menuActions={focusMenuActions}
          drawerOpen={showMobileHistory}
          onToggleDrawer={() => setShowMobileHistory((prev) => !prev)}
          onShortcutHint={() => {
            if (!hintDisabled) void handleHint();
          }}
          onShortcutUndo={() => {
            if (!undoDisabled) handleUndo();
          }}
          drawer={
            <MoveHistory
              moves={moves}
              isMobileDrawer
              openingSlot={<OpeningChip opening={opening} dark />}
              onCloseDrawer={() => setShowMobileHistory(false)}
            />
          }
          overlays={
            <>
              {engineError && (
                <OverlayPortal>
                  <div className={`fixed top-14 inset-x-3 ${OVERLAY_Z_CLASSES.toast} max-w-md mx-auto`}>
                    <ErrorBanner
                      title="Bot Engine Error"
                      message={engineError}
                      onDismiss={() => setEngineError(null)}
                    />
                  </div>
                </OverlayPortal>
              )}

              {renderGameResultModal()}

              {renderPromotionModal()}
              {renderRulesSheet()}
              {showAnalysisOverlay && (
                <DynamicAnalysisView
                  pgn={inMemoryPgn}
                  playerColor={playerColor}
                  playerName={playerName}
                  opponentName={botName}
                  matchId={savedMatchId}
                  canPersist={Boolean(session?.user)}
                  result={outcome?.result}
                  resultReason={deriveClientReasonCode(game, { resigned })}
                  isOverlay
                  onClose={() => setShowAnalysisOverlay(false)}
                />
              )}
            </>
          }
        />
      </div>
    );
  }

  return (
    <div
      ref={gameWrapperRef}
      className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 lg:gap-8 transition-all"
    >
      {/* LEFT COLUMN: Chess Board Arena */}
      <div className="flex flex-col items-center gap-2.5 w-full max-w-[min(98vw,560px)] shrink-0">
        {engineError && (
          <ErrorBanner
            title="Bot Engine Error"
            message={engineError}
            onDismiss={() => setEngineError(null)}
          />
        )}

        {/* Opponent (Bot) Card */}
        <PlayerCard
          color={botColor}
          name={botName}
          isTurn={!outcome && !isPlayerTurn}
          accessorySlot={botStatusBadge}
          capturedSlot={<SideCapturedPieces summary={captureSummary} side={botColor} compact={isMobile} />}
          inputId="bot-opponent"
        />

        {/* Board Tray */}
        {renderBoard(DEFAULT_BOARD_STYLE)}

        {/* Player (You) Card */}
        <PlayerCard
          color={playerColor}
          name={playerName}
          isTurn={!outcome && isPlayerTurn}
          isYou
          capturedSlot={<SideCapturedPieces summary={captureSummary} side={playerColor} compact={isMobile} />}
          inputId="bot-you"
        />

        {/* Mobile Controls (< lg) */}
        <div className="w-full lg:hidden flex flex-col gap-2.5 pt-1">
          <div className="w-full flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`camp-badge text-xs px-3 py-1 ${
                  turnColor === "white" ? "camp-badge-yellow" : "camp-badge-slate"
                }`}
              >
                {isBotThinking ? "Bot thinking…" : isPlayerTurn ? "Your turn" : "Bot turn"}
              </span>
              {isCheck && (
                <span className="camp-badge camp-badge-red text-xs px-2.5 py-1">
                  Check!
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowMobileHistory(true)}
              className="camp-btn camp-btn-slate text-xs py-1.5 px-3 font-black flex items-center gap-1.5"
            >
              <History className="w-3.5 h-3.5" />
              <span>Moves ({moves.length})</span>
            </button>
          </div>

          <div className="w-full">{renderRulesChip()}</div>
          {opening && <OpeningChip opening={opening} />}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoDisabled}
              className="camp-btn camp-btn-slate text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{undoLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              disabled={hintDisabled}
              className="camp-btn camp-btn-slate text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
              <span>{hintLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleResign}
              disabled={!userHasMoved || !!outcome}
              className={`camp-btn text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40 ${
                confirmResign ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-slate"
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{confirmResign ? "Confirm?" : "Resign"}</span>
            </button>

            <button
              type="button"
              onClick={handleExitGame}
              className={`camp-btn text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 ${
                confirmExit ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-slate"
              }`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{confirmExit ? "Confirm?" : "Exit"}</span>
            </button>

            <button
              type="button"
              onClick={toggleFocusMode}
              title="Focus mode (F)"
              className="camp-btn camp-btn-white text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 text-stone-900"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Focus</span>
            </button>

            <button
              type="button"
              onClick={handleNewGame}
              className={`camp-btn text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 ${
                confirmReset ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-yellow"
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{confirmReset ? "Reset?" : "New Game"}</span>
            </button>
          </div>
        </div>

        {showMobileHistory && (
          <MoveHistory
            moves={moves}
            isMobileDrawer
            onCloseDrawer={() => setShowMobileHistory(false)}
          />
        )}
      </div>

      {/* RIGHT COLUMN: Desktop Game Dashboard (lg and up) */}
      <div className="hidden lg:flex flex-col gap-3.5 w-80 xl:w-96 shrink-0">
        {/* 1. Bot Console & Setup */}
        <div
          className="rounded-2xl p-4 bg-[var(--surface-panel-dark)]/95 border border-[var(--surface-panel-border)]/60 flex flex-col gap-3"
          style={{
            boxShadow:
              "4px 4px 14px rgba(24,14,5,0.4), inset -3px -3px 8px rgba(24,14,5,0.3), inset 3px 3px 8px rgba(255,215,130,0.06)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-200/60">
              Bot Arena
            </span>
            <span className="camp-badge camp-badge-orange text-[10px] px-2 py-0.5">
              vs Bot
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--surface-well)] border border-amber-950">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-base font-black ${
                  turnColor === "white"
                    ? "bg-amber-300 text-amber-950"
                    : "bg-[var(--surface-well-deep)] text-amber-100 border border-amber-900/50"
                }`}
              >
                {turnColor === "white" ? "♙" : "♟"}
              </div>
              <div>
                <div className="text-sm font-black text-amber-100">
                  {outcome
                    ? "Game Over"
                    : isBotThinking
                      ? "Bot Thinking…"
                      : isPlayerTurn
                        ? "Your Turn"
                        : "Bot Turn"}
                </div>
                <div className="text-[11px] font-medium text-amber-300/70">
                  {engineStatus === "loading"
                    ? "Loading Bot AI…"
                    : engineStatus === "error"
                      ? "Engine unavailable"
                      : hintMove
                        ? settings.hintReveal === "piece"
                          ? `Hint: move ${hintMove.from}`
                          : `Hint: ${hintMove.from} → ${hintMove.to}`
                        : `${botName} · Unrated`}
                </div>
              </div>
            </div>

            {isCheck && (
              <span className="camp-badge camp-badge-red text-xs px-2.5 py-1">
                Check!
              </span>
            )}
          </div>

          {renderRulesChip()}
          <OpeningChip opening={opening} dark />
        </div>

        {/* 2. Move History */}
        <MoveHistory moves={moves} className="min-h-[200px] max-h-[280px]" />

        {/* 3. Actions */}
        <div
          className="rounded-2xl p-4 bg-[var(--surface-panel-dark)]/95 border border-[var(--surface-panel-border)]/60 flex flex-col gap-2.5"
          style={{
            boxShadow:
              "4px 4px 14px rgba(24,14,5,0.4), inset -3px -3px 8px rgba(24,14,5,0.3), inset 3px 3px 8px rgba(255,215,130,0.06)",
          }}
        >
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-200/60 px-0.5">
            Actions
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoDisabled}
              className="camp-btn camp-btn-slate text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 disabled:opacity-40"
              title="Undo back to your previous turn"
            >
              <Undo2 className="w-4 h-4" />
              <span>{undoLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              disabled={hintDisabled}
              className="camp-btn camp-btn-slate text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 disabled:opacity-40"
              title="Ask Bot (Full Strength) for a hint"
            >
              <Lightbulb className="w-4 h-4 text-amber-300" />
              <span>{hintLabel}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleResign}
              disabled={!userHasMoved || !!outcome}
              className={`camp-btn text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 disabled:opacity-40 ${
                confirmResign ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-slate"
              }`}
            >
              <Flag className="w-4 h-4" />
              <span>{confirmResign ? "Confirm?" : "Resign"}</span>
            </button>

            <button
              type="button"
              onClick={handleExitGame}
              className={`camp-btn text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 ${
                confirmExit ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-slate"
              }`}
            >
              <LogOut className="w-4 h-4" />
              <span>{confirmExit ? "Confirm Exit?" : "Exit Game"}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={toggleFocusMode}
              title="Focus mode (F)"
              className="camp-btn camp-btn-white text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 text-stone-900"
            >
              <Maximize2 className="w-4 h-4" />
              <span>Focus</span>
            </button>

            <button
              type="button"
              onClick={handleNewGame}
              className={`camp-btn text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 ${
                confirmReset ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-yellow"
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>{confirmReset ? "Reset Board?" : "New Game"}</span>
            </button>
          </div>
        </div>

        {/* 4. Result Card (Desktop) */}
        <GameResultCard
          result={outcome?.result ?? null}
          reason={outcome?.reason ?? null}
          session={session}
          saveStatus={saveStatus}
          isAssisted={isAssisted}
          onPlayAgain={onReturnToSetup ?? (() => resetGame(playerColor))}
          onRematch={onRematch}
          onAnalyze={moves.length > 0 ? () => void openAnalysisOverlay() : undefined}
          onExit={handleExitGame}
        />
      </div>

      {/* Result Card (Mobile < lg) */}
      <div className="w-full max-w-[min(98vw,560px)] lg:hidden">
        <GameResultCard
          result={outcome?.result ?? null}
          reason={outcome?.reason ?? null}
          session={session}
          saveStatus={saveStatus}
          isAssisted={isAssisted}
          onPlayAgain={onReturnToSetup ?? (() => resetGame(playerColor))}
          onRematch={onRematch}
          onAnalyze={moves.length > 0 ? () => void openAnalysisOverlay() : undefined}
          onExit={handleExitGame}
        />
      </div>

      {renderGameResultModal()}
      {renderPromotionModal()}
      {renderRulesSheet()}
      {showAnalysisOverlay && (
        <DynamicAnalysisView
          pgn={inMemoryPgn}
          playerColor={playerColor}
          playerName={playerName}
          opponentName={botName}
          matchId={savedMatchId}
          canPersist={Boolean(session?.user)}
          result={outcome?.result}
          resultReason={deriveClientReasonCode(game, { resigned })}
          isOverlay
          onClose={() => setShowAnalysisOverlay(false)}
        />
      )}
    </div>
  );
}
