import { Chess } from "chess.js";
import {
  ONLINE_MAX_HINTS,
  ONLINE_MAX_UNDOS,
  type HintRevealMode,
  sanitizeForOnline,
} from "./game-settings";

export const TAKEBACK_EXPIRE_MS = 15_000;
export const TAKEBACK_COOLDOWN_MS = 30_000;
export const ABANDON_AFTER_MS = 3 * 60 * 1000;
/** Shortest clock a game may have. Anything less is lost before the first move. */
export const MIN_TIME_CONTROL_SEC = 60;

export type PlayerColor = "white" | "black";

export interface OnlineMatchRules {
  hintsLimit: number;
  takebackLimit: number;
  hintReveal: HintRevealMode;
}

export const DEFAULT_ONLINE_RULES: OnlineMatchRules = {
  hintsLimit: 0,
  takebackLimit: 0,
  hintReveal: "move",
};

/**
 * Clamp arbitrary lobby/API rule input strictly within Phase B online bounds
 * (`0` = Off, `1..ONLINE_MAX_HINTS` / `1..ONLINE_MAX_UNDOS`).
 * Accepts either flat online rules or a Phase A `GameSettings`-shaped object
 * (passing it through `sanitizeForOnline` so `"unlimited"` becomes capped).
 */
export function parseOnlineMatchRules(raw: unknown): OnlineMatchRules {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_ONLINE_RULES };
  }

  const obj = raw as Record<string, unknown>;

  if ("hints" in obj || "undo" in obj) {
    const clampedSettings = sanitizeForOnline(obj as never);
    return {
      hintsLimit:
        clampedSettings.hints.mode === "off"
          ? 0
          : Math.min(ONLINE_MAX_HINTS, Math.max(1, clampedSettings.hints.limit)),
      takebackLimit:
        clampedSettings.undo.mode === "off"
          ? 0
          : Math.min(ONLINE_MAX_UNDOS, Math.max(1, clampedSettings.undo.limit)),
      hintReveal: clampedSettings.hintReveal === "piece" ? "piece" : "move",
    };
  }

  const clampLimit = (value: unknown, max: number): number => {
    if (value === "unlimited" || value === Infinity) {
      return max;
    }
    if (typeof value !== "number" || !Number.isFinite(value)) {
      return 0;
    }
    const rounded = Math.round(value);
    if (rounded <= 0) return 0;
    return Math.min(max, rounded);
  };

  return {
    hintsLimit: clampLimit(obj.hintsLimit, ONLINE_MAX_HINTS),
    takebackLimit: clampLimit(obj.takebackLimit, ONLINE_MAX_UNDOS),
    hintReveal: obj.hintReveal === "piece" ? "piece" : "move",
  };
}

type RatedRules = Pick<OnlineMatchRules, "hintsLimit" | "takebackLimit"> & {
  /** Seconds, 0 for no clock. */
  timeControl?: number;
};

/**
 * Online friend duels are unrated (no Elo change) with hints or takebacks, and
 * without a clock: there, a player who is losing could simply stop moving.
 */
export function isRoomUnrated(rules: RatedRules): boolean {
  return rules.hintsLimit > 0 || rules.takebackLimit > 0 || rules.timeControl === 0;
}

/** Each side must have moved once before a game can change ratings. */
export const MIN_RATED_PLIES = 2;

export type UnratedReason = "unverified" | "too_short";

/** Why a game with rated rules still leaves both ratings alone, or null when it counts. */
export function findUnratedReason(params: {
  plies: number;
  bothVerified: boolean;
}): UnratedReason | null {
  if (!params.bothVerified) return "unverified";
  if (params.plies < MIN_RATED_PLIES) return "too_short";
  return null;
}

/**
 * Allow only safe same-origin relative redirect paths so invite URLs survive sign-in / sign-up safely.
 */
