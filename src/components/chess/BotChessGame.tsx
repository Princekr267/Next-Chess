"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import { useRouter } from "next/navigation";
import {
  Flag,
  History,
  Lightbulb,
  Loader2,
  LogOut,
  Maximize2,
  Minimize2,
  RotateCcw,
  Undo2,
} from "lucide-react";

import { StockfishEngine, type EngineSearchResult } from "@/lib/engine/StockfishEngine";
import { DIFFICULTY_CONFIGS, type DifficultyId } from "@/lib/engine/difficulty";
import type { UciMove } from "@/lib/engine/uci";

import { customPieces } from "./pieces";
import {
  buildSquareStyles,
  darkSquareStyle,
  dropSquareStyle,
  lightSquareStyle,
} from "./board-styles";
import { PlayerCard } from "./PlayerCard";
import { MoveHistory } from "./MoveHistory";
import { GameResultCard } from "./GameResultCard";
import { PromotionModal, PromotionPiece } from "./PromotionModal";
import { BoardWithCoordinates } from "./BoardWithCoordinates";
import {
  MOBILE_FULLSCREEN_WRAPPER_CLASS,
  MOBILE_FULLSCREEN_WRAPPER_STYLE,
  MobileFullscreenArena,
} from "./MobileFullscreenArena";
import { useToast } from "@/components/ui/toast";
import { ErrorBanner } from "@/components/ui/error-banner";
import {
  BOT_DIFFICULTIES,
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
  /** Optional engine factory for unit tests (defaults to `new StockfishEngine()`). */
  createEngine?: () => BotEngine;
  /** Minimum bot think time in ms so fast searches don't teleport (default: 350ms). */
  minThinkDelayMs?: number;
}

