"use client";

import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { Chess, Square } from "chess.js";
import { authClient } from "@/lib/auth-client";
import { useRouter } from "next/navigation";
import { Bot, Bug, FlipVertical2, Maximize2, History, Undo2, Redo2, LogOut, Lightbulb, Lock, Palette, Handshake, RotateCcw, Swords, Users, type LucideIcon } from "lucide-react";
import { useReportProblem } from "./report/ReportProblemProvider";
import { useSound } from "./audio/AudioProvider";
import { useTheme } from "./themes/ThemeProvider";
import { OverlayDialog } from "./ui/OverlayPortal";

import { buildSquareStyles } from "./chess/board-styles";
import { PlayerCard } from "./chess/PlayerCard";
import { LocalFocusStrip } from "./chess/LocalFocusStrip";
import { SideCapturedPieces } from "./chess/CapturedPieces";
import { OpeningChip } from "./chess/OpeningChip";
import { useOpening } from "./chess/useOpening";
import { computeCaptureSummary } from "@/lib/captured";
import { deriveClientReasonCode, formatSanMovetext, type ResultReasonCode } from "@/lib/match-records";
import { MoveHistory } from "./chess/MoveHistory";
import { GameResultCard } from "./chess/GameResultCard";
import { GameResultModal } from "./chess/GameResultModal";
import { PromotionModal, PromotionPiece } from "./chess/PromotionModal";
import { MemoizedChessboard } from "./chess/MemoizedChessboard";
import { findCheckedKingSquare } from "@/lib/crystal";
import {
  FOCUS_WRAPPER_CLASS,
  FOCUS_WRAPPER_STYLE,
  FocusLayout,
  type FocusActionItem,
} from "./chess/FocusLayout";
import { useFocusMode } from "./chess/useFocusMode";
import { ReadOnlyRulesSheet } from "./chess/ReadOnlyRulesSheet";
import { useHintEngine } from "./chess/useHintEngine";
import { getActionAvailability } from "@/lib/action-availability";
import {
  DEFAULT_GAME_SETTINGS,
  formatAssistLabel,
  formatQuotaSummary,
  loadSettingsStore,
  remainingAssists,
  saveSettingsStore,
  type GameSettings,
} from "@/lib/game-settings";
import type { GameMode } from "@/app/play/page";

/** Badge metadata per game mode — scalable: add new modes here. */
const MODE_BADGE_META: Record<GameMode, { Icon: LucideIcon; label: string; badgeClass: string }> = {
  local: { Icon: Users, label: "Local", badgeClass: "camp-badge-teal" },
  bot:   { Icon: Bot, label: "Bot",   badgeClass: "camp-badge-orange" },
  friend:{ Icon: Swords, label: "Friend", badgeClass: "camp-badge-violet" },
};

const DEFAULT_BOARD_STYLE: React.CSSProperties = { maxWidth: "min(98vw, 560px)" };