export function sanitizeNextPath(raw: string | null | undefined, fallback = "/"): string {
  if (!raw || typeof raw !== "string") {
    return fallback;
  }
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/")) return fallback;
  // Resolve it the way a browser does: "/\\host", "/<tab>/host" and "/.//host" all leave the site.
  const base = "http://same-origin.invalid";
  let url: URL;
  try {
    url = new URL(trimmed, base);
  } catch {
    return fallback;
  }
  if (url.origin !== base || url.pathname.startsWith("//")) return fallback;
  return `${url.pathname}${url.search}${url.hash}`;
}

export function resolveActiveTurnFromRoom(currentFen: string, pgn?: string | null): PlayerColor {
  const chess = new Chess();
  if (pgn) {
    try {
      chess.loadPgn(pgn);
      return chess.turn() === "w" ? "white" : "black";
    } catch {
      // Fall back to FEN
    }
  }
  chess.load(currentFen);
  return chess.turn() === "w" ? "white" : "black";
}

export interface RoomTakebackSnapshotState {
  status: string;
  takebackLimit: number;
  currentFen: string;
  pgn: string | null;
  prevFen: string | null;
  prevPgn: string | null;
  whiteTakebacksUsed: number;
  blackTakebacksUsed: number;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  version: number;
  takebackRequestBy: string | null;
  takebackExpiresAt: Date | null;
  takebackCooldownUntil: Date | null;
}

export function isPendingTakebackActive(
  room: Pick<RoomTakebackSnapshotState, "takebackRequestBy" | "takebackExpiresAt">,
  nowMs = Date.now(),
): boolean {
  if (!room.takebackRequestBy || !room.takebackExpiresAt) {
    return false;
  }
  return room.takebackExpiresAt.getTime() > nowMs;
}

export function isPendingTakebackExpired(
  room: Pick<RoomTakebackSnapshotState, "takebackRequestBy" | "takebackExpiresAt">,
  nowMs = Date.now(),
): boolean {
  if (!room.takebackRequestBy || !room.takebackExpiresAt) {
    return false;
  }
  return room.takebackExpiresAt.getTime() <= nowMs;
}

export function checkTakebackRequestEligibility(
  room: RoomTakebackSnapshotState,
  requesterColor: PlayerColor,
  nowMs = Date.now(),
): { ok: true } | { ok: false; status: number; error: string } {
  if (room.status !== "in_progress") {
    return { ok: false, status: 409, error: "Game is not in progress" };
  }
  if (room.takebackLimit <= 0) {
    return { ok: false, status: 403, error: "Takebacks are disabled for this match" };
  }

  const used =
    requesterColor === "white" ? room.whiteTakebacksUsed : room.blackTakebacksUsed;
  if (used >= room.takebackLimit) {
    return { ok: false, status: 409, error: "You have no takebacks remaining" };
  }

  if (isPendingTakebackActive(room, nowMs)) {
    return { ok: false, status: 409, error: "A takeback request is already pending" };
  }

  if (room.takebackCooldownUntil && room.takebackCooldownUntil.getTime() > nowMs) {
    const secs = Math.ceil((room.takebackCooldownUntil.getTime() - nowMs) / 1000);
    return {
      ok: false,
      status: 429,
      error: `Please wait ${secs}s before requesting another takeback`,
    };
  }

  if (!room.prevFen) {
    return {
      ok: false,
      status: 409,
      error: "Play a move first before requesting another takeback",
    };
  }

  const activeTurn = resolveActiveTurnFromRoom(room.currentFen, room.pgn);
  if (activeTurn === requesterColor) {
    return {
      ok: false,
      status: 409,
      error: "You can only take back your own last move during your opponent's turn",
    };
  }

  return { ok: true };
}

/**
 * Compute the DB field updates for accepting a pending takeback.
 * Restores only `fen`/`pgn` (and turn implied by them) from the 1-move snapshot,
 * preserves stored `whiteTimeMs`/`blackTimeMs` without refunding thinking time,
 * resets `lastMoveAt = now`, increments `version`, consumes 1 takeback for the requester,
 * clears pending draw offers, and starts the 30s cooldown.
 */
