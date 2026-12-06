"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { Chess, Square } from "chess.js";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { Maximize2, Minimize2, History, Undo2, Redo2, LogOut, Lightbulb, Lock } from "lucide-react";

import { buildSquareStyles } from "./chess/board-styles";
import { PlayerCard } from "./chess/PlayerCard";
import { MoveHistory } from "./chess/MoveHistory";
import { GameResultCard } from "./chess/GameResultCard";
import { PromotionModal, PromotionPiece } from "./chess/PromotionModal";
import { MemoizedChessboard } from "./chess/MemoizedChessboard";
import {
  MOBILE_FULLSCREEN_WRAPPER_CLASS,
  MOBILE_FULLSCREEN_WRAPPER_STYLE,
  MobileFullscreenArena,
} from "./chess/MobileFullscreenArena";
import { ReadOnlyRulesSheet } from "./chess/ReadOnlyRulesSheet";
import { useHintEngine } from "./chess/useHintEngine";
import {
  canUse,
  DEFAULT_GAME_SETTINGS,
  formatAssistLabel,
  formatQuotaSummary,
  type GameSettings,
} from "@/lib/game-settings";
import type { GameMode } from "@/app/play/page";

/** Badge metadata per game mode — scalable: add new modes here. */
const MODE_BADGE_META: Record<GameMode, { icon: string; label: string; badgeClass: string }> = {
  local: { icon: "🏠", label: "Local", badgeClass: "camp-badge-teal" },
  bot:   { icon: "🤖", label: "Bot",   badgeClass: "camp-badge-orange" },
  friend:{ icon: "⚔️", label: "Friend", badgeClass: "camp-badge-violet" },
};

const MOBILE_FS_BOARD_STYLE: React.CSSProperties = {
  width: "min(96vw, calc(100svh - 224px), 520px)",
  maxWidth: "100%",
};
const DESKTOP_FS_BOARD_STYLE: React.CSSProperties = {
  width: "min(84vh, calc(100vw - 420px), 820px)",
  maxWidth: "100%",
};
const DEFAULT_BOARD_STYLE: React.CSSProperties = { maxWidth: "min(98vw, 560px)" };

interface CustomChessGameProps {
  gameMode?: GameMode;
  initialSettings?: GameSettings;
  initialPlayerColor?: "white" | "black";
  initialPlayerOne?: string;
  initialPlayerTwo?: string;
  freshStart?: boolean;
  onReturnToSetup?: () => void;
  onRematch?: () => void;
}