const DynamicAnalysisView = dynamic(
  () => import("./chess/AnalysisView").then((m) => m.AnalysisView),
  { ssr: false },
);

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
  const ModeIcon = MODE_BADGE_META[gameMode].Icon;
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
  const [savedMatchId, setSavedMatchId] = useState<number | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [ratingChange, setRatingChange] = useState<{ before: number; after: number } | null>(null);
  const isRestoredRef = useRef(false);
  const { openReport } = useReportProblem();
  const { openThemePicker } = useTheme();
  const { playSound, playMoveSound } = useSound();

  const moves = useMemo(() => {
    void fen;
    return game.history();
  }, [fen, game]);
  const captureSummary = useMemo(() => {
    void fen;
    return computeCaptureSummary(fen, game.history({ verbose: true }));
  }, [fen, game]);
  const hasCapturedRow =
    captureSummary.whiteCaptured.length > 0 ||
    captureSummary.blackCaptured.length > 0 ||
    captureSummary.materialDiff !== 0;
  const opening = useOpening(fen, moves);

  // Responsive & Focus mode states
  const {
    wrapperRef: gameWrapperRef,
    isFocusMode,
    isMobile,
    isLandscape,
    boardSizePx,
    exitFocusMode,
    toggleFocusMode,
  } = useFocusMode({ hasCapturedRow, twoRowStrips: gameMode === "local" });
  const focusBoardStyle = useMemo<React.CSSProperties>(
    () => ({ width: `${boardSizePx}px`, maxWidth: "100%" }),
    [boardSizePx],
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [showAnalysisOverlay, setShowAnalysisOverlay] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [redoStack, setRedoStack] = useState<{ from: string; to: string; promotion?: string }[]>([]);

  // Draw and Exit states
  const [manualResult, setManualResult] = useState<"win" | "loss" | "draw" | null>(null);
  const [manualReason, setManualReason] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [drawOffer, setDrawOffer] = useState<"White" | "Black" | null>(null);
  const [drawOfferSecondsLeft, setDrawOfferSecondsLeft] = useState(10);
  const [gameSessionKey, setGameSessionKey] = useState(() => `local-${Date.now()}`);
  const [alreadyFinishedOnRestore, setAlreadyFinishedOnRestore] = useState(false);

  const settings = initialSettings ?? DEFAULT_GAME_SETTINGS;
  const [faceToFace, setFaceToFace] = useState<boolean>(() => {
    if (typeof initialSettings?.faceToFace === "boolean") {
      return initialSettings.faceToFace;
    }
    return Boolean(loadSettingsStore().lastUsed.faceToFace);
  });
  const [disabledFeedback, setDisabledFeedback] = useState<string | null>(null);
  const disabledFeedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (disabledFeedbackTimerRef.current) {
        clearTimeout(disabledFeedbackTimerRef.current);
      }
    };
  }, []);

  const showDisabledReason = useCallback((reason: string) => {
    setDisabledFeedback(reason);
    if (disabledFeedbackTimerRef.current) {
      clearTimeout(disabledFeedbackTimerRef.current);
    }
    disabledFeedbackTimerRef.current = setTimeout(() => {
      setDisabledFeedback(null);
    }, 2400);
  }, []);

  const toggleFaceToFace = useCallback(() => {
    setFaceToFace((prev) => {
      const next = !prev;
      const store = loadSettingsStore();
      saveSettingsStore({
        ...store,
        lastUsed: { ...store.lastUsed, faceToFace: next },
      });
      return next;
    });
  }, []);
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
          if (typeof data.savedMatchId === "number") setSavedMatchId(data.savedMatchId);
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
            game.isGameOver() ||
            data.manualResult === "win" ||
            data.manualResult === "loss" ||
            data.manualResult === "draw"
          ) {
            setAlreadyFinishedOnRestore(true);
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
          savedMatchId,
          manualResult,
          manualReason,
          hintsUsed,
          undosUsed,
        })
      );
    } catch (err) {
      console.error("Failed to persist game state:", err);
    }
  }, [fen, playerOne, playerTwo, loggedInPlayerColor, savedMatchId, manualResult, manualReason, hintsUsed, undosUsed, game]);

  // Sync Player 1 name when user logs in
  useEffect(() => {
    if (session?.user?.name) {
      const name = session.user.name;
      queueMicrotask(() => {
        setPlayerOne((prev) => (prev === "Player 1" || !prev ? name : prev));
      });
    }
  }, [session?.user?.name]);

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

  async function saveMatch(
    outcome?: "win" | "loss" | "draw",
    explicitReasonCode?: ResultReasonCode | null,
  ) {
    if (savedRef.current) return; // already saved this game
    const resultToSave = outcome || getResult();
    if (!resultToSave) return; // game not over yet
    if (!session) return; // guest — nothing to save

    const reasonCode =
      explicitReasonCode !== undefined
        ? explicitReasonCode
        : deriveClientReasonCode(game, { agreedDraw: manualResult === "draw" });
    const pgn = formatSanMovetext(game.history());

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
          pgn,
          reasonCode,
        }),
      });

      if (!res.ok) throw new Error("Failed to save match");

      const data = await res.json();
      // The game may have been reset or taken back while it was saving.
      if (!savedRef.current) return;
      setSavedMatchId(data.match?.id ?? null);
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
      void exitFocusMode();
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
    void exitFocusMode();
    resetGame();
    router.push("/modes");
  }

  function handleOfferDraw() {
    if (game.isGameOver() || manualResult) return;
    playSound("drawOffer");
    setDrawOffer(turn);
  }

  function handleAcceptDraw() {
    if (!drawOffer) return;
    const offeringPlayer = drawOffer === "White" ? playerOne : playerTwo;
    const acceptingPlayer = drawOffer === "White" ? playerTwo : playerOne;
    setDrawOffer(null);
    setManualResult("draw");
    setManualReason(`Draw agreed mutually between ${offeringPlayer} and ${acceptingPlayer}`);
    playSound("gameDraw");
    saveMatch("draw", "draw_agreement");
  }

  // Auto-cancel local draw offer after 10 seconds (cleans up on accept/decline/reset/unmount).
  useEffect(() => {
    if (!drawOffer) return;
    const startedAt = Date.now();
    queueMicrotask(() => setDrawOfferSecondsLeft(10));
    const tick = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((10_000 - (Date.now() - startedAt)) / 1000));
      setDrawOfferSecondsLeft(remaining);
    }, 500);
    const timeout = setTimeout(() => {
      setDrawOffer(null);
    }, 10_000);
    return () => {
      clearInterval(tick);
      clearTimeout(timeout);
    };
  }, [drawOffer]);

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
    setSavedMatchId(null);
    setSaveStatus("idle");
    setRatingChange(null);
    setConfirmReset(false);
    setManualResult(null);
    setManualReason(null);
    setAlreadyFinishedOnRestore(false);
    setGameSessionKey(`local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    setHintsUsed({ white: 0, black: 0 });
    setUndosUsed({ white: 0, black: 0 });
    clearHint();
    setConfirmExit(false);
    setDrawOffer(null);
    setPendingPromotion(null);
    setShowAnalysisOverlay(false);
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
  const isAssisted =
    hintsUsed.white + hintsUsed.black + undosUsed.white + undosUsed.black > 0;

  function handleUndo(requestSide: "white" | "black" = turnSide) {
    const avail = requestSide === "white" ? whiteAvailability : blackAvailability;
    if (!avail.undo.enabled) return;

    setPendingPromotion(null);
    clearHint();

    // U2: roll back 2 plies (opponent's reply + side's last move) to return to side's previous turn
    const replyMove = game.undo();
    const ownMove = game.undo();
    if (!replyMove || !ownMove) {
      if (replyMove) {
        try {
          game.move({
            from: replyMove.from,
            to: replyMove.to,
            promotion: replyMove.promotion,
          });
        } catch {
          // ignore
        }
      }
      return;
    }

    setUndosUsed((prev) => ({ ...prev, [requestSide]: prev[requestSide] + 1 }));
    playSound("takebackAccepted");
    setRedoStack((prev) => [
      ...prev,
      { from: replyMove.from, to: replyMove.to, promotion: replyMove.promotion },
      { from: ownMove.from, to: ownMove.to, promotion: ownMove.promotion },
    ]);
    setFen(game.fen());
    setTurn(game.turn() === "w" ? "White" : "Black");
    setSelectedSquare(null);
    savedRef.current = false;
    setSavedMatchId(null);
    setSaveStatus("idle");
    setManualResult(null);
    setManualReason(null);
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

  async function handleHint(requestSide: "white" | "black" = turnSide) {
    const avail = requestSide === "white" ? whiteAvailability : blackAvailability;
    if (!avail.hint.enabled) return;
    const move = await requestHint(game.fen());
    if (move) {
      playSound("hintUsed");
      setHintsUsed((prev) => ({ ...prev, [requestSide]: prev[requestSide] + 1 }));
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
        playMoveSound(move, game);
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
      if (move === null) {
        playSound("illegal");
        return false;
      }
      playMoveSound(move, game);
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
          playMoveSound(move, game);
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
  const checkedKingSquare = isCheck ? findCheckedKingSquare(game) : null;

  const whiteAvailability = getActionAvailability({
    mode: "local",
    side: "white",
    turn: turnSide,
    status: result ? "completed" : "in_progress",
    hintsLeft: remainingAssists(settings.hints, hintsUsed.white),
    takebacksLeft: remainingAssists(settings.undo, undosUsed.white),
    pendingPromotion: Boolean(pendingPromotion),
    isHintLoading,
    moves: moves.length,
    rules: {
      hintsAllowed: settings.hints.mode !== "off",
      undoAllowed: settings.undo.mode !== "off",
    },
  });
  const blackAvailability = getActionAvailability({
    mode: "local",
    side: "black",
    turn: turnSide,
    status: result ? "completed" : "in_progress",
    hintsLeft: remainingAssists(settings.hints, hintsUsed.black),
    takebacksLeft: remainingAssists(settings.undo, undosUsed.black),
    pendingPromotion: Boolean(pendingPromotion),
    isHintLoading,
    moves: moves.length,
    rules: {
      hintsAllowed: settings.hints.mode !== "off",
      undoAllowed: settings.undo.mode !== "off",
    },
  });
  const activeAvailability = turnSide === "white" ? whiteAvailability : blackAvailability;

  const opponentColor: "white" | "black" = loggedInPlayerColor === "white" ? "black" : "white";
  const inMemoryPgn = useMemo(() => formatSanMovetext(moves), [moves]);

  async function openAnalysisOverlay() {
    await exitFocusMode();
    setShowAnalysisOverlay(true);
  }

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

  const undoDisabled = !activeAvailability.undo.enabled;
  const redoDisabled =
    redoStack.length === 0 || !!result || settings.undo.mode === "off";
  const hintDisabled = !activeAvailability.hint.enabled;
  const undoLabel = formatAssistLabel("Undo", settings.undo, undosUsed[turnSide]);
  const hintLabel = isHintLoading
    ? "Thinking…"
    : formatAssistLabel("Hint", settings.hints, hintsUsed[turnSide]);

  const renderBoard = (wrapperStyle?: React.CSSProperties, fixedOrientation?: "white" | "black") => (
    <MemoizedChessboard
      boardId="custom-board"
      position={fen}
      orientation={fixedOrientation ?? loggedInPlayerColor}
      squareStyles={customSquareStyles}
      animationDurationInMs={200}
      wrapperStyle={wrapperStyle}
      containerRef={containerRef}
      checkedKingSquare={checkedKingSquare}
      checkTriggerKey={fen}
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
      className="camp-btn camp-btn-slate min-h-[44px] w-full !justify-between !px-3.5 !py-1.5 !text-xs"
    >
      <span className="flex items-center gap-1.5 truncate">
        <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
        <span className="truncate">
          Rules · W H:{formatQuotaSummary(settings.hints, hintsUsed.white)} U:
          {formatQuotaSummary(settings.undo, undosUsed.white)} · B H:
          {formatQuotaSummary(settings.hints, hintsUsed.black)} U:
          {formatQuotaSummary(settings.undo, undosUsed.black)}
        </span>
      </span>
      <span className="shrink-0 underline underline-offset-4">View</span>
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
      <OverlayDialog
        isOpen
        role="alertdialog"
        onClose={handleDeclineDraw}
        ariaLabel="Draw Offered"
        layoutClassName="open:flex items-center justify-center bg-[var(--surface-backdrop)] p-4"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-sm camp-card-canvas p-4 text-center animate-in zoom-in-95 duration-150 motion-reduce:animate-none"
          style={{
            boxShadow:
              "0 12px 36px rgba(0,0,0,0.6), inset -3px -3px 8px rgba(0,0,0,0.1), inset 3px 3px 8px rgba(255,255,255,0.7)",
          }}
        >
          <Handshake className="mx-auto mb-1 h-7 w-7" aria-hidden="true" />
          <h4 className="text-base font-black text-gray-900 mb-1">Draw Offered</h4>
          <p className="text-xs text-gray-600 mb-3 font-medium">
            <strong>{offeringPlayer}</strong> ({drawOffer}) offers a mutual draw. Do you accept?{" "}
            <span className="font-bold tabular-nums">({drawOfferSecondsLeft}s)</span>
          </p>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={handleAcceptDraw}
              className="camp-btn camp-btn-yellow min-h-[44px] text-xs py-1.5 px-4 font-black shadow-[1px_1px_0px_rgba(var(--shadow-hue),0.75)]"
            >
              Accept Draw
            </button>
            <button
              type="button"
              onClick={handleDeclineDraw}
              className="camp-btn camp-btn-slate min-h-[44px] text-xs py-1.5 px-4 font-black shadow-[1px_1px_0px_rgba(var(--shadow-hue),0.75)]"
            >
              Decline
            </button>
          </div>
        </div>
      </OverlayDialog>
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
  // 1. SHARED FOCUS MODE (Mobile Portrait / Landscape + Desktop Vignette)
  // =========================================================================
  const localWinnerColor: "white" | "black" | null =
    result && result !== "draw" && game.isCheckmate()
      ? game.turn() === "w"
        ? "black"
        : "white"
      : null;
  const localReasonForModal =
    manualResult === "draw"
      ? "draw_agreement"
      : deriveClientReasonCode(game) ?? manualReason;

  const renderGameResultModal = () => (
    <GameResultModal
      mode="local"
      outcome={result}
      winnerColor={localWinnerColor}
      reason={localReasonForModal}
      game={game}
      gameKey={gameSessionKey}
      alreadyFinishedOnMount={alreadyFinishedOnRestore}
      playEndSound={false}
      saveStatus={saveStatus}
      ratingChange={ratingChange}
      isSignedIn={Boolean(session?.user)}
      isAssisted={isAssisted}
      onRematch={onRematch}
      onPrimaryAction={onReturnToSetup ?? resetGame}
      onAnalyze={moves.length > 0 ? () => void openAnalysisOverlay() : undefined}
      onExit={handleExitGame}
    />
  );

  if (isFocusMode) {
    const focusToolbarActions: FocusActionItem[] = [];

    const focusMenuActions: FocusActionItem[] = [
      {
        key: "faceToFace",
        label: `Face-to-face: ${faceToFace ? "On" : "Off"}`,
        icon: <FlipVertical2 className="w-3.5 h-3.5 text-amber-300" />,
        onClick: toggleFaceToFace,
        tone: faceToFace ? "yellow" : "default",
      },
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
        onClick: () => openReport({ mode: "local" }),
      },
      {
        key: "redo",
        label: "Redo",
        icon: <Redo2 className="w-3.5 h-3.5" />,
        onClick: handleRedo,
        disabled: redoDisabled,
        tooltip: "Redo move",
      },
      {
        key: "draw",
        label: "Offer Draw",
        icon: <Handshake className="w-4 h-4" aria-hidden="true" />,
        onClick: handleOfferDraw,
        disabled: !gameHasStarted || !!result,
      },
      {
        key: "new",
        label: confirmReset ? "Confirm Reset?" : "New Game",
        icon: <RotateCcw className="w-4 h-4" aria-hidden="true" />,
        onClick: handleNewGame,
        tone: confirmReset ? "danger" : "yellow",
        keepMenuOpen: gameHasStarted && !result && !confirmReset,
      },
      {
        key: "exit",
        label: confirmExit ? "Confirm Exit?" : "Exit Game",
        icon: <LogOut className="w-3.5 h-3.5" />,
        onClick: handleExitGame,
        tone: confirmExit ? "danger" : "default",
        keepMenuOpen: gameHasStarted && !result && !confirmExit,
      },
    ];

    const renderTopBlackStrip = () => (
      <LocalFocusStrip
        side="black"
        name={playerTwo}
        isTurn={turn === "Black"}
        actionRowPosition="above"
        rotate180={faceToFace}
        capturedSlot={<SideCapturedPieces summary={captureSummary} side="black" compact={isMobile} />}
        availability={blackAvailability}
        undosLeft={remainingAssists(settings.undo, undosUsed.black)}
        hintsLeft={remainingAssists(settings.hints, hintsUsed.black)}
        movesCount={moves.length}
        isHintLoading={isHintLoading}
        onUndo={() => handleUndo("black")}
        onHint={() => void handleHint("black")}
        onMoves={() => setShowMobileHistory((prev) => !prev)}
        onDisabledReason={showDisabledReason}
        inputId="opponent-mobile-fs"
      />
    );

    const renderBottomWhiteStrip = (moreTrigger?: React.ReactNode) => (
      <LocalFocusStrip
        side="white"
        name={playerOne}
        isYou
        isTurn={turn === "White"}
        actionRowPosition="below"
        capturedSlot={<SideCapturedPieces summary={captureSummary} side="white" compact={isMobile} />}
        availability={whiteAvailability}
        undosLeft={remainingAssists(settings.undo, undosUsed.white)}
        hintsLeft={remainingAssists(settings.hints, hintsUsed.white)}
        movesCount={moves.length}
        isHintLoading={isHintLoading}
        onUndo={() => handleUndo("white")}
        onHint={() => void handleHint("white")}
        onMoves={() => setShowMobileHistory((prev) => !prev)}
        onDisabledReason={showDisabledReason}
        moreButton={moreTrigger}
        inputId="you-mobile-fs"
      />
    );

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
          isGameOver={Boolean(result)}
          isCheck={isCheck}
          hasEssentialOverlay={Boolean(
            drawOffer || pendingPromotion || showRulesSheet || showMobileHistory || result,
          )}
          statusChip={
            disabledFeedback ? (
              <span
                role="status"
                aria-live="polite"
                className="camp-badge camp-badge-orange !text-[11px] !px-2.5 !py-0.5 whitespace-nowrap"
              >
                {disabledFeedback}
              </span>
            ) : undefined
          }
          topPlayer={renderTopBlackStrip()}
          board={renderBoard(focusBoardStyle, "white")}
          bottomPlayer={renderBottomWhiteStrip()}
          renderMobileBottomStrip={(moreTrigger) => renderBottomWhiteStrip(moreTrigger)}
          toolbarActions={focusToolbarActions}
          menuActions={focusMenuActions}
          drawerOpen={showMobileHistory}
          onToggleDrawer={() => setShowMobileHistory((prev) => !prev)}
          onShortcutHint={() => {
            if (!hintDisabled) void handleHint(turnSide);
          }}
          onShortcutUndo={() => {
            if (!undoDisabled) handleUndo(turnSide);
          }}
          drawer={
            <MoveHistory
              moves={moves}
              isMobileDrawer
              asBottomSheet={isMobile && !isLandscape}
              openingSlot={<OpeningChip opening={opening} dark />}
              onCloseDrawer={() => setShowMobileHistory(false)}
            />
          }
          overlays={
            <>
              {renderDrawOfferModal()}
              {renderPromotionModal()}
              {renderGameResultModal()}
              {renderRulesSheet()}
              {showAnalysisOverlay && (
                <DynamicAnalysisView
                  pgn={inMemoryPgn}
                  playerColor={loggedInPlayerColor}
                  playerName={playerOne}
                  opponentName={playerTwo}
                  matchId={savedMatchId}
                  canPersist={Boolean(session?.user)}
                  result={result ?? undefined}
                  resultReason={deriveClientReasonCode(game, { agreedDraw: manualResult === "draw" })}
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
          color={opponentColor}
          name={playerTwo}
          onNameChange={setPlayerTwo}
          isTurn={turn === (loggedInPlayerColor === "white" ? "Black" : "White")}
          capturedSlot={<SideCapturedPieces summary={captureSummary} side={opponentColor} compact={isMobile} />}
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
          capturedSlot={<SideCapturedPieces summary={captureSummary} side={loggedInPlayerColor} compact={isMobile} />}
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

          {/* Compact Read-Only Rules Chip on Mobile */}
          {renderRulesChip()}
          {opening && <OpeningChip opening={opening} />}

          {hintError && (
            <div className="text-xs font-bold text-rose-300 px-2">{hintError}</div>
          )}

          {/* Mobile Buttons Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => handleUndo()}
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
              onClick={() => void handleHint()}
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
              <Handshake className="w-4 h-4" aria-hidden="true" />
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
              onClick={toggleFocusMode}
              className="camp-btn camp-btn-white text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 text-stone-900"
              title="Focus mode (F)"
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
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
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
          className="rounded-2xl p-4 bg-[var(--surface-panel-dark)]/95 border border-[var(--surface-panel-border)]/60 flex flex-col gap-3"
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
              <ModeIcon className="h-3.5 w-3.5" aria-hidden="true" /> {MODE_BADGE_META[gameMode].label}
            </span>
          </div>

          {/* Active Turn Banner */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--surface-well)] border border-amber-950">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-base font-black ${
                  turn === "White"
                    ? "bg-amber-300 text-amber-950"
                    : "bg-[var(--surface-well-deep)] text-amber-100 border border-amber-900/50"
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
              <span className="camp-badge camp-badge-red text-xs px-2.5 py-1">
                Check!
              </span>
            )}
          </div>

          {renderRulesChip()}
          <OpeningChip opening={opening} dark />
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
          className="rounded-2xl p-4 bg-[var(--surface-panel-dark)]/95 border border-[var(--surface-panel-border)]/60 flex flex-col gap-3"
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
                onClick={() => handleUndo()}
                disabled={undoDisabled}
                className="camp-btn camp-btn-slate !text-xs !py-2.5 !px-2 !tracking-normal font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Undo last move"
              >
                <Undo2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{undoLabel}</span>
              </button>

              <button
                type="button"
                onClick={handleRedo}
                disabled={redoDisabled}
                className="camp-btn camp-btn-slate !text-xs !py-2.5 !px-2 !tracking-normal font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Redo move"
              >
                <Redo2 className="w-3.5 h-3.5 shrink-0" />
                <span>Redo</span>
              </button>

              <button
                type="button"
                onClick={() => void handleHint()}
                disabled={hintDisabled}
                className="camp-btn camp-btn-slate !text-xs !py-2.5 !px-2 !tracking-normal font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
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
                <Handshake className="w-4 h-4" aria-hidden="true" />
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

            {/* Row 3: Focus and New Game */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={toggleFocusMode}
                className="camp-btn camp-btn-white text-xs py-2.5 px-3 font-black flex items-center justify-center gap-2 text-stone-900"
                title="Focus mode (F)"
              >
                <Maximize2 className="w-4 h-4" />
                <span>Focus</span>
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
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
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
          onAnalyze={moves.length > 0 ? () => void openAnalysisOverlay() : undefined}
          onExit={handleExitGame}
          ratingChange={ratingChange}
        />
      </div>

      {/* Draw Offer & Rules Modals */}
      {renderDrawOfferModal()}
      {renderPromotionModal()}
      {renderGameResultModal()}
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
          onAnalyze={moves.length > 0 ? () => void openAnalysisOverlay() : undefined}
          onExit={handleExitGame}
          ratingChange={ratingChange}
        />
      </div>

      {showAnalysisOverlay && (
        <DynamicAnalysisView
          pgn={inMemoryPgn}
          playerColor={loggedInPlayerColor}
          playerName={playerOne}
          opponentName={playerTwo}
          matchId={savedMatchId}
          canPersist={Boolean(session?.user)}
          result={result ?? undefined}
          resultReason={deriveClientReasonCode(game, { agreedDraw: manualResult === "draw" })}
          isOverlay
          onClose={() => setShowAnalysisOverlay(false)}
        />
      )}
    </div>
  );
}