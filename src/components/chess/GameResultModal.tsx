"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import type { Chess } from "chess.js";
import { Handshake, LogOut, RotateCcw, Sparkles, Trophy, Eye } from "lucide-react";
import { OverlayDialog } from "@/components/ui/OverlayPortal";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useTheme } from "@/components/themes/ThemeProvider";
import { useSound } from "@/components/audio/AudioProvider";
import { deriveDrawReasonCode } from "@/lib/match-records";
import type { UnratedReason } from "@/lib/online-room-rules";

export type GameResultMode = "local" | "bot" | "online";
export type GameResultOutcome = "win" | "loss" | "draw" | "abandoned";

const TYPEWRITER_TARGET_MS = 950;
const TYPEWRITER_MIN_STEP_MS = 40;
const SEEN_STORAGE_PREFIX = "next_chess_result_seen_v1:";

const UNRATED_NOTES: Record<UnratedReason, string> = {
  unverified: "Ratings count once both players have verified their email.",
  too_short: "The game ended before both players had moved.",
};

const CONFETTI_PIECES = [
  { left: "10%", dx: "-44px", dy: "-86px", rot: "-220deg", delay: "0ms", color: "var(--base-yellow)" },
  { left: "18%", dx: "-26px", dy: "-104px", rot: "180deg", delay: "40ms", color: "var(--base-teal)" },
  { left: "26%", dx: "-14px", dy: "-92px", rot: "-140deg", delay: "80ms", color: "var(--base-orange)" },
  { left: "34%", dx: "-34px", dy: "-112px", rot: "250deg", delay: "20ms", color: "var(--accent-brand)" },
  { left: "42%", dx: "-10px", dy: "-96px", rot: "-190deg", delay: "110ms", color: "var(--ink-gold)" },
  { left: "50%", dx: "4px", dy: "-116px", rot: "210deg", delay: "10ms", color: "var(--base-yellow)" },
  { left: "58%", dx: "18px", dy: "-98px", rot: "-240deg", delay: "70ms", color: "var(--base-teal)" },
  { left: "66%", dx: "28px", dy: "-110px", rot: "170deg", delay: "30ms", color: "var(--accent-brand)" },
  { left: "74%", dx: "42px", dy: "-88px", rot: "-160deg", delay: "90ms", color: "var(--base-orange)" },
  { left: "82%", dx: "32px", dy: "-102px", rot: "230deg", delay: "50ms", color: "var(--ink-gold)" },
  { left: "90%", dx: "48px", dy: "-84px", rot: "-210deg", delay: "120ms", color: "var(--base-yellow)" },
  { left: "46%", dx: "-22px", dy: "-78px", rot: "150deg", delay: "140ms", color: "var(--base-teal)" },
] as const;

export function formatGameResultHeadline(params: {
  mode: GameResultMode;
  outcome: GameResultOutcome;
  winnerColor?: "white" | "black" | null;
}): string {
  const { mode, outcome, winnerColor } = params;
  if (outcome === "abandoned") return "Match Abandoned";
  if (outcome === "draw") return "Draw";
  if (mode === "local") {
    return winnerColor === "black" ? "Black Wins!" : "White Wins!";
  }
  return outcome === "win" ? "You Win!" : "You Lose";
}

export function formatGameResultReason(
  rawReason?: string | null,
  game?: Chess | null,
): string | null {
  const normalized = rawReason?.trim().toLowerCase() ?? "";

  const fromBoard = (): string | null => {
    if (!game) return null;
    if (game.isCheckmate()) return "by checkmate";
    const drawCode = deriveDrawReasonCode(game);
    if (drawCode === "stalemate") return "by stalemate";
    if (drawCode === "insufficient_material") return "by insufficient material";
    if (drawCode === "threefold_repetition") return "by threefold repetition";
    if (drawCode === "fifty_move") return "by fifty-move rule";
    return null;
  };

  if (normalized === "checkmate") return "by checkmate";
  if (normalized === "stalemate") return "by stalemate";
  if (normalized === "insufficient_material") return "by insufficient material";
  if (normalized === "threefold_repetition") return "by threefold repetition";
  if (normalized === "fifty_move") return "by fifty-move rule";
  if (normalized === "draw_agreement") return "by agreement";
  if (normalized === "resignation" || normalized === "opponent_resignation") return "by resignation";
  if (normalized === "timeout") return "by timeout";
  if (normalized === "abandoned") return "by inactivity";
  if (normalized === "stalemate_or_repetition") {
    return fromBoard() ?? "by draw rule";
  }

  if (normalized.includes("checkmate")) return "by checkmate";
  if (normalized.includes("stalemate")) return "by stalemate";
  if (normalized.includes("insufficient")) return "by insufficient material";
  if (normalized.includes("threefold") || normalized.includes("repetition")) {
    return "by threefold repetition";
  }
  if (normalized.includes("fifty") || normalized.includes("50-move")) {
    return "by fifty-move rule";
  }
  if (normalized.includes("agreed") || normalized.includes("agreement")) {
    return "by agreement";
  }
  if (normalized.includes("resign")) return "by resignation";
  if (normalized.includes("timeout") || normalized.includes("time out")) {
    return "by timeout";
  }
  if (normalized.includes("abandon") || normalized.includes("inactivity")) {
    return "by inactivity";
  }

  return fromBoard();
}