export function CustomChessGame({
  gameMode = "local",
  initialSettings,
  initialPlayerColor = "white",
  initialPlayerOne,
  initialPlayerTwo,
  freshStart = false,
  onReturnToSetup,
  onRematch,
}: CustomChessGameProps) {
  const router = useRouter();
  const game = useMemo(() => new Chess(), []);
  const [fen, setFen] = useState(game.fen());
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);

  const [turn, setTurn] = useState<"White" | "Black">(
    game.turn() === "w" ? "White" : "Black"
  );

  const { data: session } = authClient.useSession();
  const [playerOne, setPlayerOne] = useState(
    initialPlayerOne || session?.user?.name || "Player 1",
  );
  const [playerTwo, setPlayerTwo] = useState(initialPlayerTwo || "Player 2");

  const [loggedInPlayerColor, setLoggedInPlayerColor] = useState<"white" | "black">(
    initialPlayerColor,
  );
  const gameHasStarted = game.history().length > 0;

  // Guard so we only ever save once per finished game
  const savedRef = useRef(false);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [ratingChange, setRatingChange] = useState<{ before: number; after: number } | null>(null);
  const isRestoredRef = useRef(false);

  // Responsive & fullscreen states
  const gameWrapperRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [redoStack, setRedoStack] = useState<{ from: string; to: string; promotion?: string }[]>([]);

  // Draw and Exit states
  const [manualResult, setManualResult] = useState<"win" | "loss" | "draw" | null>(null);
  const [manualReason, setManualReason] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [drawOffer, setDrawOffer] = useState<"White" | "Black" | null>(null);

  const settings = initialSettings ?? DEFAULT_GAME_SETTINGS;
  const [showRulesSheet, setShowRulesSheet] = useState(false);
  const [hintsUsed, setHintsUsed] = useState<{ white: number; black: number }>({
    white: 0,
    black: 0,
  });
  const [undosUsed, setUndosUsed] = useState<{ white: number; black: number }>({
    white: 0,
    black: 0,
  });
  const {
    hintMove,
    isLoading: isHintLoading,
    error: hintError,
    requestHint,
    clearHint,
  } = useHintEngine();

  // Pawn promotion choice state
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: "w" | "b";
  } | null>(null);

  // Track window resize for mobile optimizations
  useEffect(() => {
    function handleResize() {
      setIsMobile(window.innerWidth < 768);
    }
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  // Restore game state from localStorage on mount (unless starting fresh from setup screen)
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        if (freshStart) {
          localStorage.removeItem("next_chess_local_game");
          localStorage.removeItem("chess_base_local_game");
          isRestoredRef.current = true;
          return;
        }
        const saved =
          localStorage.getItem("next_chess_local_game") ||
          localStorage.getItem("chess_base_local_game");
        if (saved) {
          const data = JSON.parse(saved);
          if (data.pgn) {
            try {
              game.loadPgn(data.pgn);
            } catch {
              if (data.fen) game.load(data.fen);
            }
          } else if (data.fen) {
            game.load(data.fen);
          }
          setFen(game.fen());
          setTurn(game.turn() === "w" ? "White" : "Black");
          if (data.playerOne && data.playerOne !== "Player 1") {
            setPlayerOne(data.playerOne);
          } else if (session?.user?.name) {
            setPlayerOne(session.user.name);
          }
          if (data.playerTwo) setPlayerTwo(data.playerTwo);
          if (data.loggedInPlayerColor) setLoggedInPlayerColor(data.loggedInPlayerColor);
          if (typeof data.savedRef === "boolean") savedRef.current = data.savedRef;
          if (
            data.manualResult === "win" ||
            data.manualResult === "loss" ||
            data.manualResult === "draw"
          ) {
            setManualResult(data.manualResult);
          }
          if (typeof data.manualReason === "string") {
            setManualReason(data.manualReason);
          }
          if (
            data.hintsUsed &&
            typeof data.hintsUsed.white === "number" &&
            typeof data.hintsUsed.black === "number"
          ) {
            setHintsUsed({
              white: Math.max(0, Math.floor(data.hintsUsed.white)),
              black: Math.max(0, Math.floor(data.hintsUsed.black)),
            });
          }
          if (
            data.undosUsed &&
            typeof data.undosUsed.white === "number" &&
            typeof data.undosUsed.black === "number"
          ) {
            setUndosUsed({
              white: Math.max(0, Math.floor(data.undosUsed.white)),
              black: Math.max(0, Math.floor(data.undosUsed.black)),
            });
          }
        } else if (session?.user?.name) {
          setPlayerOne(session.user.name);
        }
      } catch (err) {
        console.error("Failed to restore game from localStorage:", err);
      } finally {
        isRestoredRef.current = true;
      }
    });
    return () => {
      cancelled = true;
    };
  }, [freshStart, game, session?.user?.name]);

  // Persist game state to localStorage
  useEffect(() => {
    if (!isRestoredRef.current) return;
    try {
      localStorage.setItem(
        "next_chess_local_game",
        JSON.stringify({
          fen,
          pgn: game.pgn(),
          playerOne,
          playerTwo,
          loggedInPlayerColor,
          savedRef: savedRef.current,
          manualResult,
          manualReason,
          hintsUsed,
          undosUsed,
        })
      );
    } catch (err) {
      console.error("Failed to persist game state:", err);
    }
  }, [fen, playerOne, playerTwo, loggedInPlayerColor, manualResult, manualReason, hintsUsed, undosUsed, game]);

  // Sync Player 1 name when user logs in
  useEffect(() => {
    if (session?.user?.name) {
      const name = session.user.name;
      queueMicrotask(() => {
        setPlayerOne((prev) => (prev === "Player 1" || !prev ? name : prev));
      });
    }
  }, [session?.user?.name]);

  // Fullscreen listeners
  useEffect(() => {
    function onFullscreenChange() {
      const fsDoc = document as Document & {
        webkitFullscreenElement?: Element | null;
        mozFullScreenElement?: Element | null;
        msFullscreenElement?: Element | null;
      };
      const isNowFullscreen = !!(
        document.fullscreenElement ||
        fsDoc.webkitFullscreenElement ||
        fsDoc.mozFullScreenElement ||
        fsDoc.msFullscreenElement
      );
      setIsFullscreen(isNowFullscreen);
      setTimeout(() => window.dispatchEvent(new Event("resize")), 100);
    }

    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    document.addEventListener("mozfullscreenchange", onFullscreenChange);
    document.addEventListener("MSFullscreenChange", onFullscreenChange);

    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
      document.removeEventListener("mozfullscreenchange", onFullscreenChange);
      document.removeEventListener("MSFullscreenChange", onFullscreenChange);
    };
  }, []);

  async function toggleFullscreen() {
    type FsElement = HTMLDivElement & {
      webkitRequestFullscreen?: () => Promise<void>;
      msRequestFullscreen?: () => Promise<void>;
    };
    type FsDoc = Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void>;
      msExitFullscreen?: () => Promise<void>;
    };
    const fsDoc = document as FsDoc;
    try {
      if (!isFullscreen) {
        const el = gameWrapperRef.current as FsElement | null;
        if (!el) return;
        if (el.requestFullscreen) {
          await el.requestFullscreen();
        } else if (el.webkitRequestFullscreen) {
          await el.webkitRequestFullscreen();
        } else if (el.msRequestFullscreen) {
          await el.msRequestFullscreen();
        } else {
          setIsFullscreen(true);
        }
      } else {
        if (document.fullscreenElement || fsDoc.webkitFullscreenElement) {
          if (document.exitFullscreen) await document.exitFullscreen();
          else if (fsDoc.webkitExitFullscreen) await fsDoc.webkitExitFullscreen();
          else if (fsDoc.msExitFullscreen) await fsDoc.msExitFullscreen();
        } else {
          setIsFullscreen(false);
        }
      }
    } catch (err) {
      console.warn("Fullscreen toggle fallback:", err);
      setIsFullscreen((prev) => !prev);
    } finally {
      setTimeout(() => window.dispatchEvent(new Event("resize")), 100);
    }
  }

  // ---- Result detection ----
  // Returns result from the logged-in player's perspective, or null if game isn't over.
  function getResult(): "win" | "loss" | "draw" | null {
    if (manualResult) return manualResult;
    if (!game.isGameOver()) return null;

    if (
      game.isDraw() ||
      game.isStalemate() ||
      game.isThreefoldRepetition() ||
      game.isInsufficientMaterial()
    ) {
      return "draw";
    }

    if (game.isCheckmate()) {
      // game.turn() is the side that is checkmated (no legal moves left).
      const checkmatedColor = game.turn() === "w" ? "white" : "black";
      const winnerColor = checkmatedColor === "white" ? "black" : "white";
      return winnerColor === loggedInPlayerColor ? "win" : "loss";
    }

    return "draw";
  }

  async function saveMatch(outcome?: "win" | "loss" | "draw") {
    if (savedRef.current) return; // already saved this game
    const resultToSave = outcome || getResult();
    if (!resultToSave) return; // game not over yet
    if (!session) return; // guest — nothing to save

    savedRef.current = true;
    setSaveStatus("saving");

    try {
      const res = await fetch("/api/matches", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          opponentType: "local",
          botDifficulty: null,
          playerColor: loggedInPlayerColor,
          player2Name: playerTwo,
          result: resultToSave,
        }),
      });

      if (!res.ok) throw new Error("Failed to save match");

      const data = await res.json();
      // capture rating change if backend returned it
      if (data.match?.ratingBefore != null && data.match?.ratingAfter != null) {
        setRatingChange({ before: data.match.ratingBefore, after: data.match.ratingAfter });
      }
      setSaveStatus("saved");
    } catch (err) {
      console.error(err);
      savedRef.current = false; // allow retry
      setSaveStatus("error");
    }
  }

  function saveMatchIfFinished() {
    saveMatch();
  }

  // ---- Exit & Draw Handlers ----
  function handleExitGame() {
    // If game has NOT started or match is already finished, exit immediately without 2-click confirm
    if (!gameHasStarted || result) {
      if (typeof document !== "undefined" && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      resetGame();
      router.push("/modes");
      return;
    }

    if (!confirmExit) {
      setConfirmExit(true);
      setTimeout(() => setConfirmExit(false), 4000);
      return;
    }
    setConfirmExit(false);
    setPendingPromotion(null);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    resetGame();
    router.push("/modes");
  }

  function handleOfferDraw() {
    if (game.isGameOver() || manualResult) return;
    setDrawOffer(turn);
  }

  function handleAcceptDraw() {
    if (!drawOffer) return;
    const offeringPlayer = drawOffer === "White" ? playerOne : playerTwo;
    const acceptingPlayer = drawOffer === "White" ? playerTwo : playerOne;
    setDrawOffer(null);
    setManualResult("draw");
    setManualReason(`Draw agreed mutually between ${offeringPlayer} and ${acceptingPlayer} 🤝`);
    saveMatch("draw");
  }

  function handleDeclineDraw() {
    setDrawOffer(null);
  }

  // ---- Game action handlers ----
  function resetGame() {
    game.reset();
    setFen(game.fen());
    setTurn("White");
    setSelectedSquare(null);
    savedRef.current = false;
    setSaveStatus("idle");
    setRatingChange(null);
    setConfirmReset(false);
    setManualResult(null);
    setManualReason(null);
    setHintsUsed({ white: 0, black: 0 });
    setUndosUsed({ white: 0, black: 0 });
    clearHint();
    setConfirmExit(false);
    setDrawOffer(null);
    setPendingPromotion(null);
    setRedoStack([]);
    setLoggedInPlayerColor("white"); // reset color choice for next game
    if (session?.user?.name) setPlayerOne(session.user.name);
    try {
      localStorage.removeItem("next_chess_local_game");
      localStorage.removeItem("chess_base_local_game");
    } catch {}
  }

  function handleNewGame() {
    const returnOrReset = () => {
      resetGame();
      onReturnToSetup?.();
    };
    if (game.history().length === 0 || game.isGameOver()) {
      returnOrReset();
      return;
    }
    if (confirmReset) {
      returnOrReset();
    } else {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
    }
  }

  const turnSide: "white" | "black" = turn === "White" ? "white" : "black";
  const lastVerboseMove = game.history({ verbose: true }).at(-1) ?? null;
  const undoTargetSide: "white" | "black" = lastVerboseMove
    ? lastVerboseMove.color === "w"
      ? "white"
      : "black"
    : turnSide;

  const canUndoByRule = canUse(settings.undo, undosUsed[undoTargetSide]);
  const canHintByRule = canUse(settings.hints, hintsUsed[turnSide]);
  const isAssisted =
    hintsUsed.white + hintsUsed.black + undosUsed.white + undosUsed.black > 0;

  function handleUndo() {
    if (game.history().length === 0 || !!result || !canUndoByRule) return;
    setPendingPromotion(null);
    clearHint();
    const undoneMove = game.undo();
    if (undoneMove) {
      const undoneSide: "white" | "black" = undoneMove.color === "w" ? "white" : "black";
      setUndosUsed((prev) => ({ ...prev, [undoneSide]: prev[undoneSide] + 1 }));
      setRedoStack((prev) => [
        ...prev,
        { from: undoneMove.from, to: undoneMove.to, promotion: undoneMove.promotion },
      ]);
      setFen(game.fen());
      setTurn(game.turn() === "w" ? "White" : "Black");
      setSelectedSquare(null);
      savedRef.current = false;
      setSaveStatus("idle");
      setManualResult(null);
      setManualReason(null);
    }
  }

  function handleRedo() {
    if (redoStack.length === 0 || !!result || settings.undo.mode === "off") return;
    setPendingPromotion(null);
    clearHint();
    const nextMove = redoStack[redoStack.length - 1];
    try {
      const redone = game.move(nextMove);
      if (redone) {
        setRedoStack((prev) => prev.slice(0, -1));
        setFen(game.fen());
        setTurn(game.turn() === "w" ? "White" : "Black");
        setSelectedSquare(null);
        saveMatchIfFinished();
      }
    } catch (err) {
      console.warn("Failed to redo move:", err);
    }
  }

  async function handleHint() {
    if (!!result || !!pendingPromotion || isHintLoading || !canHintByRule) return;
    const requestedSide = turnSide;
    const move = await requestHint(game.fen());
    if (move) {
      setHintsUsed((prev) => ({ ...prev, [requestedSide]: prev[requestedSide] + 1 }));
    }
  }

  // ---- Move handling ----
  function isPromotionMove(from: string, to: string): boolean {
    if (!from || !to) return false;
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
    try {
      const move = game.move({ from, to, promotion: pieceChoice });
      if (move) {
        clearHint();
        setRedoStack([]); // Clear redo history on new move
        setFen(game.fen());
        setTurn(game.turn() === "w" ? "White" : "Black");
        setSelectedSquare(null);
        saveMatchIfFinished();
      }
    } catch (err) {
      console.warn("Promotion move failed:", err);
    } finally {
      setPendingPromotion(null);
    }
  }

  function handleCancelPromotion() {
    setPendingPromotion(null);
    setSelectedSquare(null);
  }

  function onPieceDrop({
    sourceSquare,
    targetSquare,
  }: {
    piece: { isSparePiece: boolean; position: string; pieceType: string };
    sourceSquare: string;
    targetSquare: string | null;
  }): boolean {
    if (!targetSquare) return false;

    // Check if this move requires pawn promotion
    if (isPromotionMove(sourceSquare, targetSquare)) {
      if (settings.autoQueen) {
        try {
          const promoted = game.move({ from: sourceSquare, to: targetSquare, promotion: "q" });
          if (!promoted) return false;
          clearHint();
          setRedoStack([]);
          setFen(game.fen());
          setTurn(game.turn() === "w" ? "White" : "Black");
          setSelectedSquare(null);
          saveMatchIfFinished();
          return true;
        } catch {
          return false;
        }
      }
      setPendingPromotion({
        from: sourceSquare as Square,
        to: targetSquare as Square,
        color: game.turn(),
      });
      return false; // react-chessboard will wait for piece selection
    }

    try {
      const move = game.move({ from: sourceSquare, to: targetSquare });
      if (move === null) return false;
      clearHint();
      setRedoStack([]); // Clear redo history on new move
      setFen(game.fen());
      setTurn(game.turn() === "w" ? "White" : "Black");
      setSelectedSquare(null);
      saveMatchIfFinished();
      return true;
    } catch {
      return false;
    }
  }

  function onSquareClick({ square }: { square: string }) {
    const clickedSquare = square as Square;

    if (selectedSquare) {
      // Check if this move requires pawn promotion
      if (isPromotionMove(selectedSquare, clickedSquare)) {
        if (settings.autoQueen) {
          try {
            const promoted = game.move({ from: selectedSquare, to: clickedSquare, promotion: "q" });
            if (promoted) {
              clearHint();
              setRedoStack([]);
              setFen(game.fen());
              setTurn(game.turn() === "w" ? "White" : "Black");
              setSelectedSquare(null);
              saveMatchIfFinished();
              return;
            }
          } catch {
            // Fall through if invalid
          }
        } else {
          setPendingPromotion({
            from: selectedSquare,
            to: clickedSquare,
            color: game.turn(),
          });
          return;
        }
      }

      try {
        const move = game.move({ from: selectedSquare, to: clickedSquare });
        if (move) {
          clearHint();
          setRedoStack([]); // Clear redo history on new move
          setFen(game.fen());
          setTurn(game.turn() === "w" ? "White" : "Black");
          setSelectedSquare(null);
          saveMatchIfFinished();
          return;
        }
      } catch {
        // Not a legal destination — fall through to piece selection below
      }
    }

    const piece = game.get(clickedSquare);
    if (piece && piece.color === game.turn()) {
      setSelectedSquare(clickedSquare);
    } else {
      setSelectedSquare(null);
    }
  }

  const result = getResult();
  const isCheck = game.inCheck() && !result;
  const moves = useMemo(() => {
    void fen;
    return game.history();
  }, [fen, game]);

  // ---- Shared board renderer ----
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

  const undoDisabled = moves.length === 0 || !!result || !canUndoByRule;
  const redoDisabled =
    redoStack.length === 0 || !!result || settings.undo.mode === "off";
  const hintDisabled = !!result || !!pendingPromotion || isHintLoading || !canHintByRule;
  const undoLabel = formatAssistLabel("Undo", settings.undo, undosUsed[undoTargetSide]);
  const hintLabel = isHintLoading
    ? "Thinking…"
    : formatAssistLabel("Hint", settings.hints, hintsUsed[turnSide]);

  const renderBoard = (wrapperStyle?: React.CSSProperties) => (
    <MemoizedChessboard
      boardId="custom-board"
      position={fen}
      orientation={loggedInPlayerColor}
      squareStyles={customSquareStyles}
      animationDurationInMs={200}
      wrapperStyle={wrapperStyle}
      containerRef={containerRef}
      onPieceDrop={onPieceDrop}
      onSquareClick={onSquareClick}
    />
  );

  // Compact read-only Rules chip & modal sheet
  const renderRulesChip = () => (
    <button
      type="button"
      onClick={() => setShowRulesSheet(true)}
      aria-label="View active match rules"
      className="min-h-[44px] sm:min-h-[36px] px-3 py-1.5 rounded-xl bg-[#181008] border border-amber-900/50 hover:border-amber-400 text-xs font-bold text-amber-200 flex items-center justify-between gap-2 w-full transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 focus-visible:outline-offset-2"
    >
      <span className="flex items-center gap-1.5 truncate">
        <Lock className="w-3 h-3 text-amber-400 shrink-0" />
        <span className="truncate">
          Rules · W H:{formatQuotaSummary(settings.hints, hintsUsed.white)} U:
          {formatQuotaSummary(settings.undo, undosUsed.white)} · B H:
          {formatQuotaSummary(settings.hints, hintsUsed.black)} U:
          {formatQuotaSummary(settings.undo, undosUsed.black)}
        </span>
      </span>
      <span className="text-[11px] font-black text-amber-300 shrink-0">View</span>
    </button>
  );

  const renderRulesSheet = () => (
    <ReadOnlyRulesSheet
      isOpen={showRulesSheet}
      mode="local"
      settings={settings}
      subtitle={`${playerOne} (${loggedInPlayerColor === "white" ? "White" : "Black"}) vs ${playerTwo}`}
      hintsSummary={`W ${formatQuotaSummary(settings.hints, hintsUsed.white)} · B ${formatQuotaSummary(settings.hints, hintsUsed.black)}`}
      undoSummary={`W ${formatQuotaSummary(settings.undo, undosUsed.white)} · B ${formatQuotaSummary(settings.undo, undosUsed.black)}`}
      onClose={() => setShowRulesSheet(false)}
    />
  );

  // Draw Offer Confirmation Modal
  const renderDrawOfferModal = () => {
    if (!drawOffer) return null;
    const offeringPlayer = drawOffer === "White" ? playerOne : playerTwo;
    return (
      <div
        className="fixed inset-x-4 top-20 sm:top-24 max-w-sm mx-auto z-50 camp-card-canvas p-4 text-center animate-in zoom-in-95 duration-150"
        style={{
          boxShadow:
            "0 12px 36px rgba(0,0,0,0.6), inset -3px -3px 8px rgba(0,0,0,0.1), inset 3px 3px 8px rgba(255,255,255,0.7)",
        }}
      >
        <div className="text-2xl mb-1">🤝</div>
        <h4 className="text-base font-black text-gray-900 mb-1">Draw Offered</h4>
        <p className="text-xs text-gray-600 mb-3 font-medium">
          <strong>{offeringPlayer}</strong> ({drawOffer}) offers a mutual draw. Do you accept?
        </p>
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleAcceptDraw}
            className="camp-btn camp-btn-yellow text-xs py-1.5 px-4 font-black shadow-[1px_1px_0px_#000]"
          >
            Accept Draw
          </button>
          <button
            type="button"
            onClick={handleDeclineDraw}
            className="camp-btn camp-btn-slate text-xs py-1.5 px-4 font-black shadow-[1px_1px_0px_#000]"
          >
            Decline
          </button>
        </div>
      </div>
    );
  };

  // Promotion Selection Modal
  const renderPromotionModal = () => (
    <PromotionModal
      isOpen={!!pendingPromotion}
      color={pendingPromotion?.color || "w"}
      fromSquare={pendingPromotion?.from || ""}
      toSquare={pendingPromotion?.to || ""}
      onSelectPiece={handleSelectPromotionPiece}
      onCancel={handleCancelPromotion}
    />
  );

  // =========================================================================
  // 1. MOBILE FULLSCREEN VIEW
  // =========================================================================
  if (isFullscreen && isMobile) {
    return (
      <div
        ref={gameWrapperRef}
        className={MOBILE_FULLSCREEN_WRAPPER_CLASS}
        style={MOBILE_FULLSCREEN_WRAPPER_STYLE}
      >
        <MobileFullscreenArena
          turnLabel={turn}
          turnTone={turn === "White" ? "white" : "black"}
          isCheck={isCheck}
          onExitFullscreen={toggleFullscreen}
          topPlayer={
            <PlayerCard
              color={loggedInPlayerColor === "white" ? "black" : "white"}
              name={playerTwo}
              isTurn={turn === (loggedInPlayerColor === "white" ? "Black" : "White")}
              isCompact
              inputId="opponent-mobile-fs"
            />
          }
          board={renderBoard(MOBILE_FS_BOARD_STYLE)}
          bottomPlayer={
            <PlayerCard
              color={loggedInPlayerColor}
              name={playerOne}
              isTurn={turn === (loggedInPlayerColor === "white" ? "White" : "Black")}
              isCompact
              isYou
              inputId="you-mobile-fs"
            />
          }
          primaryActions={[
            {
              key: "undo",
              label: undoLabel,
              icon: <Undo2 className="w-3.5 h-3.5" />,
              onClick: handleUndo,
              disabled: undoDisabled,
              title: "Undo move",
            },
            {
              key: "hint",
              label: hintLabel,
              icon: <Lightbulb className="w-3.5 h-3.5 text-amber-300" />,
              onClick: handleHint,
              disabled: hintDisabled,
              title: "Get engine hint",
            },
          ]}
          menuActions={[
            {
              key: "moves",
              label: `Moves (${moves.length})`,
              icon: <History className="w-3.5 h-3.5" />,
              onClick: () => setShowMobileHistory((prev) => !prev),
              title: "View moves",
            },
            {
              key: "redo",
              label: "Redo",
              icon: <Redo2 className="w-3.5 h-3.5" />,
              onClick: handleRedo,
              disabled: redoDisabled,
              title: "Redo move",
            },
            {
              key: "draw",
              label: "Offer Draw",
              icon: <span>🤝</span>,
              onClick: handleOfferDraw,
              disabled: !gameHasStarted || !!result,
              title: "Offer mutual draw",
            },
            {
              key: "new",
              label: confirmReset ? "Confirm Reset?" : "New Game",
              icon: <span>↺</span>,
              onClick: handleNewGame,
              tone: confirmReset ? "danger" : "yellow",
              keepMenuOpen: gameHasStarted && !result && !confirmReset,
              title: "Start a new game",
            },
            {
              key: "exit",
              label: confirmExit ? "Confirm Exit?" : "Exit Game",
              icon: <LogOut className="w-3.5 h-3.5" />,
              onClick: handleExitGame,
              tone: confirmExit ? "danger" : "default",
              keepMenuOpen: gameHasStarted && !result && !confirmExit,
              title: "Exit game",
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
          {renderDrawOfferModal()}
          {renderPromotionModal()}

          {showMobileHistory && (
            <MoveHistory
              moves={moves}
              isMobileDrawer
              onCloseDrawer={() => setShowMobileHistory(false)}
            />
          )}

          <GameResultCard
            result={result}
            reason={manualReason}
            session={session}
            saveStatus={saveStatus}
            isAssisted={isAssisted}
            onPlayAgain={onReturnToSetup ?? resetGame}
            onRematch={onRematch}
            onExit={handleExitGame}
            ratingChange={ratingChange}
            isOverlay
          />
          {renderRulesSheet()}
        </MobileFullscreenArena>
      </div>
    );
  }

  // =========================================================================
  // 2. DESKTOP FULLSCREEN ARENA
  // =========================================================================
  if (isFullscreen && !isMobile) {
    return (
      <div
        ref={gameWrapperRef}
        className="fixed inset-0 z-[100] bg-[#191007] p-4 sm:p-6 lg:p-8 flex flex-row items-center justify-center gap-8 lg:gap-10 overflow-y-auto w-full min-h-screen"
        style={{
          backgroundImage:
            "radial-gradient(circle at center, rgba(67, 52, 30, 0.4) 0%, rgba(20, 12, 5, 0.98) 100%)",
        }}
      >
        {/* Left: Massive Board */}
        <div className="flex flex-col items-center gap-3">
          <PlayerCard
            color={loggedInPlayerColor === "white" ? "black" : "white"}
            name={playerTwo}
            onNameChange={setPlayerTwo}
            isTurn={turn === (loggedInPlayerColor === "white" ? "Black" : "White")}
            inputId="opponent-fs"
            className="max-w-[min(90vh,calc(100vw-420px),820px)]"
          />

          {renderBoard(DESKTOP_FS_BOARD_STYLE)}

          <PlayerCard
            color={loggedInPlayerColor}
            name={playerOne}
            onNameChange={setPlayerOne}
            isTurn={turn === (loggedInPlayerColor === "white" ? "White" : "Black")}
            isYou
            inputId="you-fs"
            className="max-w-[min(90vh,calc(100vw-420px),820px)]"
          />
        </div>

        {/* Right: Side Dashboard */}
        <div className="w-84 lg:w-96 flex flex-col gap-4 shrink-0 max-h-[92vh] justify-between">
          {/* Status & Exit */}
          <div className="rounded-2xl p-4 bg-[#261a0e]/95 border border-[#48331d]/60 flex flex-col gap-3"
            style={{
              boxShadow: "4px 4px 14px rgba(24,14,5,0.4), inset -3px -3px 8px rgba(24,14,5,0.3), inset 3px 3px 8px rgba(255,215,130,0.06)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-black uppercase tracking-wider text-amber-200/60">
                  Theater Arena
                </span>
                <span className={`camp-badge text-[10px] px-2 py-0.5 ${MODE_BADGE_META[gameMode].badgeClass}`}>
                  {MODE_BADGE_META[gameMode].icon} {MODE_BADGE_META[gameMode].label}
                </span>
              </div>
              <button
                type="button"
                onClick={toggleFullscreen}
                title="Exit Fullscreen (Esc)"
                className="camp-btn camp-btn-white text-xs py-1 px-3 font-black flex items-center gap-1.5 text-stone-950 hover:scale-105 active:scale-95 transition-all"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                <span>Exit Arena</span>
              </button>
            </div>

            {/* Turn Banner */}
            <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#181008] border border-amber-950">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center text-base font-black ${
                    turn === "White"
                      ? "bg-amber-300 text-amber-950"
                      : "bg-[#100a05] text-amber-100 border border-amber-900/50"
                  }`}
                >
                  {turn === "White" ? "♙" : "♟"}
                </div>
                <div>
                  <div className="text-sm font-black text-amber-100">
                    {turn}&apos;s Turn
                  </div>
                  <div className="text-[11px] font-medium text-amber-300/70">
                    {turn === "White" ? playerOne : playerTwo} to move
                  </div>
                </div>
              </div>

              {isCheck && (
                <span className="camp-badge camp-badge-red text-xs px-2.5 py-1 animate-bounce">
                  ⚠️ Check!
                </span>
              )}
            </div>

            <div className="pt-1 border-t border-amber-950/60">{renderRulesChip()}</div>
          </div>

          {/* Move Notation Log */}
          <MoveHistory moves={moves} className="flex-1 min-h-[220px]" />

          {/* Action Buttons Panel */}
          <div
            className="rounded-2xl p-3.5 bg-[#261a0e]/95 border border-[#48331d]/60 flex flex-col gap-2.5"
            style={{
              boxShadow: "4px 4px 14px rgba(24,14,5,0.4), inset -3px -3px 8px rgba(24,14,5,0.3), inset 3px 3px 8px rgba(255,215,130,0.06)",
            }}
          >
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={moves.length === 0 || !!result}
                className="camp-btn camp-btn-slate text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Undo last move"
              >
                <Undo2 className="w-3.5 h-3.5" />
                <span>Undo Move</span>
              </button>

              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0 || !!result}
                className="camp-btn camp-btn-slate text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Redo move"
              >
                <Redo2 className="w-3.5 h-3.5" />
                <span>Redo Move</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleOfferDraw}
                disabled={!gameHasStarted || !!result}
                className="camp-btn camp-btn-slate text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Offer mutual draw"
              >
                <span>🤝</span>
                <span>Offer Draw</span>
              </button>

              <button
                type="button"
                onClick={handleExitGame}
                className={`camp-btn text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 transition-all ${
                  confirmExit ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-slate"
                }`}
                title="Exit game to modes"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{confirmExit ? "Confirm Exit?" : "Exit Game"}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleNewGame}
              className={`camp-btn w-full text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 transition-all ${
                confirmReset ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-yellow"
              }`}
            >
              <span>↺</span>
              <span>{confirmReset ? "Reset?" : "New Game"}</span>
            </button>
          </div>

          <GameResultCard
            result={result}
            reason={manualReason}
            session={session}
            saveStatus={saveStatus}
            onPlayAgain={resetGame}
            onExit={handleExitGame}
            ratingChange={ratingChange}
          />
        </div>

        {renderDrawOfferModal()}
        {renderPromotionModal()}
        {renderRulesSheet()}
      </div>
    );
  }

  // =========================================================================
  // 3. RESPONSIVE PLAY ARENA (Desktop 2-Column + Mobile Single-Column)
  // =========================================================================
  return (
    <div
      ref={gameWrapperRef}
      className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 lg:gap-8 transition-all"
    >
      {/* LEFT COLUMN: Chess Board Arena */}
      <div className="flex flex-col items-center gap-2.5 w-full max-w-[min(98vw,560px)] shrink-0">
        {/* Opponent Card */}
        <PlayerCard
          color={loggedInPlayerColor === "white" ? "black" : "white"}
          name={playerTwo}
          onNameChange={setPlayerTwo}
          isTurn={turn === (loggedInPlayerColor === "white" ? "Black" : "White")}
          inputId="opponent"
        />

        {/* Board Tray */}
        {renderBoard(DEFAULT_BOARD_STYLE)}

        {/* Player (You) Card */}
        <PlayerCard
          color={loggedInPlayerColor}
          name={playerOne}
          onNameChange={setPlayerOne}
          isTurn={turn === (loggedInPlayerColor === "white" ? "White" : "Black")}
          isYou
          inputId="you"
        />

        {/* Mobile-Only Controls Bar (hidden on desktop lg) */}
        <div className="w-full lg:hidden flex flex-col gap-2.5 pt-1">
          {/* Turn status + Check + Moves drawer trigger */}
          <div className="w-full flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`camp-badge text-xs px-3 py-1 ${
                  turn === "White" ? "camp-badge-yellow" : "camp-badge-slate"
                }`}
              >
                ♟ {turn} to move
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

          {/* Compact Read-Only Rules Chip on Mobile */}
          {renderRulesChip()}

          {hintError && (
            <div className="text-xs font-bold text-rose-300 px-2">{hintError}</div>
          )}

          {/* Mobile Buttons Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleUndo}
              disabled={undoDisabled}
              className="camp-btn camp-btn-slate text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
              title="Undo last move"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>{undoLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleRedo}
              disabled={redoDisabled}
              className="camp-btn camp-btn-slate text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
              title="Redo move"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span>Redo</span>
            </button>

            <button
              type="button"
              onClick={handleHint}
              disabled={hintDisabled}
              className="camp-btn camp-btn-slate text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
              title="Ask Stockfish for a hint"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-300" />
              <span>{hintLabel}</span>
            </button>

            <button
              type="button"
              onClick={handleOfferDraw}
              disabled={!gameHasStarted || !!result}
              className="camp-btn camp-btn-slate text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
              title="Offer mutual draw"
            >
              <span>🤝</span>
              <span>Draw</span>
            </button>

            <button
              type="button"
              onClick={handleExitGame}
              className={`camp-btn text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 transition-all ${
                confirmExit ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-slate"
              }`}
              title="Exit game to modes"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{confirmExit ? "Confirm?" : "Exit"}</span>
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="camp-btn camp-btn-white text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 text-stone-900"
              title="Full Arena View"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Fullscreen</span>
            </button>

            <button
              type="button"
              onClick={handleNewGame}
              className={`camp-btn text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 ${
                confirmReset ? "camp-btn-red bg-rose-500 text-white animate-pulse" : "camp-btn-yellow"
              }`}
            >
              <span>↺</span>
              <span>{confirmReset ? "Reset?" : "New Game"}</span>
            </button>
          </div>
        </div>

        {/* Mobile Drawer */}
        {showMobileHistory && (
          <MoveHistory
            moves={moves}
            isMobileDrawer
            onCloseDrawer={() => setShowMobileHistory(false)}
          />
        )}
      </div>

      {/* RIGHT COLUMN: Desktop Game Dashboard & Console (Visible on lg and up) */}
      <div className="hidden lg:flex flex-col gap-3.5 w-80 xl:w-96 shrink-0">
        {/* 1. Turn & Match Status Card */}
        <div
          className="rounded-2xl p-4 bg-[#261a0e]/95 border border-[#48331d]/60 flex flex-col gap-3"
          style={{
            boxShadow:
              "4px 4px 14px rgba(24,14,5,0.4), inset -3px -3px 8px rgba(24,14,5,0.3), inset 3px 3px 8px rgba(255,215,130,0.06)",
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-200/60">
              Match Console
            </span>
            <span className={`camp-badge text-[10px] px-2 py-0.5 ${MODE_BADGE_META[gameMode].badgeClass}`}>
              {MODE_BADGE_META[gameMode].icon} {MODE_BADGE_META[gameMode].label}
            </span>
          </div>

          {/* Active Turn Banner */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#181008] border border-amber-950">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-base font-black ${
                  turn === "White"
                    ? "bg-amber-300 text-amber-950"
                    : "bg-[#100a05] text-amber-100 border border-amber-900/50"
                }`}
                style={{
                  boxShadow:
                    turn === "White"
                      ? "2px 2px 6px rgba(0,0,0,0.3), inset -2px -2px 4px rgba(180,120,30,0.3), inset 2px 2px 4px rgba(255,255,255,0.7)"
                      : "2px 2px 6px rgba(0,0,0,0.4), inset -2px -2px 4px rgba(0,0,0,0.5), inset 2px 2px 4px rgba(255,210,130,0.15)",
                }}
              >
                {turn === "White" ? "♙" : "♟"}
              </div>
              <div>
                <div className="text-sm font-black text-amber-100">
                  {turn}&apos;s Turn
                </div>
                <div className="text-[11px] font-medium text-amber-300/70">
                  {turn === "White" ? playerOne : playerTwo} to move
                </div>
              </div>
            </div>

            {isCheck && (
              <span className="camp-badge camp-badge-red text-xs px-2.5 py-1 animate-bounce">
                ⚠️ Check!
              </span>
            )}
          </div>

          {renderRulesChip()}
          {hintMove && (
            <div className="text-[11px] font-bold text-emerald-300 px-1">
              {settings.hintReveal === "piece"
                ? `Hint: move piece on ${hintMove.from}`
                : `Hint: ${hintMove.from} → ${hintMove.to}`}
            </div>
          )}
          {hintError && (
            <p className="text-[11px] font-bold text-rose-300 px-1">{hintError}</p>
          )}
        </div>

        {/* 2. Live Move History Notation Log */}
        <MoveHistory moves={moves} className="min-h-[220px] max-h-[300px]" />

        {/* 3. Game Control Actions Panel */}
        <div
          className="rounded-2xl p-4 bg-[#261a0e]/95 border border-[#48331d]/60 flex flex-col gap-3"
          style={{
            boxShadow:
              "4px 4px 14px rgba(24,14,5,0.4), inset -3px -3px 8px rgba(24,14,5,0.3), inset 3px 3px 8px rgba(255,215,130,0.06)",
          }}
        >
          <div className="text-[11px] font-black uppercase tracking-wider text-amber-200/60 px-0.5">
            Actions
          </div>

          <div className="flex flex-col gap-2">
            {/* Row 1: Undo, Redo, Hint */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoDisabled}
                className="camp-btn camp-btn-slate text-xs py-2.5 px-2 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Undo last move"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{undoLabel}</span>
              </button>

              <button
                type="button"
                onClick={handleRedo}
                disabled={redoDisabled}
                className="camp-btn camp-btn-slate text-xs py-2.5 px-2 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Redo move"
              >
                <Redo2 className="w-3.5 h-3.5 shrink-0" />
                <span>Redo</span>
              </button>

              <button
                type="button"
                onClick={handleHint}
                disabled={hintDisabled}
                className="camp-btn camp-btn-slate text-xs py-2.5 px-2 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Get Stockfish hint"
              >
                <Lightbulb className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">{hintLabel}</span>
              </button>
            </div>

            {/* Row 2: Draw and Resign */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleOfferDraw}
                disabled={!gameHasStarted || !!result}
                className="camp-btn camp-btn-slate text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 disabled:opacity-40"
                title="Offer a mutual draw to opponent"
              >
                <span>🤝</span>
                <span>Offer Draw</span>
              </button>

              <button
                type="button"
                onClick={handleExitGame}
                className={`camp-btn text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 transition-all ${
                  confirmExit
                    ? "camp-btn-red bg-rose-500 text-white animate-pulse"
                    : "camp-btn-slate"
                }`}
                title="Exit game to modes"
              >
                <LogOut className="w-4 h-4" />
                <span>{confirmExit ? "Confirm Exit?" : "Exit Game"}</span>
              </button>
            </div>

            {/* Row 3: Fullscreen and New Game */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={toggleFullscreen}
                className="camp-btn camp-btn-white text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 text-stone-900"
                title="Play in Theater Fullscreen Arena"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Fullscreen</span>
              </button>

              <button
                type="button"
                onClick={handleNewGame}
                className={`camp-btn text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 transition-all ${
                  confirmReset
                    ? "camp-btn-red bg-rose-500 text-white animate-pulse"
                    : "camp-btn-yellow"
                }`}
              >
                <span>↺</span>
                <span>{confirmReset ? "Reset Board?" : "New Game"}</span>
              </button>
            </div>
          </div>
        </div>

        {/* 4. Match Outcome Result Card (Desktop) */}
        <GameResultCard
          result={result}
          reason={manualReason}
          session={session}
          saveStatus={saveStatus}
          isAssisted={isAssisted}
          onPlayAgain={onReturnToSetup ?? resetGame}
          onRematch={onRematch}
          onExit={handleExitGame}
          ratingChange={ratingChange}
        />
      </div>

      {/* Draw Offer & Rules Modals */}
      {renderDrawOfferModal()}
      {renderPromotionModal()}
      {renderRulesSheet()}

      {/* Game Result Card on Mobile (< lg) */}
      <div className="w-full max-w-[min(98vw,560px)] lg:hidden">
        <GameResultCard
          result={result}
          reason={manualReason}
          session={session}
          saveStatus={saveStatus}
          isAssisted={isAssisted}
          onPlayAgain={onReturnToSetup ?? resetGame}
          onRematch={onRematch}
          onExit={handleExitGame}
          ratingChange={ratingChange}
        />
      </div>
    </div>
  );
}