"use client";

import { useState, useMemo, useRef, useEffect, useCallback } from "react";
import dynamic from "next/dynamic";
import { Chess, Square } from "chess.js";
import { http } from "@/lib/http";
import {
  Copy,
  Check,
  Share2,
  Clock,
  Swords,
  LogOut,
  Flag,
  Handshake,
  Maximize2,
  History,
  Lock,
  WifiOff,
  Loader2,
  Mail,
  Lightbulb,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
  Users,
  Eye,
  EyeOff,
  Search,
  Bug,
  Palette,
} from "lucide-react";
import { useReportProblem } from "@/components/report/ReportProblemProvider";
import { useSound } from "@/components/audio/AudioProvider";
import { useTheme } from "@/components/themes/ThemeProvider";
import { MoveVersionDedupe } from "@/lib/audio/online-dedupe";
import Link from "next/link";
import { parseAvatar } from "@/lib/avatar";
import type { FriendUserSummary } from "@/lib/friends";

import { buildSquareStyles } from "./board-styles";
import { PlayerCard } from "./PlayerCard";
import { SideCapturedPieces } from "./CapturedPieces";
import { OpeningChip } from "./OpeningChip";
import { useOpening } from "./useOpening";
import { useRoomMatchId } from "./useRoomMatchId";
import { computeCaptureSummary } from "@/lib/captured";
import { formatSanMovetext } from "@/lib/match-records";
import { findCheckedKingSquare } from "@/lib/crystal";
import { ChessClock, useChessClocks } from "./ChessClock";
import { PromotionModal, PromotionPiece } from "./PromotionModal";
import { GameResultCard } from "./GameResultCard";
import { GameResultModal } from "./GameResultModal";
import { MoveHistory } from "./MoveHistory";
import { ReadOnlyRulesSheet } from "./ReadOnlyRulesSheet";
import { MemoizedChessboard, type PieceDropArgs, type SquareClickArgs } from "./MemoizedChessboard";
import { useHintEngine } from "./useHintEngine";
import { useGameSettings } from "./useGameSettings";
import type { GameSettings } from "@/lib/game-settings";
import {
  FOCUS_WRAPPER_CLASS,
  FOCUS_WRAPPER_STYLE,
  FocusLayout,
  type FocusActionItem,
} from "./FocusLayout";
import { useFocusMode } from "./useFocusMode";
import { getPusherClient } from "@/lib/pusher-client";
import { useToast } from "@/components/ui/toast";
import { ErrorBanner } from "@/components/ui/error-banner";
import { FieldError } from "@/components/ui/field-error";
import { OverlayPortal } from "@/components/ui/OverlayPortal";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import { validateEmailField } from "@/lib/form-validation";
import {
  ABANDON_AFTER_MS,
  formatOnlineRulesChip,
  isRoomUnrated,
  type UnratedReason,
  TAKEBACK_EXPIRE_MS,
  type OnlineMatchRules,
  type PlayerColor,
} from "@/lib/online-room-rules";

/** A timeout claimed this much too early is simply sent again when the time is up. */
const MAX_TIMEOUT_WAIT_MS = 5_000;

function readRetryAfterMs(err: unknown): number | null {
  const ms = (err as { response?: { data?: { retryAfterMs?: unknown } } })?.response?.data?.retryAfterMs;
  return typeof ms === "number" && Number.isFinite(ms) ? Math.max(0, ms) : null;
}

/** Number of half-moves played, derived from a FEN string. */
export function fenPly(fen: string): number {
  if (!fen || typeof fen !== "string") return 0;
  const parts = fen.trim().split(/\s+/);
  const fullmove = parseInt(parts[5] ?? "1", 10) || 1;
  return (fullmove - 1) * 2 + (parts[1] === "b" ? 1 : 0);
}

const DEFAULT_BOARD_WRAPPER_STYLE: React.CSSProperties = { maxWidth: "min(98vw, 560px)" };

const DynamicAnalysisView = dynamic(
  () => import("./AnalysisView").then((m) => m.AnalysisView),
  { ssr: false },
);

export interface OnlineRoomState {
  code: string;
  hostUserId?: string | null;
  hostName: string;
  guestUserId?: string | null;
  guestName?: string | null;
  hostColor: string;
  timeControl: number;
  increment: number;
  currentFen: string;
  pgn?: string | null;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  status: string;
  result?: string | null;
  resultReason?: string | null;
  lastMoveAt?: string | Date | null;
  hintsLimit?: number;
  takebackLimit?: number;
  hintReveal?: string;
  whiteHintsUsed?: number;
  blackHintsUsed?: number;
  whiteTakebacksUsed?: number;
  blackTakebacksUsed?: number;
  version?: number;
  prevFen?: string | null;
  prevPgn?: string | null;
  takebackRequestBy?: string | null;
  takebackExpiresAt?: string | Date | null;
  takebackCooldownUntil?: string | Date | null;
  takebackRemainingMs?: number;
  takebackCooldownRemainingMs?: number;
  drawOfferBy?: string | null;
}

interface OnlineChessGameProps {
  roomCode: string;
  initialRoom: OnlineRoomState;
  myRole: "host" | "guest" | "spectator";
  myColor: "white" | "black";
  session: { user?: { id?: string; name?: string | null } | null } | null | undefined;
  onExit: () => void;
}