function readSeenFromStorage(key: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(`${SEEN_STORAGE_PREFIX}${key}`) === "1";
  } catch {
    return false;
  }
}

function writeSeenToStorage(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(`${SEEN_STORAGE_PREFIX}${key}`, "1");
  } catch {
    // Ignore storage quota or restricted-context errors
  }
}

export interface GameResultModalProps {
  mode: GameResultMode;
  outcome: GameResultOutcome | null;
  winnerColor?: "white" | "black" | null;
  reason?: string | null;
  game?: Chess | null;
  /** Unique identifier for the current game session so the modal opens once per finished game. */
  gameKey: string;
  /** Set true when the page/component mounted with an already-finished game (e.g. refresh). */
  alreadyFinishedOnMount?: boolean;
  /** Plays the end-of-game sound through the shared sfxBus when the modal opens. */
  playEndSound?: boolean;
  saveStatus?: "idle" | "saving" | "saved" | "error";
  ratingChange?: { before: number; after: number } | null;
  isSignedIn?: boolean;
  isAssisted?: boolean;
  isUnrated?: boolean;
  unratedReason?: UnratedReason | null;
  primaryActionLabel?: string;
  onPrimaryAction: () => void;
  onRematch?: () => void;
  onAnalyze?: () => void;
  onExit?: () => void;
  onClose?: () => void;
}