export function buildTakebackAcceptValues(
  room: RoomTakebackSnapshotState,
  requesterColor: PlayerColor,
  now = new Date(),
): {
  currentFen: string;
  pgn: string;
  prevFen: null;
  prevPgn: null;
  whiteTakebacksUsed: number;
  blackTakebacksUsed: number;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  lastMoveAt: Date;
  version: number;
  takebackRequestBy: null;
  takebackExpiresAt: null;
  takebackCooldownUntil: Date;
  drawOfferBy: null;
  drawOfferAcceptedBy: null;
} {
  if (!room.prevFen) {
    throw new Error("No previous move snapshot available to restore");
  }

  return {
    currentFen: room.prevFen,
    pgn: room.prevPgn ?? "",
    prevFen: null,
    prevPgn: null,
    whiteTakebacksUsed:
      requesterColor === "white" ? room.whiteTakebacksUsed + 1 : room.whiteTakebacksUsed,
    blackTakebacksUsed:
      requesterColor === "black" ? room.blackTakebacksUsed + 1 : room.blackTakebacksUsed,
    whiteTimeMs: room.whiteTimeMs,
    blackTimeMs: room.blackTimeMs,
    lastMoveAt: now,
    version: room.version + 1,
    takebackRequestBy: null,
    takebackExpiresAt: null,
    takebackCooldownUntil: new Date(now.getTime() + TAKEBACK_COOLDOWN_MS),
    drawOfferBy: null,
    drawOfferAcceptedBy: null,
  };
}

export function checkAbandonEligibility(params: {
  status: string;
  currentFen: string;
  pgn: string | null;
  lastMoveAt: Date | null;
  claimantColor: PlayerColor;
  /** Seconds, 0 for no clock. */
  timeControl?: number;
  nowMs?: number;
}): { ok: true } | { ok: false; status: number; error: string; remainingMs?: number } {
  const {
    status,
    currentFen,
    pgn,
    lastMoveAt,
    claimantColor,
    timeControl = 0,
    nowMs = Date.now(),
  } = params;
  if (status !== "in_progress") {
    return { ok: false, status: 409, error: "Game is not in progress" };
  }
  // The clock already ends these games. Calling one off would let a losing
  // player escape while the opponent is only thinking.
  if (timeControl > 0) {
    return {
      ok: false,
      status: 409,
      error: "This game has a clock. If your opponent does not return, you win when their time runs out",
    };
  }
  const activeTurn = resolveActiveTurnFromRoom(currentFen, pgn);
  if (activeTurn === claimantColor) {
    return {
      ok: false,
      status: 409,
      error: "You cannot claim abandonment on your own turn",
    };
  }
  if (!lastMoveAt) {
    return {
      ok: false,
      status: 409,
      error: "Match timer has not started yet",
    };
  }
  const elapsed = Math.max(0, nowMs - lastMoveAt.getTime());
  if (elapsed < ABANDON_AFTER_MS) {
    const remainingMs = ABANDON_AFTER_MS - elapsed;
    const secs = Math.ceil(remainingMs / 1000);
    return {
      ok: false,
      status: 409,
      error: `Opponent still has ${secs}s before match can be declared abandoned`,
      remainingMs,
    };
  }
  return { ok: true };
}

export function formatOnlineRulesChip(rules: OnlineMatchRules & { timeControl?: number }): string {
  const parts: string[] = [isRoomUnrated(rules) ? "Unrated" : "Rated"];
  parts.push(rules.hintsLimit > 0 ? `Hints: ${rules.hintsLimit}` : "Hints Off");
  parts.push(rules.takebackLimit > 0 ? `Takeback: ${rules.takebackLimit}` : "Takeback Off");
  if (rules.hintsLimit > 0) {
    parts.push(rules.hintReveal === "piece" ? "Piece Hint" : "Full Move Hint");
  }
  return parts.join(" · ");
}