export function OnlineChessGame({
  roomCode,
  initialRoom,
  myRole,
  myColor: initialMyColor,
  session,
  onExit,
}: OnlineChessGameProps) {
  const toast = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);
  const [room, setRoom] = useState<OnlineRoomState>(initialRoom);
  const [myColor, setMyColor] = useState<"white" | "black">(initialMyColor);
  const game = useMemo(() => new Chess(), []);

  // Local-only visual assists (legal moves, last-move highlight, auto-queen)
  const { settings: localPrefs } = useGameSettings();

  // Lazy hint engine (Stockfish loaded via dynamic import only on first hint click)
  const {
    hintMove,
    isLoading: hintLoading,
    error: hintError,
    requestHint,
    clearHint,
  } = useHintEngine();

  // Board state
  const [fen, setFen] = useState(() => initialRoom?.currentFen || game.fen());
  const [moves, setMoves] = useState<string[]>(() => game.history());
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);

  const captureSummary = useMemo(() => {
    void fen;
    return computeCaptureSummary(fen, game.history({ verbose: true }));
  }, [fen, game]);
  const hasCapturedRow =
    captureSummary.whiteCaptured.length > 0 ||
    captureSummary.blackCaptured.length > 0 ||
    captureSummary.materialDiff !== 0;
  const opening = useOpening(fen, moves);

  // Responsive & focus states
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
  const containerRef = useRef<HTMLDivElement>(null);
  const [showMobileHistory, setShowMobileHistory] = useState(false);
  const [showRulesSheet, setShowRulesSheet] = useState(false);
  const [showAnalysisOverlay, setShowAnalysisOverlay] = useState(false);

  // Connection & presence state
  const [isConnected, setIsConnected] = useState(false);
  const [opponentOnline, setOpponentOnline] = useState(true);

  // Assist, takeback & abandon states
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [isRequestingHint, setIsRequestingHint] = useState(false);
  const [isRequestingTakeback, setIsRequestingTakeback] = useState(false);
  const [isRespondingTakeback, setIsRespondingTakeback] = useState(false);
  const [isClaimingAbandon, setIsClaimingAbandon] = useState(false);
  const [pendingTakeback, setPendingTakeback] = useState<{
    fromColor: PlayerColor;
    fromName?: string;
    expiresAtMs: number;
  } | null>(() => {
    if (
      initialRoom.takebackRequestBy === "white" ||
      initialRoom.takebackRequestBy === "black"
    ) {
      const rem = initialRoom.takebackRemainingMs ?? 0;
      if (rem > 0) {
        return {
          fromColor: initialRoom.takebackRequestBy,
          expiresAtMs: Date.now() + rem,
        };
      }
      if (initialRoom.takebackExpiresAt) {
        const expMs = new Date(initialRoom.takebackExpiresAt).getTime();
        if (expMs > Date.now()) {
          return { fromColor: initialRoom.takebackRequestBy, expiresAtMs: expMs };
        }
      }
    }
    return null;
  });
  const { openReport } = useReportProblem();
  const { openThemePicker } = useTheme();
  const { playSound, playMoveSound } = useSound();
  const playSoundRef = useRef(playSound);
  const playMoveSoundRef = useRef(playMoveSound);
  useEffect(() => {
    playSoundRef.current = playSound;
    playMoveSoundRef.current = playMoveSound;
  }, [playSound, playMoveSound]);
  const moveSoundDedupeRef = useRef(new MoveVersionDedupe(initialRoom.version ?? 0));
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number | null>(() => {
    if ((initialRoom.takebackCooldownRemainingMs ?? 0) > 0) {
      return Date.now() + (initialRoom.takebackCooldownRemainingMs ?? 0);
    }
    if (initialRoom.takebackCooldownUntil) {
      const ms = new Date(initialRoom.takebackCooldownUntil).getTime();
      return ms > Date.now() ? ms : null;
    }
    return null;
  });
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const expireSentRef = useRef<number | null>(null);

  // Invite link copy & email invite states
  const [showRoomCode, setShowRoomCode] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [sendingInvite, setSendingInvite] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [waitingFriends, setWaitingFriends] = useState<FriendUserSummary[]>([]);
  const [loadingWaitingFriends, setLoadingWaitingFriends] = useState(false);
  const [waitingFriendSearch, setWaitingFriendSearch] = useState("");
  const [challengingFriendId, setChallengingFriendId] = useState<string | null>(null);
  const [challengedFriendIds, setChallengedFriendIds] = useState<Record<string, boolean>>({});

  // Action confirmations
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [drawOfferReceived, setDrawOfferReceived] = useState(
    () =>
      Boolean(initialRoom.drawOfferBy) &&
      initialRoom.drawOfferBy !== initialMyColor &&
      initialRoom.status === "in_progress",
  );
  const [drawOfferSent, setDrawOfferSent] = useState(
    () => initialRoom.drawOfferBy === initialMyColor && initialRoom.status === "in_progress",
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Game over / abandoned state
  const [gameOverResult, setGameOverResult] = useState<"win" | "loss" | "draw" | null>(() => {
    if (initialRoom.status !== "completed" || !initialRoom.result) return null;
    if (initialRoom.result === "draw") return "draw";
    return initialRoom.result === initialMyColor ? "win" : "loss";
  });
  const [gameOverReason, setGameOverReason] = useState<string | null>(
    () => initialRoom.resultReason ?? null,
  );
  const [isAbandoned, setIsAbandoned] = useState(() => initialRoom.status === "abandoned");
  const [ratingChange, setRatingChange] = useState<{ before: number; after: number } | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">(() =>
    initialRoom.status === "completed" ? "saved" : "idle",
  );
  const [unratedReason, setUnratedReason] = useState<UnratedReason | null>(null);
  const [pendingFinishRetry, setPendingFinishRetry] = useState<{
    result: "white" | "black" | "draw";
    reason: string;
  } | null>(null);
  const finishedRef = useRef(
    initialRoom.status === "completed" || initialRoom.status === "abandoned",
  );
  const [alreadyFinishedOnMount] = useState(
    () => initialRoom.status === "completed" || initialRoom.status === "abandoned",
  );
  const [endSoundAlreadyPlayed, setEndSoundAlreadyPlayed] = useState(false);
  const isSubmittingMoveRef = useRef(false);
  /** A draw offer or answer is on its way, so a poll must not undo what it shows. */
  const drawActionRef = useRef(false);
  const drawCancelledAtRef = useRef(0);
  const [drawOfferSecondsLeft, setDrawOfferSecondsLeft] = useState(10);

  // Pawn promotion
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: "w" | "b";
  } | null>(null);

  // Clocks
  const initialWhiteMs = room?.whiteTimeMs ?? null;
  const initialBlackMs = room?.blackTimeMs ?? null;
  const incrementMs = (room?.increment ?? 0) * 1000;

  const {
    whiteMs,
    blackMs,
    activeClock,
    isTimed,
    syncClocks,
    onMoveMade,
    stopClocks,
  } = useChessClocks(initialWhiteMs, initialBlackMs, incrementMs);

  useEffect(() => {
    if (room.status === "in_progress" && isTimed) {
      syncClocks(whiteMs, blackMs, game.turn() === "w" ? "white" : "black");
    }
  }, [room.status, isTimed, syncClocks, whiteMs, blackMs, game]);

  // Load initial FEN or PGN into chess.js
  useEffect(() => {
    let cancelled = false;
    // Until here the board is empty, so the clocks think it is White's turn.
    const startClock = () => {
      if (initialRoom?.status !== "in_progress" || initialRoom.whiteTimeMs == null) return;
      syncClocks(initialRoom.whiteTimeMs, initialRoom.blackTimeMs ?? 0, game.turn() === "w" ? "white" : "black");
    };
    queueMicrotask(() => {
      if (cancelled) return;
      if (initialRoom?.pgn) {
        try {
          game.loadPgn(initialRoom.pgn);
          setFen(game.fen());
          setMoves(game.history());
          startClock();
          return;
        } catch {}
      }
      if (initialRoom?.currentFen) {
        try {
          game.load(initialRoom.currentFen);
          setFen(game.fen());
          setMoves(game.history());
          startClock();
        } catch (err) {
          console.warn("Failed to load initial FEN", err);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    initialRoom?.currentFen,
    initialRoom?.pgn,
    initialRoom?.status,
    initialRoom?.whiteTimeMs,
    initialRoom?.blackTimeMs,
    game,
    syncClocks,
  ]);

  // Surface lazy Stockfish hint errors via toast
  useEffect(() => {
    if (hintError) {
      toastRef.current.error("Hint unavailable", { description: hintError });
    }
  }, [hintError]);

  // Derived rules & assist counters from authoritative room state
  const rules: OnlineMatchRules = useMemo(
    () => ({
      hintsLimit: room.hintsLimit ?? 0,
      takebackLimit: room.takebackLimit ?? 0,
      hintReveal: room.hintReveal === "piece" ? "piece" : "move",
    }),
    [room.hintsLimit, room.takebackLimit, room.hintReveal],
  );
  const isUnrated = isRoomUnrated({ ...rules, timeControl: room.timeControl });
  const rulesChipText = useMemo(
    () => formatOnlineRulesChip({ ...rules, timeControl: room.timeControl }),
    [rules, room.timeControl],
  );
  const onlineRulesAsSettings = useMemo<GameSettings>(
    () => ({
      hints: {
        mode: rules.hintsLimit > 0 ? "limited" : "off",
        limit: Math.max(1, rules.hintsLimit),
      },
      undo: {
        mode: rules.takebackLimit > 0 ? "limited" : "off",
        limit: Math.max(1, rules.takebackLimit),
      },
      hintReveal: rules.hintReveal,
      showLegalMoves: localPrefs.showLegalMoves,
      highlightLastMove: localPrefs.highlightLastMove,
      showEngineEval: false,
      autoQueen: localPrefs.autoQueen,
    }),
    [rules.hintsLimit, rules.takebackLimit, rules.hintReveal, localPrefs],
  );

  const myHintsUsed = myColor === "white" ? (room.whiteHintsUsed ?? 0) : (room.blackHintsUsed ?? 0);
  const oppHintsUsed =
    myColor === "white" ? (room.blackHintsUsed ?? 0) : (room.whiteHintsUsed ?? 0);
  const myHintsLeft = Math.max(0, rules.hintsLimit - myHintsUsed);
  const oppHintsLeft = Math.max(0, rules.hintsLimit - oppHintsUsed);

  const myTakebacksUsed =
    myColor === "white" ? (room.whiteTakebacksUsed ?? 0) : (room.blackTakebacksUsed ?? 0);
  const oppTakebacksUsed =
    myColor === "white" ? (room.blackTakebacksUsed ?? 0) : (room.whiteTakebacksUsed ?? 0);
  const myTakebacksLeft = Math.max(0, rules.takebackLimit - myTakebacksUsed);
  const oppTakebacksLeft = Math.max(0, rules.takebackLimit - oppTakebacksUsed);

  const takebackRemainingMs = pendingTakeback
    ? Math.max(0, pendingTakeback.expiresAtMs - nowTickMs)
    : 0;
  const takebackRemainingSec = Math.ceil(takebackRemainingMs / 1000);
  const cooldownSecondsLeft = cooldownUntilMs
    ? Math.max(0, Math.ceil((cooldownUntilMs - nowTickMs) / 1000))
    : 0;

  // Tick 1s ONLY while a takeback countdown, cooldown, or disconnect abandon wait is active
  const lastMoveAtMs = room.lastMoveAt ? new Date(room.lastMoveAt).getTime() : null;
  const needsAbandonTicker =
    !opponentOnline &&
    !isTimed &&
    room.status === "in_progress" &&
    !gameOverResult &&
    !isAbandoned &&
    lastMoveAtMs != null;
  const needsTimerTick =
    Boolean(pendingTakeback) ||
    Boolean(cooldownUntilMs && cooldownUntilMs > nowTickMs) ||
    needsAbandonTicker;

  useEffect(() => {
    if (!needsTimerTick) return;
    const id = setInterval(() => {
      setNowTickMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [needsTimerTick]);

  // Clear expired cooldown automatically
  useEffect(() => {
    if (cooldownUntilMs && nowTickMs >= cooldownUntilMs) {
      queueMicrotask(() => setCooldownUntilMs(null));
    }
  }, [cooldownUntilMs, nowTickMs]);

  // Notify server once when a 15s takeback request expires locally
  useEffect(() => {
    if (!pendingTakeback) {
      expireSentRef.current = null;
      return;
    }
    if (nowTickMs >= pendingTakeback.expiresAtMs && expireSentRef.current !== pendingTakeback.expiresAtMs) {
      expireSentRef.current = pendingTakeback.expiresAtMs;
      http
        .post(`/api/rooms/${roomCode}/takeback`, { action: "expire" })
        .catch(() => {});
    }
  }, [pendingTakeback, nowTickMs, roomCode]);

  /** Puts the board, clocks and result back to what the server has. */
  const restoreFromServer = useCallback(async () => {
    try {
      const { data } = await http.get<{ room?: OnlineRoomState }>(`/api/rooms/${roomCode}`);
      const serverRoom = data.room as OnlineRoomState | undefined;
      if (serverRoom?.pgn) game.loadPgn(serverRoom.pgn);
      else if (serverRoom?.currentFen) game.load(serverRoom.currentFen);
      if (serverRoom) {
        setRoom(serverRoom);
        setFen(game.fen());
        setMoves(game.history());
        if (isTimed && serverRoom.whiteTimeMs != null && serverRoom.blackTimeMs != null) {
          syncClocks(
            serverRoom.whiteTimeMs,
            serverRoom.blackTimeMs,
            game.turn() === "w" ? "white" : "black",
          );
        }
        if (serverRoom.status === "completed") {
          finishedRef.current = true;
          stopClocks();
          setGameOverReason(serverRoom.resultReason ?? "unknown");
          setGameOverResult(
            serverRoom.result === "draw"
              ? "draw"
              : serverRoom.result === myColor
              ? "win"
              : "loss",
          );
        }
      }
    } catch (syncError) {
      console.error("Room state recovery failed", syncError);
    }
  }, [roomCode, game, isTimed, syncClocks, stopClocks, myColor]);

  /**
   * Ends the game. The result shows at once and is saved behind it, so a click
   * is never left unanswered. Only a timeout waits, because the server's clock
   * decides that one. `confirm` runs first when the ending needs a step of its
   * own, such as accepting a draw.
   */
  const finalizeGame = useCallback(
    async (
      result: "white" | "black" | "draw",
      reason: string,
      confirm?: () => Promise<unknown>,
    ) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      setPendingFinishRetry(null);
      setSaveStatus("saving");
      stopClocks();

      const show = (outcome: string, why: string) => {
        setGameOverResult(outcome === "draw" ? "draw" : outcome === myColor ? "win" : "loss");
        setGameOverReason(why);
      };
      if (reason !== "timeout") show(result, reason);

      let confirmed = !confirm;
      try {
        await confirm?.();
        confirmed = true;
        const save = () => http.post<{
          alreadyCompleted?: boolean;
          alreadyAbandoned?: boolean;
          result?: "white" | "black" | "draw";
          reason?: string | null;
          unratedReason?: UnratedReason | null;
          whiteRatingBefore?: number | null;
          blackRatingBefore?: number | null;
          whiteRatingAfter?: number | null;
          blackRatingAfter?: number | null;
        }>(`/api/rooms/${roomCode}/finish`, {
          result,
          reason,
        });
        const { data } = await save().catch(async (err: unknown) => {
          // Our clock can reach zero a moment before the server's.
          const wait = readRetryAfterMs(err);
          if (reason !== "timeout" || wait === null || wait > MAX_TIMEOUT_WAIT_MS) throw err;
          await new Promise((resolve) => setTimeout(resolve, wait + 50));
          return save();
        });

        if (data.alreadyAbandoned) {
          setGameOverResult(null);
          setIsAbandoned(true);
        } else if (data.alreadyCompleted) {
          // The other side ended it first, perhaps another way: show what was saved.
          const latest = await http
            .get<{ room?: OnlineRoomState }>(`/api/rooms/${roomCode}`)
            .catch(() => null);
          const saved = latest?.data.room;
          show(saved?.result ?? result, saved?.resultReason ?? reason);
        } else {
          // The server has the last word, for example a draw against a lone king.
          show(data.result ?? result, data.reason ?? reason);
          setUnratedReason(data.unratedReason ?? null);
        }

        const isWhite = myColor === "white";
        const before = isWhite ? data.whiteRatingBefore : data.blackRatingBefore;
        const after = isWhite ? data.whiteRatingAfter : data.blackRatingAfter;
        if (before != null && after != null) {
          setRatingChange({ before, after });
        }
        setSaveStatus("saved");
      } catch (err) {
        console.error("Failed to finish game", err);
        finishedRef.current = false;
        setGameOverResult(null);
        setGameOverReason(null);
        if (!confirmed) {
          const apiErr = err as { response?: { data?: { error?: string } } };
          setSaveStatus("idle");
          toastRef.current.error("That did not go through", {
            description: apiErr.response?.data?.error ?? "Please check your connection and try again.",
          });
          return;
        }
        if (reason === "timeout" && (err as { response?: { status?: number } }).response?.status === 409) {
          // The clock had not run out after all: a late move got through. Carry on from there.
          setSaveStatus("idle");
          await restoreFromServer();
          return;
        }
        setPendingFinishRetry({ result, reason });
        setSaveStatus("error");
        toastRef.current.error("Failed to finish match", {
          description: "Network error saving game result. Please retry.",
        });
      }
    },
    [myColor, roomCode, stopClocks, restoreFromServer],
  );

  // Handle clock expiration for either active player (server verifies against lastMoveAt)
  const handleTimeout = useCallback(async () => {
    if (finishedRef.current || room.status !== "in_progress") return;
    const turn = game.turn() === "w" ? "white" : "black";
    const winner = turn === "white" ? "black" : "white";
    await finalizeGame(winner, "timeout");
  }, [finalizeGame, game, room.status]);

  // Pusher subscriptions
  useEffect(() => {
    type PusherChannelLike = {
      bind: (event: string, cb: (data: never) => void) => void;
      unbind_all: () => void;
    };
    type PresenceMembers = { count: number };
    type PlayerJoinedEvent = { guestUserId: string; guestName: string; hostColor: PlayerColor };
    type MoveEvent = {
      movedBy?: string;
      from: string;
      to: string;
      promotion?: string | null;
      fen?: string;
      pgn?: string;
      version?: number;
      whiteTimeMs?: number | null;
      blackTimeMs?: number | null;
    };
    type DrawEvent = { fromColor?: PlayerColor; accepted?: boolean };
    type AssistUpdateEvent = {
      whiteHintsUsed?: number;
      blackHintsUsed?: number;
      whiteTakebacksUsed?: number;
      blackTakebacksUsed?: number;
    };
    type TakebackRequestEvent = { fromColor: PlayerColor; fromName?: string; remainingMs?: number };
    type TakebackResponseEvent = {
      accepted?: boolean;
      reason?: string;
      requesterColor?: PlayerColor;
      cooldownUntil?: string | null;
      fen?: string;
      pgn?: string;
      version?: number;
      whiteTimeMs?: number | null;
      blackTimeMs?: number | null;
      whiteTakebacksUsed?: number;
      blackTakebacksUsed?: number;
    };
    type GameEndedEvent = {
      result: "white" | "black" | "draw";
      reason: string;
      whiteRatingBefore?: number | null;
      whiteRatingAfter?: number | null;
      blackRatingBefore?: number | null;
      blackRatingAfter?: number | null;
      unratedReason?: UnratedReason | null;
    };

    let channel: PusherChannelLike | null = null;
    let connectionStateHandler: ((state: { current: string }) => void) | null = null;

    const pusher = getPusherClient();
    if (!pusher) {
      // Pusher not configured — rely on HTTP polling fallback
      return;
    }

    try {
      const channelName = `presence-room-${roomCode.toUpperCase()}`;
      channel = pusher.subscribe(channelName) as unknown as PusherChannelLike;

      channel.bind("pusher:subscription_succeeded", (members: PresenceMembers) => {
        setIsConnected(true);
        setOpponentOnline(members.count >= 2);
      });
      connectionStateHandler = (state: { current: string }) => {
        setIsConnected(state.current === "connected");
      };
      pusher.connection.bind("state_change", connectionStateHandler);

      channel.bind("pusher:subscription_error", () => {
        setIsConnected(false);
      });

      channel.bind("pusher:member_added", () => {
        setOpponentOnline(true);
      });

      channel.bind("pusher:member_removed", () => {
        setOpponentOnline(false);
        setNowTickMs(Date.now());
      });

      // Guest joined event
      channel.bind("player-joined", (data: PlayerJoinedEvent) => {
        setRoom((prev) => ({
          ...prev,
          guestUserId: data.guestUserId,
          guestName: data.guestName,
          hostColor: data.hostColor,
          status: "in_progress",
          lastMoveAt: new Date().toISOString(),
        }));

        if (myRole === "host") {
          setMyColor(data.hostColor);
        } else {
          setMyColor(data.hostColor === "white" ? "black" : "white");
        }

        if (isTimed) {
          syncClocks(
            initialWhiteMs ?? 300000,
            initialBlackMs ?? 300000,
            "white",
          );
        }
      });

      // Opponent move event
      channel.bind("move", (data: MoveEvent) => {
        if (data.movedBy === session?.user?.id) {
          moveSoundDedupeRef.current.markSeen(data.version);
          return; // ignore our own broadcast
        }

        clearHint();
        setPendingTakeback(null);
        setDrawOfferReceived(false);
        setDrawOfferSent(false);

        const prevFenBeforeMove = game.fen();
        try {
          const moveResult = game.move({
            from: data.from,
            to: data.to,
            promotion: data.promotion || undefined,
          });

          if (moveResult) {
            if (moveSoundDedupeRef.current.shouldPlay(data.version)) {
              playMoveSoundRef.current(moveResult, game);
            }
            const nextFen = game.fen();
            const nextPgn = game.pgn();
            setFen(nextFen);
            setMoves(game.history());
            setSelectedSquare(null);
            setRoom((prev) => ({
              ...prev,
              currentFen: nextFen,
              pgn: nextPgn,
              prevFen: prevFenBeforeMove,
              version: data.version ?? (prev.version ?? 0) + 1,
              lastMoveAt: new Date().toISOString(),
              takebackRequestBy: null,
              takebackExpiresAt: null,
              drawOfferBy: null,
            }));

            const byColor = moveResult.color === "w" ? "white" : "black";
            onMoveMade(byColor, data.whiteTimeMs ?? undefined, data.blackTimeMs ?? undefined);

            if (game.isGameOver()) {
              if (game.isCheckmate()) {
                const winner = game.turn() === "w" ? "black" : "white";
                finalizeGame(winner, "checkmate");
              } else if (game.isDraw()) {
                finalizeGame("draw", "stalemate_or_repetition");
              }
            }
          } else if (data.fen) {
            if (data.pgn) {
              try {
                game.loadPgn(data.pgn);
              } catch {
                game.load(data.fen);
              }
            } else {
              game.load(data.fen);
            }
            setFen(game.fen());
            setMoves(game.history());
            setSelectedSquare(null);
            setRoom((prev) => ({
              ...prev,
              currentFen: game.fen(),
              pgn: game.pgn(),
              prevFen: prevFenBeforeMove,
              version: data.version ?? (prev.version ?? 0) + 1,
              lastMoveAt: new Date().toISOString(),
            }));
            const byColor = game.turn() === "w" ? "black" : "white";
            onMoveMade(byColor, data.whiteTimeMs ?? undefined, data.blackTimeMs ?? undefined);
          }
        } catch (err) {
          console.error("Error applying opponent move", err);
          http
            .get<{ room?: OnlineRoomState }>(`/api/rooms/${roomCode}`)
            .then(({ data: state }) => {
              if (!state.room || isSubmittingMoveRef.current) return;
              if (state.room.pgn) game.loadPgn(state.room.pgn);
              else game.load(state.room.currentFen);
              setRoom(state.room);
              setFen(game.fen());
              setMoves(game.history());
              if (isTimed && state.room.whiteTimeMs != null && state.room.blackTimeMs != null) {
                syncClocks(
                  state.room.whiteTimeMs,
                  state.room.blackTimeMs,
                  game.turn() === "w" ? "white" : "black",
                );
              }
            })
            .catch((syncError) => console.error("Room state recovery failed", syncError));
        }
      });

      // Draw offer & response events
      channel.bind("draw-offer", (data: DrawEvent) => {
        if (data.fromColor && data.fromColor !== myColor) {
          playSoundRef.current("drawOffer");
          setDrawOfferReceived(true);
        }
      });

      channel.bind("draw-cancel", (data: DrawEvent) => {
        if (data.fromColor && data.fromColor !== myColor) {
          setDrawOfferReceived(false);
        }
      });

      channel.bind("draw-response", (data: DrawEvent) => {
        if (data.fromColor && data.fromColor !== myColor && !data.accepted) {
          drawCancelledAtRef.current = Date.now();
          setDrawOfferSent(false);
          setStatusMessage("Opponent declined the draw offer.");
          setTimeout(() => setStatusMessage(null), 4000);
        }
      });

      // Live assist counter update (hints / takebacks used by either side)
      channel.bind("assist-update", (data: AssistUpdateEvent) => {
        setRoom((prev) => ({
          ...prev,
          whiteHintsUsed: data.whiteHintsUsed ?? prev.whiteHintsUsed,
          blackHintsUsed: data.blackHintsUsed ?? prev.blackHintsUsed,
          whiteTakebacksUsed: data.whiteTakebacksUsed ?? prev.whiteTakebacksUsed,
          blackTakebacksUsed: data.blackTakebacksUsed ?? prev.blackTakebacksUsed,
        }));
      });

      // Takeback request event
      channel.bind("takeback-request", (data: TakebackRequestEvent) => {
        const rem = data.remainingMs ?? TAKEBACK_EXPIRE_MS;
        const expMs = Date.now() + rem;
        setNowTickMs(Date.now());
        setPendingTakeback({
          fromColor: data.fromColor,
          fromName: data.fromName,
          expiresAtMs: expMs,
        });
        if (data.fromColor !== myColor) {
          const msg = `${data.fromName || "Opponent"} requested to take back their last move.`;
          setLiveAnnouncement(msg);
          toastRef.current.info("Takeback requested", { description: msg });
        }
      });

      // Takeback response (accept / decline / expire)
      channel.bind("takeback-response", (data: TakebackResponseEvent) => {
        setPendingTakeback(null);
        setDrawOfferReceived(false);
        setDrawOfferSent(false);
        if (data.cooldownUntil) {
          const cdMs = new Date(data.cooldownUntil).getTime();
          if (cdMs > Date.now()) setCooldownUntilMs(cdMs);
        }

        if (data.accepted) {
          moveSoundDedupeRef.current.markSeen(data.version);
          playSoundRef.current("takebackAccepted");
          clearHint();
          try {
            if (data.pgn) game.loadPgn(data.pgn);
            else if (data.fen) game.load(data.fen);
          } catch {
            if (data.fen) game.load(data.fen);
          }
          setFen(game.fen());
          setMoves(game.history());
          setSelectedSquare(null);
          setRoom((prev) => ({
            ...prev,
            currentFen: data.fen ?? game.fen(),
            pgn: data.pgn ?? game.pgn(),
            prevFen: null,
            prevPgn: null,
            version: data.version ?? (prev.version ?? 0) + 1,
            whiteTimeMs: data.whiteTimeMs ?? prev.whiteTimeMs,
            blackTimeMs: data.blackTimeMs ?? prev.blackTimeMs,
            whiteTakebacksUsed: data.whiteTakebacksUsed ?? prev.whiteTakebacksUsed,
            blackTakebacksUsed: data.blackTakebacksUsed ?? prev.blackTakebacksUsed,
            lastMoveAt: new Date().toISOString(),
            takebackRequestBy: null,
            takebackExpiresAt: null,
            drawOfferBy: null,
          }));
          if (isTimed && data.whiteTimeMs != null && data.blackTimeMs != null) {
            syncClocks(
              data.whiteTimeMs,
              data.blackTimeMs,
              game.turn() === "w" ? "white" : "black",
            );
          }
          const msg = "Takeback accepted — position restored to before the last move.";
          setLiveAnnouncement(msg);
          toastRef.current.success("Takeback accepted", { description: msg });
        } else {
          const reasonText =
            data.reason === "expired"
              ? "Takeback request expired after 15s."
              : "Takeback request declined.";
          setLiveAnnouncement(reasonText);
          if (data.requesterColor === myColor) {
            toastRef.current.info(reasonText);
          }
        }
      });

      // Game ended event (both players finish strictly via server confirmation)
      channel.bind("game-ended", (data: GameEndedEvent) => {
        finishedRef.current = true;
        setPendingTakeback(null);
        stopClocks();

        const isWhite = myColor === "white";
        const myResult =
          data.result === "draw"
            ? "draw"
            : (data.result === "white" && isWhite) || (data.result === "black" && !isWhite)
            ? "win"
            : "loss";

        setGameOverResult(myResult);
        setGameOverReason(data.reason);
        setUnratedReason(data.unratedReason ?? null);

        const before = isWhite ? data.whiteRatingBefore : data.blackRatingBefore;
        const after = isWhite ? data.whiteRatingAfter : data.blackRatingAfter;
        if (before != null && after != null) {
          setRatingChange({ before, after });
        }
        setSaveStatus("saved");
      });

      // Server-verified abandoned event
      channel.bind("game-abandoned", () => {
        finishedRef.current = true;
        setPendingTakeback(null);
        stopClocks();
        setIsAbandoned(true);
        setRoom((prev) => ({ ...prev, status: "abandoned", result: null, resultReason: "abandoned" }));
        setLiveAnnouncement("Match declared abandoned. No rating changes recorded.");
        toastRef.current.info("Match abandoned", {
          description: "Ended with no winner or Elo change.",
        });
      });
    } catch (err) {
      console.warn("Pusher client error", err);
    }

    return () => {
      if (channel) {
        channel.unbind_all();
        pusher?.unsubscribe(`presence-room-${roomCode.toUpperCase()}`);
      }
      if (connectionStateHandler) {
        pusher?.connection.unbind("state_change", connectionStateHandler);
      }
    };
  }, [
    roomCode,
    myRole,
    myColor,
    session?.user?.id,
    game,
    isTimed,
    initialWhiteMs,
    initialBlackMs,
    finalizeGame,
    onMoveMade,
    stopClocks,
    syncClocks,
    clearHint,
  ]);

  // Polling fallback ref with constant dependencies
  const latestStateRef = useRef({
    room,
    game,
    myColor,
    isTimed,
    initialWhiteMs,
    initialBlackMs,
    syncClocks,
    finalizeGame,
    stopClocks,
    clearHint,
  });

  useEffect(() => {
    latestStateRef.current = {
      room,
      game,
      myColor,
      isTimed,
      initialWhiteMs,
      initialBlackMs,
      syncClocks,
      finalizeGame,
      stopClocks,
      clearHint,
    };
  });

  useEffect(() => {
    if (finishedRef.current) return;

    const pollIntervalMs = isConnected ? 5000 : 1200;
    const interval = setInterval(async () => {
      const state = latestStateRef.current;
      try {
        const { data } = await http.get<{ room?: OnlineRoomState; myColor?: "white" | "black" }>(
          `/api/rooms/${roomCode}`,
        );
        if (!data.room) return;
        const srv = data.room;

        // Detect guest join (waiting -> in_progress)
        if (srv.status === "in_progress" && state.room.status === "waiting") {
          setRoom(srv);
          if (data.myColor) setMyColor(data.myColor);

          if (state.isTimed) {
            state.syncClocks(
              srv.whiteTimeMs ?? state.initialWhiteMs ?? 300000,
              srv.blackTimeMs ?? state.initialBlackMs ?? 300000,
              "white",
            );
          }
        }

        // Sync takeback / cooldown / draw offer / counters cleanly from authoritative DB
        if (
          (srv.takebackRequestBy === "white" || srv.takebackRequestBy === "black") &&
          (srv.takebackRemainingMs ?? 0) > 0
        ) {
          setPendingTakeback({
            fromColor: srv.takebackRequestBy,
            expiresAtMs: Date.now() + (srv.takebackRemainingMs ?? 0),
          });
        } else {
          setPendingTakeback(null);
        }

        if ((srv.takebackCooldownRemainingMs ?? 0) > 0) {
          setCooldownUntilMs(Date.now() + (srv.takebackCooldownRemainingMs ?? 0));
        } else {
          setCooldownUntilMs(null);
        }

        if (
          !drawActionRef.current &&
          !finishedRef.current &&
          Date.now() - drawCancelledAtRef.current >= 4000
        ) {
          const offered = srv.status === "in_progress" ? srv.drawOfferBy : null;
          setDrawOfferReceived(Boolean(offered) && offered !== state.myColor);
          setDrawOfferSent(offered === state.myColor);
        }

        // Sync position whenever server version advances (covers both forward moves & takebacks)
        const serverVer = srv.version ?? 0;
        const localVer = state.room.version ?? 0;
        if (!isSubmittingMoveRef.current && serverVer > localVer && srv.currentFen) {
          state.clearHint();
          if (srv.pgn) {
            try {
              state.game.loadPgn(srv.pgn);
            } catch {
              state.game.load(srv.currentFen);
            }
          } else {
            state.game.load(srv.currentFen);
          }
          setRoom(srv);
          setFen(state.game.fen());
          setMoves(state.game.history());

          if (moveSoundDedupeRef.current.shouldPlay(serverVer)) {
            const lastMove = state.game.history({ verbose: true }).at(-1);
            if (lastMove) playMoveSoundRef.current(lastMove, state.game);
          }

          if (state.isTimed && srv.whiteTimeMs != null && srv.blackTimeMs != null) {
            const turn = state.game.turn() === "w" ? "white" : "black";
            state.syncClocks(srv.whiteTimeMs, srv.blackTimeMs, turn);
          }

          if (state.game.isGameOver() && !finishedRef.current) {
            if (state.game.isCheckmate()) {
              const winner = state.game.turn() === "w" ? "black" : "white";
              state.finalizeGame(winner, "checkmate");
            } else if (state.game.isDraw()) {
              state.finalizeGame("draw", "stalemate_or_repetition");
            }
          }
        } else if (!isSubmittingMoveRef.current) {
          // Keep assist counters synced even when version hasn't changed (hint uses)
          setRoom((prev) => ({
            ...prev,
            whiteHintsUsed: srv.whiteHintsUsed ?? prev.whiteHintsUsed,
            blackHintsUsed: srv.blackHintsUsed ?? prev.blackHintsUsed,
            whiteTakebacksUsed: srv.whiteTakebacksUsed ?? prev.whiteTakebacksUsed,
            blackTakebacksUsed: srv.blackTakebacksUsed ?? prev.blackTakebacksUsed,
          }));
        }

        // Detect game abandoned
        if (srv.status === "abandoned" && !finishedRef.current) {
          finishedRef.current = true;
          state.stopClocks();
          setIsAbandoned(true);
          setRoom(srv);
        }

        // Detect game completed by opponent
        if (srv.status === "completed" && !finishedRef.current) {
          finishedRef.current = true;
          state.stopClocks();
          const isWhite = state.myColor === "white";
          const result = srv.result;
          const myResult =
            result === "draw"
              ? "draw"
              : (result === "white" && isWhite) || (result === "black" && !isWhite)
              ? "win"
              : "loss";
          setGameOverResult(myResult);
          setGameOverReason(srv.resultReason ?? "unknown");
          setSaveStatus("saved");
        }
      } catch {
        // fail silently on background poll
      }
    }, pollIntervalMs);

    return () => clearInterval(interval);
  }, [roomCode, isConnected]);

  // Move submission to server
  const submitMove = useCallback(
    async (from: string, to: string, prevFenSnapshot: string, promotion?: string) => {
      isSubmittingMoveRef.current = true;
      try {
        const { data } = await http.post<{
          fen?: string;
          pgn?: string;
          version?: number;
          whiteTimeMs?: number;
          blackTimeMs?: number;
        }>(`/api/rooms/${roomCode}/move`, {
          from,
          to,
          promotion,
        });
        moveSoundDedupeRef.current.markSeen(data.version);
        setRoom((prev) => ({
          ...prev,
          currentFen: data.fen ?? game.fen(),
          pgn: data.pgn ?? game.pgn(),
          prevFen: prevFenSnapshot,
          version: data.version ?? (prev.version ?? 0) + 1,
          lastMoveAt: new Date().toISOString(),
          takebackRequestBy: null,
          takebackExpiresAt: null,
          drawOfferBy: null,
        }));
        if (isTimed) {
          const movedColor = game.turn() === "w" ? "black" : "white";
          onMoveMade(movedColor, data.whiteTimeMs, data.blackTimeMs);
        }

        if (game.isGameOver()) {
          if (game.isCheckmate()) {
            const winner = game.turn() === "w" ? "black" : "white";
            await finalizeGame(winner, "checkmate");
          } else if (game.isDraw()) {
            await finalizeGame("draw", "stalemate");
          }
        }
      } catch (err) {
        console.error("Move failed to post", err);
        toastRef.current.error("Move not accepted", {
          description: "Restoring the latest room position.",
        });
        setStatusMessage("Move not accepted. Restoring the latest room position…");
        await restoreFromServer();
        setTimeout(() => setStatusMessage(null), 4000);
      } finally {
        isSubmittingMoveRef.current = false;
      }
    },
    [roomCode, game, isTimed, onMoveMade, finalizeGame, restoreFromServer],
  );

  // Promotion detection helper
  const isPromotionMove = useCallback(
    (from: string, to: string): boolean => {
      const piece = game.get(from as Square);
      if (!piece || piece.type !== "p") return false;
      return (piece.color === "w" && to[1] === "8") || (piece.color === "b" && to[1] === "1");
    },
    [game],
  );

  function handleSelectPromotionPiece(pieceChoice: PromotionPiece) {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    const prevSnapshot = game.fen();

    try {
      const move = game.move({ from, to, promotion: pieceChoice });
      if (move) {
        playMoveSound(move, game);
        clearHint();
        setPendingTakeback(null);
        setFen(game.fen());
        setMoves(game.history());
        setSelectedSquare(null);
        submitMove(from, to, prevSnapshot, pieceChoice);
      }
    } catch (err) {
      console.warn("Promotion move failed", err);
    } finally {
      setPendingPromotion(null);
    }
  }

  const onPieceDrop = useCallback(
    ({ sourceSquare, targetSquare }: PieceDropArgs): boolean => {
      if (!targetSquare || finishedRef.current || room.status !== "in_progress") return false;

      const isTurn =
        (game.turn() === "w" && myColor === "white") ||
        (game.turn() === "b" && myColor === "black");
      if (!isTurn) return false;

      const prevSnapshot = game.fen();

      if (isPromotionMove(sourceSquare, targetSquare)) {
        if (localPrefs.autoQueen) {
          try {
            const qMove = game.move({ from: sourceSquare, to: targetSquare, promotion: "q" });
            if (!qMove) return false;
            clearHint();
            setPendingTakeback(null);
            setFen(game.fen());
            setMoves(game.history());
            setSelectedSquare(null);
            submitMove(sourceSquare, targetSquare, prevSnapshot, "q");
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
        return false;
      }

      try {
        const move = game.move({ from: sourceSquare, to: targetSquare });
        if (!move) {
          playSound("illegal");
          return false;
        }

        playMoveSound(move, game);
        clearHint();
        setPendingTakeback(null);
        setFen(game.fen());
        setMoves(game.history());
        setSelectedSquare(null);
        submitMove(sourceSquare, targetSquare, prevSnapshot);
        return true;
      } catch {
        return false;
      }
    },
    [room.status, game, myColor, isPromotionMove, localPrefs.autoQueen, clearHint, submitMove, playMoveSound, playSound],
  );

  const onSquareClick = useCallback(
    ({ square }: SquareClickArgs) => {
      if (finishedRef.current || room.status !== "in_progress") return;

      const isTurn =
        (game.turn() === "w" && myColor === "white") ||
        (game.turn() === "b" && myColor === "black");
      if (!isTurn) return;

      const clicked = square as Square;
      const prevSnapshot = game.fen();

      if (selectedSquare) {
        if (isPromotionMove(selectedSquare, clicked)) {
          if (localPrefs.autoQueen) {
            try {
              const qMove = game.move({ from: selectedSquare, to: clicked, promotion: "q" });
              if (qMove) {
                clearHint();
                setPendingTakeback(null);
                setFen(game.fen());
                setMoves(game.history());
                setSelectedSquare(null);
                submitMove(selectedSquare, clicked, prevSnapshot, "q");
                return;
              }
            } catch {
              // illegal promotion
            }
          } else {
            setPendingPromotion({
              from: selectedSquare,
              to: clicked,
              color: game.turn(),
            });
            return;
          }
        }

        try {
          const move = game.move({ from: selectedSquare, to: clicked });
          if (move) {
            playMoveSound(move, game);
            clearHint();
            setPendingTakeback(null);
            setFen(game.fen());
            setMoves(game.history());
            setSelectedSquare(null);
            submitMove(selectedSquare, clicked, prevSnapshot);
            return;
          }
        } catch {
          // illegal move
        }
      }

      const piece = game.get(clicked);
      if (piece && piece.color === (myColor === "white" ? "w" : "b")) {
        setSelectedSquare(clicked);
      } else {
        setSelectedSquare(null);
      }
    },
    [
      room.status,
      game,
      myColor,
      selectedSquare,
      isPromotionMove,
      localPrefs.autoQueen,
      clearHint,
      submitMove,
      playMoveSound,
    ],
  );

  // Assist (Hint) action — authorizes server-side before launching lazy Stockfish in client
  async function handleRequestHint() {
    if (
      isRequestingHint ||
      hintLoading ||
      rules.hintsLimit === 0 ||
      myHintsLeft <= 0 ||
      !isMyTurn ||
      room.status !== "in_progress" ||
      finishedRef.current
    ) {
      return;
    }

    setIsRequestingHint(true);
    try {
      const { data } = await http.post<{
        whiteHintsUsed?: number;
        blackHintsUsed?: number;
        remaining?: number;
      }>(`/api/rooms/${roomCode}/assist`, { type: "hint" });
      setRoom((prev) => ({
        ...prev,
        whiteHintsUsed: data.whiteHintsUsed ?? prev.whiteHintsUsed,
        blackHintsUsed: data.blackHintsUsed ?? prev.blackHintsUsed,
      }));
      const msg = `Hint used (${data.remaining} left).`;
      setLiveAnnouncement(msg);
      playSound("hintUsed");
      toast.info("Calculating hint", { description: msg });
      await requestHint(game.fen());
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error("Could not get hint", {
        description: axiosErr.response?.data?.error ?? "Please retry.",
      });
    } finally {
      setIsRequestingHint(false);
    }
  }

  // Takeback actions
  async function handleRequestTakeback() {
    if (isRequestingTakeback) return;
    setIsRequestingTakeback(true);
    try {
      const { data } = await http.post<{ remainingMs?: number }>(`/api/rooms/${roomCode}/takeback`, {
        action: "request",
      });
      setNowTickMs(Date.now());
      setPendingTakeback({
        fromColor: myColor,
        fromName: session?.user?.name || "You",
        expiresAtMs: Date.now() + (data.remainingMs ?? TAKEBACK_EXPIRE_MS),
      });
      setLiveAnnouncement("Takeback requested. Waiting up to 15 seconds for opponent.");
      toast.info("Takeback requested", { description: "Waiting for opponent response (15s)." });
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error("Cannot request takeback", {
        description: axiosErr.response?.data?.error ?? "Try again after another move.",
      });
    } finally {
      setIsRequestingTakeback(false);
    }
  }

  async function handleRespondTakeback(accept: boolean) {
    if (isRespondingTakeback) return;
    setIsRespondingTakeback(true);
    try {
      await http.post(`/api/rooms/${roomCode}/takeback`, {
        action: "respond",
        accept,
      });
      if (!accept) {
        setPendingTakeback(null);
        setLiveAnnouncement("You declined the takeback request.");
      }
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error("Takeback response failed", {
        description: axiosErr.response?.data?.error ?? "Please refresh the room.",
      });
    } finally {
      setIsRespondingTakeback(false);
    }
  }

  // Server-verified abandon action (opponent's turn past 3 minutes)
  async function handleDeclareAbandoned() {
    if (isClaimingAbandon || finishedRef.current) return;
    setIsClaimingAbandon(true);
    try {
      await http.post(`/api/rooms/${roomCode}/abandon`);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      toast.error("Cannot declare abandoned yet", {
        description: axiosErr.response?.data?.error ?? "Please wait until 3 minutes elapse.",
      });
    } finally {
      setIsClaimingAbandon(false);
    }
  }

  // Auto-cancel sent draw offer after 10s so neither side sees a stuck offer/notification.
  useEffect(() => {
    if (!drawOfferSent) return;
    const timer = setTimeout(() => {
      drawCancelledAtRef.current = Date.now();
      setDrawOfferSent(false);
      setStatusMessage(null);
      void http
        .post(`/api/rooms/${roomCode}/event`, { type: "draw-cancel" })
        .catch(() => {
          // Best-effort clear; next move/game end also clears drawOfferBy.
        });
    }, 10_000);
    return () => clearTimeout(timer);
  }, [drawOfferSent, roomCode]);

  // Auto-dismiss received draw banner after 10s even if sender disconnects before cancelling.
  useEffect(() => {
    if (!drawOfferReceived) return;
    const startedAt = Date.now();
    queueMicrotask(() => setDrawOfferSecondsLeft(10));
    const tick = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((10_000 - (Date.now() - startedAt)) / 1000));
      setDrawOfferSecondsLeft(remaining);
    }, 500);
    const timer = setTimeout(() => {
      drawCancelledAtRef.current = Date.now();
      setDrawOfferReceived(false);
    }, 10_000);
    return () => {
      clearInterval(tick);
      clearTimeout(timer);
    };
  }, [drawOfferReceived]);

  // Draw offer actions
  async function handleSendDrawOffer() {
    if (drawActionRef.current) return;
    drawActionRef.current = true;
    setDrawOfferSent(true);
    setStatusMessage(null);
    try {
      await http.post(`/api/rooms/${roomCode}/event`, {
        type: "draw-offer",
      });
    } catch (err) {
      console.error("Failed to send draw offer", err);
      setDrawOfferSent(false);
      setStatusMessage(null);
      toast.error("Failed to send draw offer");
    } finally {
      drawActionRef.current = false;
    }
  }

  async function handleAcceptDraw() {
    setDrawOfferReceived(false);
    await finalizeGame("draw", "draw_agreement", () =>
      http.post(`/api/rooms/${roomCode}/event`, {
        type: "draw-response",
        payload: { accepted: true },
      }),
    );
  }

  async function handleDeclineDraw() {
    if (drawActionRef.current) return;
    drawActionRef.current = true;
    drawCancelledAtRef.current = Date.now();
    setDrawOfferReceived(false);
    try {
      await http.post(`/api/rooms/${roomCode}/event`, {
        type: "draw-response",
        payload: { accepted: false },
      });
    } catch (err) {
      console.error("Failed to decline draw", err);
    } finally {
      drawActionRef.current = false;
    }
  }

  // Resignation action — only resigning player calls /finish with reason "resignation"
  async function handleResign() {
    if (!confirmResign) {
      setConfirmResign(true);
      setTimeout(() => setConfirmResign(false), 5000);
      return;
    }
    setConfirmResign(false);
    setEndSoundAlreadyPlayed(true);
    playSound("resign");
    const winner = myColor === "white" ? "black" : "white";
    await finalizeGame(winner, "resignation");
  }

  // Exit match action
  function handleExitGame() {
    if (!confirmExit) {
      setConfirmExit(true);
      setTimeout(() => setConfirmExit(false), 4000);
      return;
    }
    setConfirmExit(false);
    void exitFocusMode();
    onExit();
  }

  function handleCopy(text: string, isLink: boolean) {
    navigator.clipboard
      .writeText(text)
      .then(() => {
        if (isLink) {
          setCopiedLink(true);
          toast.success("Invite link copied!");
          setTimeout(() => setCopiedLink(false), 2000);
        } else {
          setCopiedCode(true);
          toast.success("Room code copied!");
          setTimeout(() => setCopiedCode(false), 2000);
        }
      })
      .catch(() => {
        toast.error("Could not copy to clipboard");
      });
  }

  async function handleSendEmailInvite(e: React.FormEvent) {
    e.preventDefault();
    if (sendingInvite) return;

    const emailErr = validateEmailField(inviteEmail);
    if (emailErr) {
      setInviteFeedback({ type: "error", text: emailErr });
      return;
    }

    const trimmed = inviteEmail.trim();
    setSendingInvite(true);
    setInviteFeedback(null);
    try {
      await http.post(`/api/rooms/${roomCode}/invite`, { email: trimmed });
      setInviteFeedback({
        type: "success",
        text: `Invite sent to ${trimmed}! (If they don't see it, ask them to check Spam/Promotions.)`,
      });
      toast.success("Invite email sent!", {
        description: `${trimmed} · Ask them to check Spam if it isn't in Primary.`,
      });
      setInviteEmail("");
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg =
        axiosErr.response?.data?.error ?? "Email not sent. Please copy the invite link instead.";
      setInviteFeedback({
        type: "error",
        text: msg,
      });
      toast.error("Email not sent", { description: msg });
    } finally {
      setSendingInvite(false);
    }
  }

  useEffect(() => {
    if (room.status !== "waiting" || myRole !== "host") return;
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setLoadingWaitingFriends(true);
    });
    http
      .get<{ friends?: FriendUserSummary[] }>("/api/friends")
      .then(({ data }) => {
        if (!cancelled) setWaitingFriends(data.friends ?? []);
      })
      .catch(() => {
        // Silent best-effort list; email & copy link remain available
      })
      .finally(() => {
        if (!cancelled) setLoadingWaitingFriends(false);
      });
    return () => {
      cancelled = true;
    };
  }, [room.status, myRole]);

  async function handleChallengeWaitingFriend(friend: FriendUserSummary) {
    if (challengingFriendId) return;
    setChallengingFriendId(friend.id);
    try {
      const { data } = await http.post<{ delivered?: boolean }>(
        `/api/friends/${encodeURIComponent(friend.id)}/challenge`,
        { roomCode },
      );
      if (data.delivered === false) {
        toast.info(`${friend.name} is not online right now`, {
          description: "Send them the room link instead, or try again when they are.",
        });
        return;
      }
      setChallengedFriendIds((prev) => ({ ...prev, [friend.id]: true }));
      toast.success(`Challenge sent to ${friend.name}!`, {
        description: "Invite delivered.",
      });
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      toast.error("Could not challenge friend", {
        description: apiErr.response?.data?.error ?? "Please retry or share the room code.",
      });
    } finally {
      setChallengingFriendId(null);
    }
  }

  const lastMoveSquares = useMemo(() => {
    const history = game.history({ verbose: true });
    const last = history[history.length - 1];
    return last ? { from: last.from, to: last.to } : null;
  }, [game, fen]); // eslint-disable-line react-hooks/exhaustive-deps

  // Highlight squares
  const customSquareStyles = useMemo(() => {
    return buildSquareStyles(selectedSquare, game, pendingPromotion, {
      showLegalMoves: localPrefs.showLegalMoves,
      lastMove: localPrefs.highlightLastMove ? lastMoveSquares : null,
      hintMove,
      hintReveal: rules.hintReveal,
    });
  }, [
    game,
    selectedSquare,
    pendingPromotion,
    localPrefs.showLegalMoves,
    localPrefs.highlightLastMove,
    lastMoveSquares,
    hintMove,
    rules.hintReveal,
  ]);

  const opponentColor = myColor === "white" ? "black" : "white";
  const opponentName =
    myRole === "host"
      ? room.guestName || "Opponent (Waiting...)"
      : room.hostName || "Host";
  const inMemoryPgn = useMemo(() => formatSanMovetext(moves), [moves]);
  const savedMatchId = useRoomMatchId(
    roomCode,
    showAnalysisOverlay && gameOverResult !== null && saveStatus === "saved" && Boolean(session?.user),
  );
  const openAnalysisOverlay = useCallback(async () => {
    await exitFocusMode();
    setShowAnalysisOverlay(true);
  }, [exitFocusMode]);

  const isMyTurn =
    (game.turn() === "w" && myColor === "white") || (game.turn() === "b" && myColor === "black");
  const isOpponentTurn = !isMyTurn && room.status === "in_progress" && !gameOverResult && !isAbandoned;
  const isCheck = game.inCheck() && !gameOverResult && !isAbandoned;
  const checkedKingSquare = isCheck ? findCheckedKingSquare(game) : null;
  const currentTurnLabel = game.turn() === "w" ? "White" : "Black";

  const abandonElapsedMs =
    lastMoveAtMs != null ? Math.max(0, nowTickMs - lastMoveAtMs) : 0;
  const abandonRemainingSec = Math.max(
    0,
    Math.ceil((ABANDON_AFTER_MS - abandonElapsedMs) / 1000),
  );
  const canClaimAbandon =
    isOpponentTurn && lastMoveAtMs != null && abandonElapsedMs >= ABANDON_AFTER_MS;

  const canUseHint =
    rules.hintsLimit > 0 &&
    myHintsLeft > 0 &&
    isMyTurn &&
    room.status === "in_progress" &&
    !gameOverResult &&
    !isAbandoned &&
    !isRequestingHint &&
    !hintLoading;

  const canRequestTakeback =
    rules.takebackLimit > 0 &&
    myTakebacksLeft > 0 &&
    room.status === "in_progress" &&
    !gameOverResult &&
    !isAbandoned &&
    !isMyTurn &&
    Boolean(room.prevFen) &&
    !pendingTakeback &&
    cooldownSecondsLeft === 0 &&
    !isRequestingTakeback;

  const hintButtonLabel =
    rules.hintsLimit === 0
      ? "Hint (Off)"
      : hintLoading || isRequestingHint
        ? "Hint..."
        : `Hint (${myHintsLeft} left)`;

  const takebackButtonLabel =
    rules.takebackLimit === 0
      ? "Takeback (Off)"
      : pendingTakeback?.fromColor === myColor
        ? `Pending (${takebackRemainingSec}s)`
        : cooldownSecondsLeft > 0
          ? `Wait ${cooldownSecondsLeft}s`
          : `Takeback (${myTakebacksLeft} left)`;

  const totalAssistsUsed =
    (room.whiteHintsUsed ?? 0) +
    (room.blackHintsUsed ?? 0) +
    (room.whiteTakebacksUsed ?? 0) +
    (room.blackTakebacksUsed ?? 0);

  // Shared memoized board renderer
  const renderBoard = (wrapperStyle?: React.CSSProperties) => (
    <MemoizedChessboard
      boardId={`online-board-${roomCode}`}
      position={fen}
      orientation={myColor}
      squareStyles={customSquareStyles}
      wrapperStyle={wrapperStyle}
      containerRef={containerRef}
      checkedKingSquare={checkedKingSquare}
      checkTriggerKey={fen}
      onPieceDrop={onPieceDrop}
      onSquareClick={onSquareClick}
    />
  );

  // Promotion Selection Modal
  const renderPromotionModal = () => (
    <PromotionModal
      isOpen={!!pendingPromotion}
      color={pendingPromotion?.color || "w"}
      fromSquare={pendingPromotion?.from || ""}
      toSquare={pendingPromotion?.to || ""}
      onSelectPiece={handleSelectPromotionPiece}
      onCancel={() => setPendingPromotion(null)}
    />
  );

  // Accessible Rules Chip + Assist Counters (identical data for desktop/mobile)
  const renderRulesAndCounters = (darkTheme: boolean) => {
    const hasAssists = rules.hintsLimit > 0 || rules.takebackLimit > 0;
    return (
      <div className="w-full flex flex-col gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span
            className={`camp-badge text-[10px] py-0.5 px-2.5 inline-flex items-center gap-1 ${
              isUnrated ? "camp-badge-orange" : "camp-badge-teal"
            }`}
          >
            {isUnrated ? (
              <>
                <AlertTriangle className="w-3 h-3 shrink-0" /> Unrated
              </>
            ) : (
              <>
                <ShieldCheck className="w-3 h-3 shrink-0" /> Rated
              </>
            )}
          </span>
          <span
            className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
              darkTheme
                ? "bg-[var(--surface-well)] border border-amber-900/50 text-amber-200/90"
                : "bg-amber-950/15 text-amber-950"
            }`}
          >
            {rulesChipText}
          </span>
        </div>

        {hasAssists && (
          <div
            className={`grid grid-cols-2 gap-1.5 text-[11px] font-bold rounded-xl px-2.5 py-1.5 ${
              darkTheme
                ? "bg-[var(--surface-well)] border border-amber-900/40 text-amber-100/90"
                : "bg-white/75 border border-amber-950/15 text-gray-900"
            }`}
            aria-label="Assist counters for both players"
          >
            <div className="truncate">
              <span className="opacity-70">You: </span>
              {rules.hintsLimit > 0 && <span>H {myHintsLeft}/{rules.hintsLimit}</span>}
              {rules.hintsLimit > 0 && rules.takebackLimit > 0 && <span> · </span>}
              {rules.takebackLimit > 0 && <span>T {myTakebacksLeft}/{rules.takebackLimit}</span>}
            </div>
            <div className="truncate text-right">
              <span className="opacity-70">{opponentName}: </span>
              {rules.hintsLimit > 0 && <span>H {oppHintsLeft}/{rules.hintsLimit}</span>}
              {rules.hintsLimit > 0 && rules.takebackLimit > 0 && <span> · </span>}
              {rules.takebackLimit > 0 && <span>T {oppTakebacksLeft}/{rules.takebackLimit}</span>}
            </div>
          </div>
        )}
      </div>
    );
  };

  // Takeback Dialog (for opponent) + Pending Status (for requester)
  const renderTakebackDialog = () => (
    <>
      {pendingTakeback && pendingTakeback.fromColor !== myColor && (
        <div
          role="alertdialog"
          aria-live="assertive"
          aria-label="Opponent takeback request"
          className="w-full p-3.5 bg-sky-100 border-2 border-sky-800 rounded-xl space-y-2.5 shadow-[3px_3px_0px_rgba(var(--shadow-hue),0.75)] transition-opacity motion-reduce:transition-none"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs sm:text-sm font-black text-sky-950 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-sky-700 shrink-0" />
              {pendingTakeback.fromName || opponentName} asks to take back their move
            </span>
            <span className="text-xs font-mono font-black text-sky-900 tabular-nums shrink-0">
              {takebackRemainingSec}s
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-sky-200 overflow-hidden">
            <div
              className="h-full bg-sky-700 origin-left transition-transform duration-300 motion-reduce:transition-none"
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, takebackRemainingMs / TAKEBACK_EXPIRE_MS))})`,
              }}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isRespondingTakeback}
              onClick={() => handleRespondTakeback(true)}
              className="camp-btn camp-btn-yellow min-h-[44px] py-2 px-3 text-xs font-black shadow-[1px_1px_0px_rgba(var(--shadow-hue),0.75)] disabled:opacity-50"
            >
              Accept
            </button>
            <button
              type="button"
              disabled={isRespondingTakeback}
              onClick={() => handleRespondTakeback(false)}
              className="camp-btn camp-btn-slate min-h-[44px] py-2 px-3 text-xs font-bold shadow-[1px_1px_0px_rgba(var(--shadow-hue),0.75)] disabled:opacity-50"
            >
              Decline
            </button>
          </div>
        </div>
      )}

      {pendingTakeback && pendingTakeback.fromColor === myColor && (
        <div className="w-full p-2.5 bg-sky-100/90 border border-sky-700 rounded-xl text-xs font-bold text-sky-950 flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            Takeback request sent. Waiting on opponent...
          </span>
          <span className="font-mono font-black tabular-nums">{takebackRemainingSec}s</span>
        </div>
      )}
    </>
  );

  // Draw Offer Banner
  const renderDrawOfferBanner = () =>
    drawOfferReceived ? (
      <div className="w-full p-3.5 bg-purple-100 border-2 border-purple-800 rounded-xl flex items-center justify-between gap-3 shadow-[3px_3px_0px_rgba(var(--shadow-hue),0.75)] animate-in fade-in zoom-in-95 duration-150">
        <span className="text-xs sm:text-sm font-black text-purple-950 flex items-center gap-2">
          <Handshake className="w-5 h-5 text-purple-700" /> Opponent offered a draw!{" "}
          <span className="font-mono text-xs tabular-nums opacity-80">({drawOfferSecondsLeft}s)</span>
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleAcceptDraw}
            className="camp-btn camp-btn-yellow min-h-[44px] py-1.5 px-3 text-xs font-black shadow-[1px_1px_0px_rgba(var(--shadow-hue),0.75)]"
          >
            Accept
          </button>
          <button
            type="button"
            onClick={handleDeclineDraw}
            className="camp-btn camp-btn-slate min-h-[44px] py-1.5 px-3 text-xs font-bold shadow-[1px_1px_0px_rgba(var(--shadow-hue),0.75)]"
          >
            Decline
          </button>
        </div>
      </div>
    ) : null;

  // Status, Takeback, & Disconnect / Abandon Alerts
  const renderAlerts = () => (
    <>
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {renderTakebackDialog()}

      {!opponentOnline && room.status === "in_progress" && !gameOverResult && !isAbandoned && (
        <div className="w-full p-3 bg-amber-500/95 text-amber-950 border border-amber-900 rounded-xl text-xs font-bold space-y-2 shadow-[2px_2px_0px_rgba(var(--shadow-hue),0.75)]">
          <div className="flex items-start gap-2">
            <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {isTimed
                ? "Opponent disconnected. Their clock keeps running, and you win if it reaches zero on their turn."
                : "Opponent disconnected. Disconnects never grant automatic wins; if it remains their turn without a move for 3 minutes, you can declare the game abandoned (no result)."}
            </span>
          </div>
          {!isTimed && isOpponentTurn && lastMoveAtMs != null && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-black tabular-nums">
                {canClaimAbandon
                  ? "3 minutes elapsed — ready to close."
                  : `Abandon available in ${Math.floor(abandonRemainingSec / 60)}:${String(abandonRemainingSec % 60).padStart(2, "0")}`}
              </span>
              {canClaimAbandon && (
                <button
                  type="button"
                  disabled={isClaimingAbandon}
                  onClick={handleDeclareAbandoned}
                  className="camp-btn camp-btn-white min-h-[44px] py-1.5 px-3 text-xs font-black text-amber-950 disabled:opacity-50"
                >
                  {isClaimingAbandon ? "Closing..." : "Declare Abandoned"}
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {statusMessage && (
        <div className="w-full p-2 bg-amber-100 border border-amber-700 rounded-lg text-xs font-bold text-amber-950 text-center">
          {statusMessage}
        </div>
      )}

      {pendingFinishRetry && !gameOverResult && (
        <ErrorBanner
          title="Could not save result"
          message="Your match ended, but saving the result failed."
          onRetry={() => finalizeGame(pendingFinishRetry.result, pendingFinishRetry.reason)}
          retryLabel="Retry"
        />
      )}
    </>
  );

  const renderAbandonedCard = (isOverlay = false) =>
    isAbandoned ? (
      <div
        className={`${
          isOverlay
            ? `absolute inset-x-4 top-1/2 -translate-y-1/2 ${OVERLAY_Z_CLASSES.overlay}`
            : "w-full"
        } camp-card-canvas px-4 py-4 text-center space-y-2`}
      >
        <div className="text-base sm:text-lg font-black text-gray-950">Match Abandoned</div>
        <p className="text-xs font-bold text-amber-900/80">
          Ended cleanly due to inactivity — no winner declared and no Elo rating or match history recorded.
        </p>
        <button
          type="button"
          onClick={onExit}
          className="camp-btn camp-btn-yellow min-h-[44px] text-xs py-2 px-4 font-black inline-flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" /> Back to Lobby
        </button>
      </div>
    ) : null;

  // ══════════════════════════════════════════════════════════════════════════
  // 1. WAITING ROOM VIEW
  // ══════════════════════════════════════════════════════════════════════════
  if (room.status === "waiting") {
    const inviteUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}/play?mode=friend&room=${roomCode}`
        : "";
    const friendFilter = waitingFriendSearch.trim().toLowerCase();
    const filteredWaitingFriends = friendFilter
      ? waitingFriends.filter((f) => f.name.toLowerCase().includes(friendFilter))
      : waitingFriends;

    return (
      <div
        className={
          myRole === "host"
            ? "w-full max-w-5xl mx-auto px-0 sm:px-4 py-2 sm:py-6 min-w-0"
            : "flex flex-col items-center justify-center min-h-[58vh] px-0 sm:px-4 py-2 sm:py-8"
        }
      >
        <div
          className={
            myRole === "host"
              ? "grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_350px] xl:grid-cols-[minmax(0,1fr)_380px] gap-4 sm:gap-5 items-start min-w-0"
              : "w-full max-w-lg mx-auto min-w-0"
          }
        >
          <div className="camp-card-canvas w-full p-5 sm:p-8 text-center animate-in fade-in zoom-in-95 duration-200 min-w-0">
            <div className="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-purple-400 flex items-center justify-center mx-auto mb-3.5 sm:mb-4 text-black shadow-[3px_3px_8px_rgba(28,18,6,0.35)]">
              <Swords className="w-7 h-7 sm:w-8 sm:h-8" />
              <span className="absolute -top-1 -right-1 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-4 w-4 bg-emerald-500" />
              </span>
            </div>

            <span className="camp-badge camp-badge-violet mb-2">PRIVATE ROOM CREATED</span>

            <h2 className="text-xl sm:text-2xl font-black text-gray-950 mb-1">Waiting for Friend</h2>
            <p className="text-xs sm:text-sm text-gray-700 font-medium mb-5 sm:mb-6 leading-relaxed">
              Share this room code or direct link with your friend. The duel will begin automatically the moment they join!
            </p>

            {/* Big Room Code Display (default hidden; toggle Show/Hide Code) */}
            <div
              className="grid grid-cols-6 gap-1.5 sm:gap-2 max-w-[292px] sm:max-w-[336px] mx-auto mb-3"
              aria-label={showRoomCode ? `Room code ${roomCode}` : "Room code hidden"}
            >
              {roomCode.split("").map((char, i) => (
                <div
                  key={i}
                  className="h-11 sm:h-14 bg-amber-100 border-2 border-amber-950/40 rounded-xl flex items-center justify-center text-lg sm:text-2xl font-mono font-black text-amber-950 shadow-[2px_2px_0px_rgba(var(--shadow-hue),0.75)]"
                >
                  {showRoomCode ? char : "•"}
                </div>
              ))}
            </div>

            <div className="mb-4">
              <button
                type="button"
                aria-pressed={showRoomCode}
                aria-label={showRoomCode ? "Hide room code" : "Show room code"}
                onClick={() => setShowRoomCode((prev) => !prev)}
                className="camp-btn camp-btn-white min-h-[44px] !py-1.5 !px-3.5 !text-xs font-black inline-flex items-center justify-center gap-1.5"
              >
                {showRoomCode ? (
                  <>
                    <EyeOff className="w-3.5 h-3.5 shrink-0" /> Hide Code
                  </>
                ) : (
                  <>
                    <Eye className="w-3.5 h-3.5 shrink-0" /> Show Code
                  </>
                )}
              </button>
            </div>

            {/* Action buttons */}
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5 sm:gap-3 mb-5 sm:mb-6">
              <button
                type="button"
                onClick={() => handleCopy(roomCode, false)}
                className="camp-btn camp-btn-yellow min-h-[44px] !py-2.5 !px-3 !text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {copiedCode ? <Check className="w-4 h-4 text-emerald-800 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                <span>{copiedCode ? "Code Copied!" : "Copy Code"}</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopy(inviteUrl, true)}
                className="camp-btn camp-btn-white min-h-[44px] !py-2.5 !px-3 !text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-4 h-4 text-emerald-800 shrink-0" /> : <Share2 className="w-4 h-4 shrink-0" />}
                <span>{copiedLink ? "Link Copied!" : "Copy Invite Link"}</span>
              </button>
            </div>

            {myRole === "host" && (
              <form onSubmit={handleSendEmailInvite} noValidate className="mb-5 sm:mb-6 text-left">
                <label
                  htmlFor="friend-invite-email"
                  className="block text-[11px] font-black uppercase tracking-wider text-amber-950/75 mb-1.5"
                >
                  Or Invite by Email
                </label>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-2">
                  <input
                    id="friend-invite-email"
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value);
                      if (inviteFeedback?.type === "error") setInviteFeedback(null);
                    }}
                    placeholder="friend@example.com"
                    aria-invalid={inviteFeedback?.type === "error"}
                    className={`w-full sm:flex-1 min-w-0 rounded-xl border bg-white/85 px-3.5 py-2.5 sm:py-2 text-sm sm:text-xs font-bold text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 ${
                      inviteFeedback?.type === "error"
                        ? "border-rose-400 ring-2 ring-rose-300"
                        : "border-amber-950/25 focus:ring-purple-400"
                    }`}
                  />
                  <button
                    type="submit"
                    disabled={sendingInvite}
                    className="camp-btn camp-btn-violet min-h-[44px] w-full sm:w-auto !py-2.5 sm:!py-2 !px-4 !text-xs font-black flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap disabled:opacity-50"
                  >
                    {sendingInvite ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{sendingInvite ? "Sending..." : "Send Invite"}</span>
                  </button>
                </div>
                {inviteFeedback?.type === "error" ? (
                  <FieldError message={inviteFeedback.text} />
                ) : (
                  inviteFeedback && (
                    <p className="text-[11px] font-bold mt-1.5 text-emerald-700">
                      {inviteFeedback.text}
                    </p>
                  )
                )}
              </form>
            )}

            {/* Room Specs info pill */}
            <div className="bg-amber-950/10 rounded-xl px-3 py-2.5 text-xs font-bold text-amber-950/80 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 mb-5 sm:mb-6">
              <span className="flex items-center gap-1 whitespace-nowrap">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                {room.timeControl > 0 ? `${room.timeControl / 60}m + ${room.increment}s` : "Casual"}
              </span>
              <span className="hidden sm:inline text-amber-950/35" aria-hidden="true">•</span>
              <span className="whitespace-nowrap">
                Color:{" "}
                <strong className="capitalize">
                  {room.hostColor === "random" ? "Random" : myColor}
                </strong>
              </span>
              <span className="hidden sm:inline text-amber-950/35" aria-hidden="true">•</span>
              <span className="whitespace-nowrap">{rulesChipText}</span>
              <span className="hidden sm:inline text-amber-950/35" aria-hidden="true">•</span>
              <span className="text-emerald-700 flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shrink-0" />
                Waiting...
              </span>
            </div>

            <button
              type="button"
              onClick={onExit}
              className="camp-btn camp-btn-white min-h-[44px] w-full !py-2.5 !px-4 !text-xs font-bold text-gray-700 flex items-center justify-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" /> Cancel and Leave Room
            </button>
          </div>

          {myRole === "host" && (
            <aside
              aria-label="Invite a friend directly"
              className="camp-card-canvas w-full p-5 sm:p-6 text-left space-y-3 lg:sticky lg:top-20 min-w-0"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-black uppercase tracking-wider text-amber-950/85 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[var(--accent-brand)]" /> Invite a Friend Directly
                </h3>
                <Link
                  href="/friends"
                  className="text-xs font-black text-amber-900 underline underline-offset-2 hover:text-black shrink-0"
                >
                  Manage Friends
                </Link>
              </div>

              {!loadingWaitingFriends && waitingFriends.length > 4 && (
                <div className="relative">
                  <Search
                    className="w-4 h-4 text-[var(--ink-placeholder)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={waitingFriendSearch}
                    onChange={(e) => setWaitingFriendSearch(e.target.value)}
                    placeholder="Filter friends..."
                    aria-label="Filter friends"
                    className="clay-inset min-h-[44px] w-full pl-9 pr-3 py-2 text-xs font-bold text-[var(--ink-dark)] placeholder:text-[var(--ink-placeholder)] focus:outline-2 focus:outline-[var(--focus-ring-color)]"
                  />
                </div>
              )}

              {loadingWaitingFriends ? (
                <div className="h-14 rounded-2xl bg-amber-950/10 animate-pulse motion-reduce:animate-none" />
              ) : waitingFriends.length === 0 ? (
                <div className="rounded-2xl bg-amber-950/10 p-4 text-center space-y-2.5">
                  <p className="text-xs font-medium text-amber-950/80">
                    No friends added yet. Add friends to challenge in one tap.
                  </p>
                  <Link
                    href="/friends"
                    className="camp-btn camp-btn-ember min-h-[44px] w-full !py-2 text-xs font-black inline-flex items-center justify-center gap-1.5"
                  >
                    Add Friends
                  </Link>
                </div>
              ) : filteredWaitingFriends.length === 0 ? (
                <p className="rounded-2xl bg-amber-950/10 p-4 text-center text-xs font-bold text-amber-950/75">
                  No friends matching &ldquo;{waitingFriendSearch.trim()}&rdquo;.
                </p>
              ) : (
                <ul className="space-y-2 max-h-[min(55dvh,420px)] overflow-y-auto pr-0.5">
                  {filteredWaitingFriends.map((f) => {
                    const avatar = parseAvatar(f.image, f.name);
                    const sent = Boolean(challengedFriendIds[f.id]);
                    const busy = challengingFriendId === f.id;
                    return (
                      <li
                        key={f.id}
                        className="flex items-center justify-between gap-2.5 rounded-2xl bg-white/80 px-3 py-2.5 border border-amber-950/10 min-w-0"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-black shrink-0 select-none"
                            style={{
                              backgroundColor: avatar.bg,
                              color: avatar.textColor,
                            }}
                            aria-hidden="true"
                          >
                            {avatar.piece}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-black text-gray-950 truncate">
                              {f.name}
                            </p>
                            <p className="text-[11px] font-bold text-amber-900">
                              Elo {f.rating}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={busy || Boolean(challengingFriendId)}
                          onClick={() => void handleChallengeWaitingFriend(f)}
                          aria-label={sent ? `Sent challenge to ${f.name}` : `Challenge ${f.name}`}
                          className={`camp-btn min-h-[44px] !py-1.5 !px-3.5 !text-xs font-black shrink-0 ${
                            sent ? "camp-btn-teal" : "camp-btn-ember"
                          }`}
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : sent ? (
                            <>
                              <Check className="w-3.5 h-3.5" /> Sent
                            </>
                          ) : (
                            <>
                              <Swords className="w-3.5 h-3.5" /> Challenge
                            </>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </aside>
          )}
        </div>
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════
  // 2. SHARED FOCUS MODE (Mobile Portrait / Landscape + Desktop Vignette)
  // ══════════════════════════════════════════════════════════════════════════
  const onlineModalOutcome = isAbandoned ? "abandoned" : gameOverResult;
  const renderGameResultModal = () => (
    <GameResultModal
      mode="online"
      outcome={onlineModalOutcome}
      reason={isAbandoned ? "abandoned" : gameOverReason}
      game={game}
      gameKey={roomCode}
      alreadyFinishedOnMount={alreadyFinishedOnMount}
      playEndSound={!endSoundAlreadyPlayed && !isAbandoned}
      saveStatus={saveStatus}
      ratingChange={ratingChange}
      isSignedIn={Boolean(session?.user)}
      isUnrated={isUnrated}
      unratedReason={unratedReason}
      isAssisted={totalAssistsUsed > 0}
      primaryActionLabel="Back to Lobby"
      onPrimaryAction={onExit}
      onAnalyze={
        !isAbandoned && moves.length > 0 ? () => void openAnalysisOverlay() : undefined
      }
      onExit={onExit}
    />
  );

  if (isFocusMode) {
    const focusToolbarActions: FocusActionItem[] = [
      ...(rules.hintsLimit > 0
        ? [
            {
              key: "hint",
              label: hintButtonLabel,
              icon: <Lightbulb className="w-4 h-4" />,
              onClick: handleRequestHint,
              disabled: !canUseHint,
              tone: "yellow" as const,
              shortcut: "H",
              tooltip: "Calculate private hint (H)",
            },
          ]
        : []),
      ...(rules.takebackLimit > 0
        ? [
            {
              key: "takeback",
              label: takebackButtonLabel,
              icon: <RotateCcw className="w-4 h-4" />,
              onClick: handleRequestTakeback,
              disabled: !canRequestTakeback,
              tone: "default" as const,
              shortcut: "U",
              tooltip: "Request takeback (U)",
            },
          ]
        : []),
      ...(rules.hintsLimit === 0 && rules.takebackLimit === 0
        ? [
            {
              key: "draw",
              label: drawOfferSent ? "Draw Offered" : "Draw",
              icon: <Handshake className="w-4 h-4" />,
              onClick: handleSendDrawOffer,
              disabled:
                drawOfferSent ||
                Boolean(gameOverResult) ||
                isAbandoned ||
                room.status !== "in_progress",
              tone: "default" as const,
              tooltip: "Offer mutual draw",
            },
          ]
        : []),
      {
        key: "moves",
        label: `Moves (${moves.length})`,
        icon: <History className="w-4 h-4" />,
        onClick: () => setShowMobileHistory((prev) => !prev),
        tone: showMobileHistory ? "yellow" : "default",
        shortcut: "M",
        tooltip: "Move history (M)",
      },
    ];

    const focusMenuActions: FocusActionItem[] = [
      ...(rules.hintsLimit > 0 || rules.takebackLimit > 0
        ? [
            {
              key: "draw",
              label: drawOfferSent ? "Draw Offered" : "Offer Draw",
              icon: <Handshake className="w-4 h-4" />,
              onClick: handleSendDrawOffer,
              disabled:
                drawOfferSent ||
                Boolean(gameOverResult) ||
                isAbandoned ||
                room.status !== "in_progress",
              tooltip: "Offer mutual draw",
            },
          ]
        : []),
      {
        key: "resign",
        label: confirmResign ? "Confirm Resign?" : "Resign",
        icon: <Flag className="w-4 h-4" />,
        onClick: handleResign,
        disabled: Boolean(gameOverResult) || isAbandoned || room.status !== "in_progress",
        tone: confirmResign ? "danger" : "default",
        keepMenuOpen: !confirmResign,
        tooltip: "Resign match",
      },
      {
        key: "copy",
        label: copiedCode
          ? "Code Copied!"
          : showRoomCode
            ? `Code: ${roomCode}`
            : "Copy Room Code",
        icon: copiedCode ? (
          <Check className="w-4 h-4 text-emerald-400" />
        ) : (
          <Copy className="w-4 h-4" />
        ),
        onClick: () => handleCopy(roomCode, false),
        tooltip: "Copy room code",
      },
      {
        key: "rules",
        label: "Rules",
        icon: <Lock className="w-4 h-4" />,
        onClick: () => setShowRulesSheet(true),
        tooltip: "View match rules",
      },
      {
        key: "theme",
        label: "Theme",
        icon: <Palette className="w-4 h-4" />,
        onClick: openThemePicker,
        tooltip: "Choose board and page theme",
      },
      {
        key: "report",
        label: "Report a problem",
        icon: <Bug className="w-4 h-4" />,
        onClick: () => openReport({ mode: "friend", roomCode }),
        tooltip: "Report a problem with this match",
      },
      {
        key: "exit",
        label: confirmExit ? "Confirm Exit?" : "Exit Match",
        icon: <LogOut className="w-4 h-4" />,
        onClick: handleExitGame,
        tone: confirmExit ? "danger" : "default",
        keepMenuOpen: !confirmExit && !gameOverResult && room.status === "in_progress",
        tooltip: "Leave room",
      },
    ];

    const hintsSummary =
      rules.hintsLimit > 0 ? `${myHintsLeft} of ${rules.hintsLimit} left` : "Off";
    const takebacksSummary =
      rules.takebackLimit > 0 ? `${myTakebacksLeft} of ${rules.takebackLimit} left` : "Off";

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
          isGameOver={Boolean(gameOverResult || isAbandoned)}
          isCheck={isCheck}
          hasEssentialOverlay={Boolean(
            pendingTakeback?.fromColor === opponentColor ||
              drawOfferReceived ||
              pendingPromotion ||
              gameOverResult ||
              isAbandoned ||
              showRulesSheet ||
              !opponentOnline ||
              pendingFinishRetry,
          )}
          statusChip={
            <span
              className={`camp-badge !text-[11px] !py-0.5 !px-2 inline-flex items-center gap-1 ${
                isUnrated ? "camp-badge-orange" : "camp-badge-teal"
              }`}
            >
              {isUnrated ? (
                <>
                  <AlertTriangle className="w-3 h-3 shrink-0" /> Unrated
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3 h-3 shrink-0" /> Rated
                </>
              )}
            </span>
          }
          topPlayer={
            <PlayerCard
              color={opponentColor}
              name={opponentName}
              isTurn={isOpponentTurn}
              isCompact
              capturedSlot={<SideCapturedPieces summary={captureSummary} side={opponentColor} compact={isMobile} />}
              reserveCapturedSpace
              inputId="opponent-focus"
              accessorySlot={
                isTimed ? (
                  <ChessClock
                    timeMs={opponentColor === "white" ? whiteMs : blackMs}
                    isActive={
                      activeClock === opponentColor &&
                      room.status === "in_progress" &&
                      !gameOverResult
                    }
                    onTimeout={handleTimeout}
                    color={opponentColor}
                    compact={isMobile}
                  />
                ) : undefined
              }
            />
          }
          board={renderBoard(focusBoardStyle)}
          bottomPlayer={
            <PlayerCard
              color={myColor}
              name={session?.user?.name || "You"}
              isTurn={isMyTurn && room.status === "in_progress" && !gameOverResult}
              isCompact
              isYou
              capturedSlot={<SideCapturedPieces summary={captureSummary} side={myColor} compact={isMobile} />}
              reserveCapturedSpace
              inputId="you-focus"
              accessorySlot={
                isTimed ? (
                  <ChessClock
                    timeMs={myColor === "white" ? whiteMs : blackMs}
                    isActive={
                      activeClock === myColor &&
                      room.status === "in_progress" &&
                      !gameOverResult
                    }
                    onTimeout={handleTimeout}
                    color={myColor}
                    compact={isMobile}
                  />
                ) : undefined
              }
            />
          }
          toolbarActions={focusToolbarActions}
          menuActions={focusMenuActions}
          drawerOpen={showMobileHistory}
          onToggleDrawer={() => setShowMobileHistory((prev) => !prev)}
          onShortcutHint={() => {
            if (canUseHint) void handleRequestHint();
          }}
          onShortcutUndo={() => {
            if (canRequestTakeback) void handleRequestTakeback();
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
              <OverlayPortal>
                <div className={`fixed top-14 inset-x-3 ${OVERLAY_Z_CLASSES.toast} max-w-md mx-auto space-y-2 pointer-events-none [&>*]:pointer-events-auto`}>
                  {renderDrawOfferBanner()}
                  {renderAlerts()}
                </div>
              </OverlayPortal>
              {renderPromotionModal()}
              {renderGameResultModal()}
              <ReadOnlyRulesSheet
                isOpen={showRulesSheet}
                mode="online"
                settings={onlineRulesAsSettings}
                subtitle={showRoomCode ? `Room ${roomCode} · ${rulesChipText}` : rulesChipText}
                hintsSummary={hintsSummary}
                undoSummary={takebacksSummary}
                onClose={() => setShowRulesSheet(false)}
              />
              {showAnalysisOverlay && (
                <DynamicAnalysisView
                  pgn={inMemoryPgn}
                  playerColor={myColor}
                  playerName={session?.user?.name || "You"}
                  opponentName={opponentName}
                  matchId={savedMatchId}
                  canPersist={Boolean(session?.user)}
                  result={gameOverResult ?? undefined}
                  resultReason={gameOverReason}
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

  // ══════════════════════════════════════════════════════════════════════════
  // 4. RESPONSIVE PLAY ARENA (Desktop 2-Column + Mobile Single-Column)
  // ══════════════════════════════════════════════════════════════════════════
  return (
    <div
      ref={gameWrapperRef}
      className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 lg:gap-8 transition-all"
    >
      {/* LEFT COLUMN: Chess Board Arena */}
      <div className="flex flex-col items-center gap-2.5 w-full max-w-[min(98vw,560px)] shrink-0">
        {/* Opponent Card with integrated Clock */}
        <PlayerCard
          color={opponentColor}
          name={opponentName}
          isTurn={isOpponentTurn}
          capturedSlot={<SideCapturedPieces summary={captureSummary} side={opponentColor} compact={isMobile} />}
          inputId="opponent"
          accessorySlot={
            isTimed ? (
              <ChessClock
                timeMs={opponentColor === "white" ? whiteMs : blackMs}
                isActive={activeClock === opponentColor && room.status === "in_progress" && !gameOverResult}
                onTimeout={handleTimeout}
                color={opponentColor}
                compact
              />
            ) : undefined
          }
        />

        {/* Board Tray with outer wood coordinates */}
        {renderBoard(DEFAULT_BOARD_WRAPPER_STYLE)}

        {/* Player (You) Card with integrated Clock */}
        <PlayerCard
          color={myColor}
          name={session?.user?.name || "You"}
          isTurn={isMyTurn && room.status === "in_progress" && !gameOverResult}
          isYou
          capturedSlot={<SideCapturedPieces summary={captureSummary} side={myColor} compact={isMobile} />}
          inputId="you"
          accessorySlot={
            isTimed ? (
              <ChessClock
                timeMs={myColor === "white" ? whiteMs : blackMs}
                isActive={activeClock === myColor && room.status === "in_progress" && !gameOverResult}
                onTimeout={handleTimeout}
                color={myColor}
                compact
              />
            ) : undefined
          }
        />

        {/* Mobile-Only Controls Bar (hidden on desktop lg) */}
        <div className="w-full lg:hidden flex flex-col gap-2.5 pt-1">
          {/* Turn status + Check + Moves drawer trigger */}
          <div className="w-full flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`camp-badge text-xs px-3 py-1 ${
                  currentTurnLabel === "White" ? "camp-badge-yellow" : "camp-badge-slate"
                }`}
              >
                ♟ {currentTurnLabel} to move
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

          {opening && <OpeningChip opening={opening} />}

          {/* Rules & Assist Counters (mobile) */}
          {renderRulesAndCounters(false)}

          {/* Alerts on mobile */}
          {renderDrawOfferBanner()}
          {renderAlerts()}

          {/* Mobile Game Result / Abandoned Card */}
          {gameOverResult && (
            <GameResultCard
              result={gameOverResult}
              reason={gameOverReason}
              session={session}
              saveStatus={saveStatus}
              onPlayAgain={onExit}
              onAnalyze={moves.length > 0 ? () => void openAnalysisOverlay() : undefined}
              onExit={onExit}
              ratingChange={ratingChange}
              isUnrated={isUnrated}
              unratedReason={unratedReason}
              isAssisted={totalAssistsUsed > 0}
            />
          )}
          {renderAbandonedCard(false)}

          {/* Mobile Buttons Grid */}
          {(rules.hintsLimit > 0 || rules.takebackLimit > 0) && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canUseHint}
                onClick={handleRequestHint}
                className="camp-btn camp-btn-yellow min-h-[44px] text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Calculate private hint"
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                <span>{hintButtonLabel}</span>
              </button>
              <button
                type="button"
                disabled={!canRequestTakeback}
                onClick={handleRequestTakeback}
                className="camp-btn camp-btn-slate min-h-[44px] text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Request takeback of your last move"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{takebackButtonLabel}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <button
              type="button"
              disabled={drawOfferSent || !!gameOverResult || isAbandoned || room.status !== "in_progress"}
              onClick={handleSendDrawOffer}
              className="camp-btn camp-btn-slate min-h-[44px] text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
              title="Offer mutual draw"
            >
              <Handshake className="w-3.5 h-3.5" />
              <span>{drawOfferSent ? "Offered" : "Draw"}</span>
            </button>

            <button
              type="button"
              disabled={!!gameOverResult || isAbandoned || room.status !== "in_progress"}
              onClick={handleResign}
              className={`camp-btn min-h-[44px] text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 ${
                confirmResign ? "camp-btn-red bg-rose-600 text-white animate-pulse" : "camp-btn-slate"
              }`}
              title="Resign game"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{confirmResign ? "Confirm?" : "Resign"}</span>
            </button>

            <button
              type="button"
              onClick={toggleFocusMode}
              className="camp-btn camp-btn-white min-h-[44px] text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 text-stone-900"
              title="Focus mode (F)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Focus</span>
            </button>

            <button
              type="button"
              onClick={handleExitGame}
              className={`camp-btn min-h-[44px] text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 transition-all ${
                confirmExit ? "camp-btn-red bg-rose-600 text-white animate-pulse" : "camp-btn-slate"
              }`}
              title="Exit game"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{confirmExit ? "Confirm?" : "Exit"}</span>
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
            <div className="flex items-center gap-2">
              <span className="camp-badge camp-badge-violet text-[10px] px-2 py-0.5">
                Friend duel
              </span>
              <div className="flex items-center gap-1 text-[11px] font-mono font-black text-amber-300/90 bg-[var(--surface-well)] border border-amber-900/40 px-2 py-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => handleCopy(roomCode, false)}
                  title="Click to copy room code"
                  className="inline-flex items-center gap-1 hover:text-amber-200 cursor-pointer"
                >
                  <span>{showRoomCode ? roomCode : "••••••"}</span>
                  {copiedCode ? (
                    <Check className="w-3 h-3 text-emerald-400" />
                  ) : (
                    <Copy className="w-3 h-3 opacity-60" />
                  )}
                </button>
                <button
                  type="button"
                  aria-label={showRoomCode ? "Hide room code" : "Show room code"}
                  onClick={() => setShowRoomCode((prev) => !prev)}
                  className="p-0.5 hover:text-amber-200 cursor-pointer"
                >
                  {showRoomCode ? (
                    <EyeOff className="w-3 h-3 opacity-70" />
                  ) : (
                    <Eye className="w-3 h-3 opacity-70" />
                  )}
                </button>
                <span
                  className={`w-2 h-2 rounded-full ml-0.5 ${
                    isConnected ? "bg-emerald-400 shadow-[0_0_6px_var(--accent-emerald-soft)]" : "bg-rose-500"
                  }`}
                  title={isConnected ? "Real-time socket active" : "Reconnecting..."}
                />
              </div>
            </div>
          </div>

          {/* Active Turn Banner */}
          <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[var(--surface-well)] border border-amber-950">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center text-base font-black ${
                  currentTurnLabel === "White"
                    ? "bg-amber-300 text-amber-950"
                    : "bg-[var(--surface-well-deep)] text-amber-100 border border-amber-900/50"
                }`}
                style={{
                  boxShadow:
                    currentTurnLabel === "White"
                      ? "2px 2px 6px rgba(0,0,0,0.3), inset -2px -2px 4px rgba(180,120,30,0.3), inset 2px 2px 4px rgba(255,255,255,0.7)"
                      : "2px 2px 6px rgba(0,0,0,0.4), inset -2px -2px 4px rgba(0,0,0,0.5), inset 2px 2px 4px rgba(255,210,130,0.15)",
                }}
              >
                {currentTurnLabel === "White" ? "♙" : "♟"}
              </div>
              <div>
                <div className="text-sm font-black text-amber-100">
                  {currentTurnLabel}&apos;s Turn
                </div>
                <div className="text-[11px] font-medium text-amber-300/70">
                  {isMyTurn ? "Your turn to move" : `${opponentName}'s turn`}
                </div>
              </div>
            </div>

            {isCheck && (
              <span className="camp-badge camp-badge-red text-xs px-2.5 py-1">
                Check!
              </span>
            )}
          </div>

          {renderRulesAndCounters(true)}
          <OpeningChip opening={opening} dark />
          {renderDrawOfferBanner()}
          {renderAlerts()}
        </div>

        {/* 2. Move Notation Log */}
        <MoveHistory moves={moves} className="flex-1 min-h-[220px]" />

        {/* 3. Action Buttons Panel */}
        <div
          className="rounded-2xl p-3.5 bg-[var(--surface-panel-dark)]/95 border border-[var(--surface-panel-border)]/60 flex flex-col gap-2.5"
          style={{
            boxShadow:
              "4px 4px 14px rgba(24,14,5,0.4), inset -3px -3px 8px rgba(24,14,5,0.3), inset 3px 3px 8px rgba(255,215,130,0.06)",
          }}
        >
          {(rules.hintsLimit > 0 || rules.takebackLimit > 0) && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canUseHint}
                onClick={handleRequestHint}
                className="camp-btn camp-btn-yellow min-h-[44px] text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Calculate private hint"
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                <span>{hintButtonLabel}</span>
              </button>
              <button
                type="button"
                disabled={!canRequestTakeback}
                onClick={handleRequestTakeback}
                className="camp-btn camp-btn-slate min-h-[44px] text-xs py-2 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
                title="Request takeback of your last move"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>{takebackButtonLabel}</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={drawOfferSent || !!gameOverResult || isAbandoned || room.status !== "in_progress"}
              onClick={handleSendDrawOffer}
              className="camp-btn camp-btn-slate min-h-[44px] text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 disabled:opacity-40"
              title="Offer mutual draw"
            >
              <Handshake className="w-3.5 h-3.5" />
              <span>{drawOfferSent ? "Draw Offered" : "Offer Draw"}</span>
            </button>

            <button
              type="button"
              disabled={!!gameOverResult || isAbandoned || room.status !== "in_progress"}
              onClick={handleResign}
              className={`camp-btn min-h-[44px] text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 transition-all disabled:opacity-40 ${
                confirmResign ? "camp-btn-red bg-rose-600 text-white animate-pulse" : "camp-btn-slate"
              }`}
              title="Resign game"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>{confirmResign ? "Confirm Resign?" : "Resign"}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={toggleFocusMode}
              className="camp-btn camp-btn-white min-h-[44px] text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 text-stone-900"
              title="Focus mode (F)"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Focus</span>
            </button>

            <button
              type="button"
              onClick={handleExitGame}
              className={`camp-btn min-h-[44px] text-xs py-2.5 px-3 font-black flex items-center justify-center gap-1.5 transition-all ${
                confirmExit ? "camp-btn-red bg-rose-600 text-white animate-pulse" : "camp-btn-slate"
              }`}
              title="Exit room to modes"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{confirmExit ? "Confirm Exit?" : "Exit Match"}</span>
            </button>
          </div>
        </div>

        {/* Game Result Overlay / Card */}
        {gameOverResult && (
          <GameResultCard
            result={gameOverResult}
            reason={gameOverReason}
            session={session}
            saveStatus={saveStatus}
            onPlayAgain={onExit}
            onAnalyze={moves.length > 0 ? () => void openAnalysisOverlay() : undefined}
            onExit={onExit}
            ratingChange={ratingChange}
            isUnrated={isUnrated}
            unratedReason={unratedReason}
            isAssisted={totalAssistsUsed > 0}
          />
        )}
        {renderAbandonedCard(false)}
      </div>

      {renderGameResultModal()}
      {renderPromotionModal()}
      {showAnalysisOverlay && (
        <DynamicAnalysisView
          pgn={inMemoryPgn}
          playerColor={myColor}
          playerName={session?.user?.name || "You"}
          opponentName={opponentName}
          matchId={savedMatchId}
          canPersist={Boolean(session?.user)}
          result={gameOverResult ?? undefined}
          resultReason={gameOverReason}
          isOverlay
          onClose={() => setShowAnalysisOverlay(false)}
        />
      )}
    </div>
  );
}