export function GameResultModal({
  mode,
  outcome,
  winnerColor = null,
  reason = null,
  game = null,
  gameKey,
  alreadyFinishedOnMount = false,
  playEndSound = true,
  saveStatus = "idle",
  ratingChange = null,
  isSignedIn = false,
  isAssisted = false,
  isUnrated: unratedRules = false,
  unratedReason = null,
  primaryActionLabel,
  onPrimaryAction,
  onRematch,
  onAnalyze,
  onExit,
  onClose,
}: GameResultModalProps) {
  const titleId = useId();
  const viewBoardRef = useRef<HTMLButtonElement>(null);
  const { reduceMotion } = useReduceMotionPreference();
  const { reduceEffects } = useTheme();
  const { playSound } = useSound();
  const playSoundRef = useRef(playSound);

  useEffect(() => {
    playSoundRef.current = playSound;
  }, [playSound]);

  const noMotion = reduceMotion || reduceEffects;
  const isUnrated = unratedRules || unratedReason !== null;
  const activeKey = outcome ? `${mode}:${gameKey}` : null;

  const soundPlayedKeysRef = useRef<Set<string>>(new Set());
  const [modalState, setModalState] = useState<{
    lastKey: string | null;
    open: boolean;
    seen: ReadonlySet<string>;
    confettiDoneKey: string | null;
  }>(() => ({
    lastKey: null,
    open: false,
    seen: new Set(),
    confettiDoneKey: null,
  }));
  const [typedState, setTypedState] = useState<{ key: string | null; count: number }>({
    key: null,
    count: 0,
  });

  // Derive open/seen transitions during render (React's adjusting-state-on-prop-change pattern):
  // opens synchronously once per finished game key; never reopens on re-render, polling, or refresh.
  if (activeKey !== modalState.lastKey) {
    if (!activeKey) {
      setModalState((prev) => ({ ...prev, lastKey: null, open: false }));
    } else {
      const seenAlready =
        alreadyFinishedOnMount ||
        modalState.seen.has(activeKey) ||
        readSeenFromStorage(activeKey);
      const nextSeen = new Set(modalState.seen);
      nextSeen.add(activeKey);
      setModalState({
        lastKey: activeKey,
        open: !seenAlready,
        seen: nextSeen,
        confettiDoneKey: null,
      });
    }
  }

  const isOpen = Boolean(outcome) && activeKey === modalState.lastKey && modalState.open;
  const headline = outcome
    ? formatGameResultHeadline({ mode, outcome, winnerColor })
    : "";
  const reasonLine = outcome ? formatGameResultReason(reason, game) : null;
  const showConfetti =
    isOpen && outcome === "win" && !noMotion && modalState.confettiDoneKey !== activeKey;
  const visibleChars = noMotion
    ? headline.length
    : typedState.key === activeKey
      ? typedState.count
      : 0;

  // External side effects only: persist seen key and play synthesized sound once via sfxBus.
  useEffect(() => {
    if (!activeKey || !outcome) return;
    writeSeenToStorage(activeKey);

    if (
      isOpen &&
      playEndSound &&
      outcome !== "abandoned" &&
      !soundPlayedKeysRef.current.has(activeKey)
    ) {
      soundPlayedKeysRef.current.add(activeKey);
      const event =
        outcome === "win" ? "gameWin" : outcome === "loss" ? "gameLose" : "gameDraw";
      playSoundRef.current(event);
    }
  }, [activeKey, isOpen, outcome, playEndSound]);

  // Letter-by-letter title reveal (~1 second total), skipped immediately under reduced motion/effects.
  useEffect(() => {
    if (!isOpen || !activeKey || !headline || noMotion) {
      return;
    }

    const stepMs = Math.max(
      TYPEWRITER_MIN_STEP_MS,
      Math.round(TYPEWRITER_TARGET_MS / Math.max(1, headline.length)),
    );
    let count = 0;
    const interval = setInterval(() => {
      count += 1;
      setTypedState({ key: activeKey, count });
      if (count >= headline.length) {
        clearInterval(interval);
      }
    }, stepMs);

    return () => clearInterval(interval);
  }, [activeKey, headline, isOpen, noMotion]);

  // Remove confetti elements after the one-shot burst finishes.
  useEffect(() => {
    if (!showConfetti || !activeKey) return;
    const timer = setTimeout(() => {
      setModalState((prev) => ({ ...prev, confettiDoneKey: activeKey }));
    }, 1600);
    return () => clearTimeout(timer);
  }, [activeKey, showConfetti]);

  function handleClose() {
    setModalState((prev) => ({ ...prev, open: false, confettiDoneKey: prev.lastKey }));
    onClose?.();
  }

  function handleAction(cb: () => void) {
    setModalState((prev) => ({ ...prev, open: false, confettiDoneKey: prev.lastKey }));
    cb();
  }

  if (!outcome || !isOpen) return null;

  const isWin = outcome === "win";
  const isLoss = outcome === "loss";
  const delta = ratingChange ? ratingChange.after - ratingChange.before : null;
  const primaryLabel =
    primaryActionLabel ?? (mode === "online" ? "Back to Lobby" : "New Game");
  const panelAnimClass = noMotion
    ? ""
    : isWin
      ? "grm-enter-win"
      : isLoss
        ? "grm-enter-loss"
        : "grm-enter-draw";

  const displayedTitle = headline.slice(0, visibleChars);

  return (
    <OverlayDialog
      isOpen={isOpen}
      onClose={handleClose}
      role="dialog"
      ariaLabelledBy={titleId}
      initialFocusRef={viewBoardRef}
      layoutClassName="open:flex items-center justify-center bg-[var(--surface-backdrop)] p-3"
    >
      <div
        className={`grm-panel relative w-[min(100%,360px)] overflow-hidden camp-card-canvas p-5 text-center ${panelAnimClass}`}
        data-outcome={outcome}
      >
        {showConfetti && (
          <div className="grm-confetti" aria-hidden="true">
            {CONFETTI_PIECES.map((piece, idx) => (
              <span
                key={idx}
                className="grm-confetti-piece"
                style={
                  {
                    left: piece.left,
                    backgroundColor: piece.color,
                    animationDelay: piece.delay,
                    "--grm-dx": piece.dx,
                    "--grm-dy": piece.dy,
                    "--grm-rot": piece.rot,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        <div className="relative z-[1] flex flex-col items-center">
          <div
            className={`mb-2.5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[var(--surface-canvas-border)] ${
              isWin
                ? "bg-[var(--base-yellow)] text-[var(--ink-warm-accent)]"
                : isLoss
                  ? "bg-[var(--surface-well)] text-[var(--ink-light)]"
                  : "bg-[var(--surface-canvas-bottom)] text-[var(--ink-dark)]"
            } ${!noMotion && isWin ? "grm-trophy-pop" : ""}`}
            aria-hidden="true"
          >
            {isWin ? (
              <Trophy className="h-6 w-6" />
            ) : outcome === "draw" ? (
              <Handshake className="h-6 w-6" />
            ) : outcome === "abandoned" ? (
              <LogOut className="h-6 w-6" />
            ) : (
              <RotateCcw className="h-5 w-5" />
            )}
          </div>

          <h2
            id={titleId}
            className="min-h-[2.25rem] text-2xl font-black leading-tight text-[var(--ink-dark)]"
          >
            <span className="sr-only">{headline}</span>
            <span aria-hidden="true">{displayedTitle}</span>
          </h2>

          {reasonLine && (
            <p className="mt-1 text-sm font-bold text-[var(--ink-muted)]">{reasonLine}</p>
          )}

          {(isAssisted || isUnrated) && (
            <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5">
              {isUnrated && (
                <span className="camp-badge camp-badge-orange text-[10px] py-0.5 px-2.5">
                  Unrated · No Elo change
                </span>
              )}
              {isAssisted && (
                <span className="camp-badge camp-badge-orange text-[10px] py-0.5 px-2.5">
                  Assisted game
                </span>
              )}
            </div>
          )}

          {unratedReason && (
            <p className="mt-2 text-xs font-medium text-[var(--ink-muted)]">
              {UNRATED_NOTES[unratedReason]}
            </p>
          )}

          {outcome === "abandoned" && (
            <p className="mt-2 text-xs font-medium text-[var(--ink-muted)]">
              No winner declared and no rating change recorded.
            </p>
          )}

          {outcome !== "abandoned" && isSignedIn && saveStatus === "saving" && (
            <p className="mt-2.5 text-xs font-semibold text-[var(--ink-muted)]">
              Saving match &amp; rating…
            </p>
          )}

          {outcome !== "abandoned" && ratingChange && delta !== null && (
            <div
              className={`mt-2.5 inline-flex items-center gap-2 rounded-full border border-[var(--surface-canvas-border)] bg-[var(--surface-canvas-bottom)] px-3.5 py-1 text-xs font-black tabular-nums ${
                !noMotion ? "grm-rating-in" : ""
              }`}
              data-testid="game-result-rating"
            >
              <span className="text-[var(--ink-muted)]">Rating</span>
              <span className="text-[var(--ink-dark)]">
                {ratingChange.before} → {ratingChange.after}
              </span>
              <span
                className={
                  delta >= 0
                    ? "text-[var(--ink-warm-accent)]"
                    : "text-[var(--ink-danger)]"
                }
              >
                ({delta >= 0 ? `+${delta}` : delta})
              </span>
            </div>
          )}

          {outcome !== "abandoned" && isSignedIn && saveStatus === "error" && (
            <p className="mt-2 text-xs font-bold text-[var(--ink-danger)]">
              Could not save match — you can retry from below the board.
            </p>
          )}

          <div className="mt-4 flex w-full flex-col gap-2">
            {onRematch ? (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleAction(onRematch)}
                  className="camp-btn camp-btn-yellow min-h-[44px] w-full text-xs font-black inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Rematch</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleAction(onPrimaryAction)}
                  className="camp-btn camp-btn-white min-h-[44px] w-full text-xs font-black inline-flex items-center justify-center gap-1.5"
                >
                  <span>{primaryLabel}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleAction(onPrimaryAction)}
                className="camp-btn camp-btn-yellow min-h-[44px] w-full text-sm font-black inline-flex items-center justify-center gap-1.5"
              >
                <RotateCcw className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{primaryLabel}</span>
              </button>
            )}

            <div className={`grid gap-2 ${onAnalyze ? "grid-cols-2" : "grid-cols-1"}`}>
              {onAnalyze && (
                <button
                  type="button"
                  onClick={() => handleAction(onAnalyze)}
                  className="camp-btn camp-btn-teal min-h-[44px] w-full text-xs font-black inline-flex items-center justify-center gap-1.5"
                >
                  <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Analyze</span>
                </button>
              )}
              <button
                ref={viewBoardRef}
                type="button"
                onClick={handleClose}
                className="camp-btn camp-btn-slate min-h-[44px] w-full text-xs font-black inline-flex items-center justify-center gap-1.5"
              >
                <Eye className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>View Board</span>
              </button>
            </div>

            {onExit && mode !== "online" && (
              <button
                type="button"
                onClick={() => handleAction(onExit)}
                className="camp-btn camp-btn-white min-h-[44px] w-full text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Exit Game</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </OverlayDialog>
  );
}
