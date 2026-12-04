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
}

const TIMEOUT_GRACE_MS = 2500;

/** Load a room's chess position from PGN (when available) or FEN. */
export function loadRoomChess(currentFen: string, pgn?: string | null): Chess {
  const chess = new Chess();
  if (pgn) {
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
 * Validate finish claims against authoritative server room state so clients
 * cannot fabricate checkmates, draws, or early timeouts.
 */
export function validateFinishOutcome(params: {
  room: RoomClockState;
  result: unknown;
  reason?: unknown;
  nowMs?: number;
}): { valid: true } | { valid: false; status: number; error: string } {
  const { room, result, reason, nowMs = Date.now() } = params;

  if (result !== "white" && result !== "black" && result !== "draw") {
    return { valid: false, status: 400, error: "Invalid result" };
  }

  const normalizedReason = typeof reason === "string" ? reason.trim() : "";

  if (normalizedReason === "checkmate") {
    const chess = loadRoomChess(room.currentFen, room.pgn);
    if (!chess.isCheckmate()) {
      return { valid: false, status: 409, error: "Position is not checkmate" };
    }
    const expectedWinner = chess.turn() === "w" ? "black" : "white";
    if (result !== expectedWinner) {
      return { valid: false, status: 409, error: "Result does not match checkmate winner" };
    }
    return { valid: true };
  }

  if (normalizedReason === "stalemate" || normalizedReason === "stalemate_or_repetition") {
    const chess = loadRoomChess(room.currentFen, room.pgn);
    if (!chess.isDraw()) {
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

  if (
    normalizedReason === "resignation" ||
    normalizedReason === "opponent_resignation" ||
    normalizedReason === "opponent_disconnected"
  ) {
    if (result === "draw") {
      return { valid: false, status: 400, error: "Invalid result for resignation/disconnect" };
    }
    return { valid: true };
  }

  return { valid: false, status: 400, error: "Invalid finish reason" };
}
