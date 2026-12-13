import { Chess } from "chess.js";

export interface RoomClockState {
  status: string;
  hostColor: string;
  timeControl: number;
  currentFen: string;
  pgn: string | null;
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  lastMoveAt: Date | null;
  hostUserId?: string | null;
  guestUserId?: string | null;
  drawOfferBy?: string | null;
  drawOfferAcceptedBy?: string | null;
}

export const TIMEOUT_GRACE_MS = 2500;

/** Load a room's chess position from PGN (when available) or FEN. */
export function loadRoomChess(currentFen: string, pgn?: string | null): Chess {
  const chess = new Chess();
  if (pgn && pgn.trim()) {
    try {
      chess.loadPgn(pgn);
      return chess;
    } catch {
      // Fall back to raw FEN when PGN parsing fails
    }
  }
  chess.load(currentFen);
  return chess;
}

/**
 * Strictly replay stored PGN with chess.js when present so fabricated checkmate
 * or stalemate FENs cannot bypass PGN history checks.
 */
function loadStrictPgnChess(
  currentFen: string,
  pgn?: string | null,
): { ok: true; chess: Chess } | { ok: false; error: string } {
  const chess = new Chess();
  if (pgn && pgn.trim()) {
    try {
      chess.loadPgn(pgn);
      return { ok: true, chess };
    } catch {
      return { ok: false, error: "Stored game PGN is invalid" };
    }
  }
  try {
    chess.load(currentFen);
    return { ok: true, chess };
  } catch {
    return { ok: false, error: "Stored board position is invalid" };
  }
}

/**
 * Compute remaining clock times adjusted for elapsed time since `lastMoveAt`
 * so page reloads and timeout checks see true clock state.
 */
export function getAdjustedRoomClocks(
  room: Pick<
    RoomClockState,
    "status" | "timeControl" | "currentFen" | "pgn" | "whiteTimeMs" | "blackTimeMs" | "lastMoveAt"
  >,
  nowMs = Date.now(),
): {
  whiteTimeMs: number | null;
  blackTimeMs: number | null;
  activeTurn: "white" | "black";
} {
  const chess = loadRoomChess(room.currentFen, room.pgn);
  const activeTurn: "white" | "black" = chess.turn() === "w" ? "white" : "black";

  let whiteTimeMs = room.whiteTimeMs;
  let blackTimeMs = room.blackTimeMs;

  if (room.status === "in_progress" && room.timeControl > 0 && room.lastMoveAt) {
    const elapsed = Math.max(0, nowMs - room.lastMoveAt.getTime());
    const fallbackMs = room.timeControl * 1000;
    if (activeTurn === "white") {
      whiteTimeMs = Math.max(0, (whiteTimeMs ?? fallbackMs) - elapsed);
    } else {
      blackTimeMs = Math.max(0, (blackTimeMs ?? fallbackMs) - elapsed);
    }
  }

  return { whiteTimeMs, blackTimeMs, activeTurn };
}

/**
 * Validate finish claims against authoritative server room state so neither player
 * can claim fabricated checkmates, draws, early timeouts, or opponent resignations.
 */
export function validateFinishOutcome(params: {
  room: RoomClockState;
  result: unknown;
  reason?: unknown;
  claimantColor?: "white" | "black";
  nowMs?: number;
}): { valid: true } | { valid: false; status: number; error: string } {
  const { room, result, reason, claimantColor, nowMs = Date.now() } = params;

  if (result !== "white" && result !== "black" && result !== "draw") {
    return { valid: false, status: 400, error: "Invalid result" };
  }

  const normalizedReason = typeof reason === "string" ? reason.trim() : "";

  if (normalizedReason === "checkmate") {
    const replay = loadStrictPgnChess(room.currentFen, room.pgn);
    if (!replay.ok) {
      return { valid: false, status: 409, error: replay.error };
    }
    if (!replay.chess.isCheckmate()) {
      return { valid: false, status: 409, error: "Position is not checkmate" };
    }
    const expectedWinner = replay.chess.turn() === "w" ? "black" : "white";
    if (result !== expectedWinner) {
      return { valid: false, status: 409, error: "Result does not match checkmate winner" };
    }
    return { valid: true };
  }

  if (normalizedReason === "stalemate" || normalizedReason === "stalemate_or_repetition") {
    const replay = loadStrictPgnChess(room.currentFen, room.pgn);
    if (!replay.ok) {
      return { valid: false, status: 409, error: replay.error };
    }
    if (!replay.chess.isDraw()) {
      return { valid: false, status: 409, error: "Position is not a draw" };
    }
    if (result !== "draw") {
      return { valid: false, status: 409, error: "Draw position must end in a draw" };
    }
    return { valid: true };
  }

  if (normalizedReason === "draw_agreement") {
    if (result !== "draw") {
      return { valid: false, status: 409, error: "Draw agreement must report a draw" };
    }
    const offeredBy = room.drawOfferBy;
    const acceptedBy = room.drawOfferAcceptedBy;
    const isValidOffer =
      (offeredBy === "white" || offeredBy === "black") &&
      (acceptedBy === "white" || acceptedBy === "black") &&
      offeredBy !== acceptedBy;
    if (!isValidOffer) {
      return { valid: false, status: 409, error: "Draw requires a stored accepted draw offer" };
    }
    return { valid: true };
  }

  if (normalizedReason === "timeout") {
    if (room.timeControl <= 0 || !room.lastMoveAt) {
      return { valid: false, status: 409, error: "Game is not timed" };
    }
    const { whiteTimeMs, blackTimeMs, activeTurn } = getAdjustedRoomClocks(room, nowMs);
    const activeRemaining = activeTurn === "white" ? whiteTimeMs : blackTimeMs;
    if (activeRemaining === null || activeRemaining > TIMEOUT_GRACE_MS) {
      return { valid: false, status: 409, error: "Active clock has not expired" };
    }
    const expectedWinner = activeTurn === "white" ? "black" : "white";
    if (result !== expectedWinner) {
      return { valid: false, status: 409, error: "Result does not match timed-out side" };
    }
    return { valid: true };
  }

  if (normalizedReason === "resignation") {
    if (result === "draw") {
      return { valid: false, status: 400, error: "Invalid result for resignation" };
    }
    if (!claimantColor || claimantColor === result) {
      return {
        valid: false,
        status: 403,
        error: "Only the resigning player can submit resignation",
      };
    }
    return { valid: true };
  }

  return { valid: false, status: 400, error: "Invalid finish reason" };
}