export function BotChessGame({
  session,
  createEngine,
  minThinkDelayMs = 350,
}: BotChessGameProps) {
  const router = useRouter();
  const toast = useToast();
  const game = useMemo(() => new Chess(), []);

  // Core board & match state
  const [fen, setFen] = useState(() => game.fen());
  const [moves, setMoves] = useState<string[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [playerColor, setPlayerColor] = useState<"white" | "black">("white");
  const [difficulty, setDifficulty] = useState<BotDifficultyId>("medium");
  const [resigned, setResigned] = useState(false);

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

  // Match persistence
  const savedRef = useRef(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");

  // UI & layout states
  const gameWrapperRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: "w" | "b";
  } | null>(null);

  const playerName = session?.user?.name || "You";
  const botName = `Base Bot (${DIFFICULTY_CONFIGS[difficulty].label})`;
  const botColor: "white" | "black" = playerColor === "white" ? "black" : "white";

  const turnColor: "white" | "black" = game.turn() === "w" ? "white" : "black";
  const isPlayerTurn = turnColor === playerColor;
  // Color & difficulty stay editable until the human player makes their first move.
  const userHasMoved = moves.length >= (playerColor === "white" ? 1 : 2);
  const outcome = getBotGameOutcome(game, playerColor, resigned);
  const isCheck = game.inCheck() && !outcome;

  // Responsive check
  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth < 768);
    }
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Fullscreen sync
  useEffect(() => {
    function onFullscreenChange() {
      const isNowFullscreen = !!(
        document.fullscreenElement ||
        (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement
      );
      setIsFullscreen(isNowFullscreen);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsFullscreen((prev) => (prev ? false : prev));
      }
    }
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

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
          toast.error("Bot engine failed to start", { description: message });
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
    async (explicitOutcome?: "win" | "loss" | "draw") => {
      if (savedRef.current || !session?.user) return;
      const currentOutcome = explicitOutcome ?? getBotGameOutcome(game, playerColor, resigned)?.result;
      if (!currentOutcome) return;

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
          }),
        });
        if (!res.ok) throw new Error("Failed to save match");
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
    [difficulty, game, playerColor, resigned, session],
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
          game.move({
            from: result.move.from,
            to: result.move.to,
            promotion: result.move.promotion,
          });
          setFen(game.fen());
          setMoves(game.history());
          setSelectedSquare(null);

          const finished = getBotGameOutcome(game, playerColor, false);
          if (finished) {
            void saveMatch(finished.result);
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
    setIsBotThinking(false);
    setIsHintLoading(false);
    setConfirmReset(false);
    setConfirmResign(false);
    setConfirmExit(false);
    savedRef.current = false;
    setSaveStatus("idle");
    if (engineStatus === "ready") {
      setEngineError(null);
    }
  }

  function handleSelectColor(color: "white" | "black") {
    if (userHasMoved || color === playerColor) return;
    resetGame(color);
  }

  function handleNewGame() {
    if (!userHasMoved || outcome) {
      resetGame(playerColor);
      return;
    }
    if (confirmReset) {
      resetGame(playerColor);
    } else {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
    }
  }

  function handleUndo() {
    const undoCount = getUndoPlyCount(moves.length, playerColor, isPlayerTurn);
    if (undoCount === 0 || outcome || isBotThinking) return;

    epochRef.current += 1;
    engineRef.current?.stop();
    for (let i = 0; i < undoCount; i += 1) {
      game.undo();
    }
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
      outcome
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
    void saveMatch("loss");
  }

  function handleExitGame() {
    if (!userHasMoved || outcome) {
      if (typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      router.push("/modes");
      return;
    }
    if (!confirmExit) {
      setConfirmExit(true);
      setTimeout(() => setConfirmExit(false), 4000);
      return;
    }
    if (typeof document !== "undefined" && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    router.push("/modes");
  }

  async function toggleFullscreen() {
    try {
      if (!isFullscreen) {
        const el = gameWrapperRef.current || document.documentElement;
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if ((el as unknown as { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen) {
          await (el as unknown as { webkitRequestFullscreen: () => Promise<void> }).webkitRequestFullscreen();
        } else {
          setIsFullscreen(true);
        }
      } else {
        if (
          document.fullscreenElement ||
          (document as unknown as { webkitFullscreenElement?: Element }).webkitFullscreenElement
        ) {
          if (document.exitFullscreen) {
            await document.exitFullscreen();
          } else if ((document as unknown as { webkitExitFullscreen?: () => Promise<void> }).webkitExitFullscreen) {
            await (document as unknown as { webkitExitFullscreen: () => Promise<void> }).webkitExitFullscreen();
          }
        }
        setIsFullscreen(false);
      }
    } catch {
      setIsFullscreen((prev) => !prev);
    }
  }

  // ---- Player move handlers ----

  function commitPlayerMove(from: string, to: string, promotion?: PromotionPiece): boolean {
    try {
      const move = game.move({ from, to, promotion });
      if (!move) return false;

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

  // Merge normal selection highlights with optional Hint highlight
  const customSquareStyles = useMemo(() => {
    const base = buildSquareStyles(selectedSquare, game, pendingPromotion);
    if (!hintMove) return base;

    return {
      ...base,
      [hintMove.from]: {
        backgroundColor: "rgba(16, 185, 129, 0.45)",
        boxShadow: "inset 0 0 0 2px #10b981",
      },
      [hintMove.to]: {
        backgroundColor: "rgba(16, 185, 129, 0.6)",
        boxShadow: "inset 0 0 0 3px #34d399",
      },
    };
  }, [game, hintMove, pendingPromotion, selectedSquare]);

  const undoCount = getUndoPlyCount(moves.length, playerColor, isPlayerTurn);

  const renderBoard = (style?: React.CSSProperties) => (
    <div className="w-full shrink-0 touch-none select-none" style={{ margin: "0 auto", ...style }}>
      <BoardWithCoordinates orientation={playerColor}>
        <Chessboard
          options={{
            id: "bot-board",
            position: fen,
            boardOrientation: playerColor,
            onPieceDrop,
            onSquareClick,
            squareStyles: customSquareStyles,
            pieces: customPieces,
            boardStyle: {
              borderRadius: "8px",
              boxShadow: "inset 0 0 8px rgba(0,0,0,0.6), 0 4px 18px rgba(0,0,0,0.45)",
              overflow: "hidden",
              aspectRatio: "1 / 1",
              touchAction: "none",
            },
            darkSquareStyle,
            lightSquareStyle,
            dropSquareStyle,
            animationDurationInMs: 180,
            showNotation: false,
          }}
        />
      </BoardWithCoordinates>
    </div>
  );

  const renderSetupControls = () => (
    <div className="flex flex-col gap-2.5">
      {/* Difficulty picker */}
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="bot-difficulty-select"
          className="text-[11px] font-black uppercase tracking-wider text-slate-400"
        >
          Difficulty
        </label>
        <select
          id="bot-difficulty-select"
          value={difficulty}
          disabled={userHasMoved || isBotThinking}
          onChange={(e) => setDifficulty(e.target.value as BotDifficultyId)}
          className="rounded-lg border border-amber-900/50 bg-[#181008] px-2.5 py-1 text-xs font-bold text-amber-100 focus:outline-none focus:border-amber-400 disabled:opacity-50"
        >
          {BOT_DIFFICULTIES.map((id) => (
            <option key={id} value={id}>
              {DIFFICULTY_CONFIGS[id].label}
            </option>
          ))}
        </select>
      </div>

      {/* Color picker */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-[11px] font-black uppercase tracking-wider text-slate-400">
          You play as
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={userHasMoved}
            onClick={() => handleSelectColor("white")}
            className={`camp-btn text-xs py-1 px-2.5 font-black shadow-[2px_2px_0px_#000000] ${
              playerColor === "white"
                ? "camp-btn-yellow"
                : "camp-btn-white text-gray-700 opacity-75"
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            ♙ White
          </button>
          <button
            type="button"
            disabled={userHasMoved}
            onClick={() => handleSelectColor("black")}
            className={`camp-btn text-xs py-1 px-2.5 font-black shadow-[2px_2px_0px_#000000] ${
              playerColor === "black"
                ? "camp-btn-slate"
                : "camp-btn-white text-gray-700 opacity-75"
            } disabled:opacity-50 disabled:cursor-not-allowed`}
          >
            ♟ Black
          </button>
        </div>
      </div>

      {userHasMoved && (
        <span className="text-[10px] text-slate-500 italic">
          Side &amp; difficulty locked until New Game
        </span>
      )}
    </div>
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
      {evalScore && (
        <span
          className="text-[11px] font-mono font-black px-2 py-0.5 rounded-md bg-[#181008] border border-amber-900/50 text-amber-200"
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

  if (isFullscreen && isMobile) {
    return (
      <div
        ref={gameWrapperRef}
        className={MOBILE_FULLSCREEN_WRAPPER_CLASS}
        style={MOBILE_FULLSCREEN_WRAPPER_STYLE}
      >
        <MobileFullscreenArena
          turnLabel={
            outcome
              ? "Game Over"
              : isBotThinking
                ? "Bot thinking…"
                : isPlayerTurn
                  ? "Your turn"
                  : "Bot turn"
          }
          turnTone={turnColor}
          isCheck={isCheck}
          onExitFullscreen={toggleFullscreen}
          topPlayer={
            <PlayerCard
              color={botColor}
              name={botName}
              isTurn={!outcome && !isPlayerTurn}
              isCompact
              accessorySlot={botStatusBadge}
              inputId="bot-opponent-fs"
            />
          }
          board={renderBoard({ width: "min(96vw, calc(100svh - 224px), 520px)", maxWidth: "100%" })}
          bottomPlayer={
            <PlayerCard
              color={playerColor}
              name={playerName}
              isTurn={!outcome && isPlayerTurn}
              isCompact
              isYou
              inputId="bot-you-fs"
            />
          }
          primaryActions={[
            {
              key: "undo",
              label: "Undo",
              icon: <Undo2 className="w-3.5 h-3.5" />,
              onClick: handleUndo,
              disabled: undoCount === 0 || !!outcome || isBotThinking,
              title: "Undo back to your previous turn",
            },
            {
              key: "hint",
              label: isHintLoading ? "Thinking…" : "Hint",
              icon: <Lightbulb className="w-3.5 h-3.5 text-amber-300" />,
              onClick: handleHint,
              disabled:
                engineStatus !== "ready" ||
                !isPlayerTurn ||
                isBotThinking ||
                isHintLoading ||
                !!outcome,
              title: "Ask Bot for a hint",
            },
          ]}
          menuActions={[
            {
              key: "moves",
              label: `Moves (${moves.length})`,
              icon: <History className="w-3.5 h-3.5" />,
              onClick: () => setShowMobileHistory(true),
              title: "View move history",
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
            {
              key: "exit-fs",
              label: "Exit Fullscreen",
              icon: <Minimize2 className="w-3.5 h-3.5" />,
              onClick: toggleFullscreen,
              tone: "yellow",
            },
          ]}
        >
          {engineError && (
            <div className="fixed top-14 inset-x-3 z-50">
              <ErrorBanner
                title="Bot Engine Error"
                message={engineError}
                onDismiss={() => setEngineError(null)}
              />
            </div>
          )}

          {showMobileHistory && (
            <MoveHistory
              moves={moves}
              isMobileDrawer
              onCloseDrawer={() => setShowMobileHistory(false)}
            />
          )}

          <GameResultCard
            result={outcome?.result ?? null}
            reason={outcome?.reason ?? null}
            session={session}
            saveStatus={saveStatus}
            onPlayAgain={() => resetGame(playerColor)}
            onExit={handleExitGame}
            isOverlay
          />

          {renderPromotionModal()}
        </MobileFullscreenArena>
      </div>
    );
  }

  return (
    <div
      ref={gameWrapperRef}
      className={`w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 lg:gap-8 transition-all ${
        isFullscreen ? "fixed inset-0 z-[100] bg-[#191007] p-4 sm:p-6 overflow-y-auto" : ""
      }`}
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
          inputId="bot-opponent"
        />

        {/* Board Tray */}
        {renderBoard({ maxWidth: isFullscreen && !isMobile ? "min(82vh, 620px)" : "min(98vw, 560px)" })}

        {/* Player (You) Card */}
        <PlayerCard
          color={playerColor}
          name={playerName}
          isTurn={!outcome && isPlayerTurn}
          isYou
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
                {isBotThinking ? "🤖 Bot thinking…" : isPlayerTurn ? "♟ Your turn" : "🤖 Bot turn"}
              </span>
              {isCheck && (
                <span className="camp-badge camp-badge-red text-xs px-2.5 py-1 animate-bounce">
                  ⚠️ Check!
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

          <div
            className="rounded-2xl p-3 bg-[#261a0e]/95 border border-[#48331d]/60"
            style={{
              boxShadow:
                "4px 4px 12px rgba(24,14,5,0.4), inset -2px -2px 6px rgba(24,14,5,0.3)",
            }}
          >
            {renderSetupControls()}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoCount === 0 || !!outcome || isBotThinking}
              className="camp-btn camp-btn-slate text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              disabled={
                engineStatus !== "ready" ||
                !isPlayerTurn ||
                isBotThinking ||
                isHintLoading ||
                !!outcome
              }
              className="camp-btn camp-btn-slate text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
              <span>{isHintLoading ? "Thinking…" : "Hint"}</span>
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
              onClick={toggleFullscreen}
              className="camp-btn camp-btn-white text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 text-stone-900"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span>{isFullscreen ? "Exit Full" : "Fullscreen"}</span>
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
          className="rounded-2xl p-4 bg-[#261a0e]/95 border border-[#48331d]/60 flex flex-col gap-3"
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
              🤖 vs Bot
            </span>
          </div>

          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#181008] border border-amber-950">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-base font-black ${
                  turnColor === "white"
                    ? "bg-amber-300 text-amber-950"
                    : "bg-[#100a05] text-amber-100 border border-amber-900/50"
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
                        ? `Hint: ${hintMove.from} → ${hintMove.to}`
                        : `${botName} · Unrated`}
                </div>
              </div>
            </div>

            {isCheck && (
              <span className="camp-badge camp-badge-red text-xs px-2.5 py-1 animate-bounce">
                ⚠️ Check!
              </span>
            )}
          </div>

          <div className="pt-2 border-t border-amber-950/60">{renderSetupControls()}</div>
        </div>

        {/* 2. Move History */}
        <MoveHistory moves={moves} className="min-h-[200px] max-h-[280px]" />

        {/* 3. Actions */}
        <div
          className="rounded-2xl p-4 bg-[#261a0e]/95 border border-[#48331d]/60 flex flex-col gap-2.5"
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
              disabled={undoCount === 0 || !!outcome || isBotThinking}
              className="camp-btn camp-btn-slate text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 disabled:opacity-40"
              title="Undo back to your previous turn"
            >
              <Undo2 className="w-4 h-4" />
              <span>Undo</span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              disabled={
                engineStatus !== "ready" ||
                !isPlayerTurn ||
                isBotThinking ||
                isHintLoading ||
                !!outcome
              }
              className="camp-btn camp-btn-slate text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 disabled:opacity-40"
              title="Ask Bot (Full Strength) for a hint"
            >
              <Lightbulb className="w-4 h-4 text-amber-300" />
              <span>{isHintLoading ? "Thinking…" : "Hint"}</span>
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
              onClick={toggleFullscreen}
              className="camp-btn camp-btn-white text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 text-stone-900"
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              <span>{isFullscreen ? "Exit Full" : "Fullscreen"}</span>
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
          onPlayAgain={() => resetGame(playerColor)}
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
          onPlayAgain={() => resetGame(playerColor)}
          onExit={handleExitGame}
        />
      </div>

      {renderPromotionModal()}
    </div>
  );
}
