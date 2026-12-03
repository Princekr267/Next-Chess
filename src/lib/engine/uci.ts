/**
 * Pure UCI (Universal Chess Interface) protocol helpers.
 *
 * Keeping these functions pure (no Web Worker, no DOM, no side effects)
 * makes them easy to understand and fast to unit-test in isolation.
 */

export type PromotionPiece = "q" | "r" | "b" | "n";

export interface UciMove {
  from: string;
  to: string;
  promotion?: PromotionPiece;
  /** Original 4- or 5-character UCI move string (e.g. "e2e4" or "e7e8q"). */
  uci: string;
}

export interface UciScore {
  /**
   * Centipawn evaluation from the SIDE-TO-MOVE's perspective.
   * Positive = the player whose turn it is in the FEN is ahead.
   * Negative = the player whose turn it is in the FEN is behind.
   */
  cp?: number;
  /**
   * Mate-in-N moves from the SIDE-TO-MOVE's perspective.
   * Positive = the side to move can force mate in N moves.
   * Negative = the side to move is getting mated in |N| moves.
   */
  mate?: number;
}

export type GoLimit =
  | { type: "movetime"; movetimeMs: number }
  | { type: "depth"; depth: number };

const UCI_MOVE_PATTERN = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/;

/**
 * Parse a UCI "bestmove" line into a structured move object.
 *
 * Examples:
 * - "bestmove e2e4"             -> { from: "e2", to: "e4", uci: "e2e4" }
 * - "bestmove e2e4 ponder e7e5" -> { from: "e2", to: "e4", uci: "e2e4" }
 * - "bestmove e7e8q"            -> { from: "e7", to: "e8", promotion: "q", uci: "e7e8q" }
 * - "bestmove (none)"           -> null (no legal moves, e.g. checkmate/stalemate)
 */
export function parseBestMove(line: string): UciMove | null {
  const trimmed = line.trim();
  const bestMoveMatch = /^bestmove\s+(\S+)/.exec(trimmed);
  if (!bestMoveMatch) {
    return null;
  }

  const rawMove = bestMoveMatch[1].toLowerCase();
  if (rawMove === "(none)" || rawMove === "0000") {
    return null;
  }

  const squareMatch = UCI_MOVE_PATTERN.exec(rawMove);
  if (!squareMatch) {
    return null;
  }

  const [, from, to, promotion] = squareMatch;
  const move: UciMove = {
    from,
    to,
    uci: rawMove,
  };

  if (promotion) {
    move.promotion = promotion as PromotionPiece;
  }

  return move;
}

/**
 * Parse the evaluation score from a UCI "info" line.
 *
 * NOTE: UCI scores are always reported from the SIDE-TO-MOVE's perspective,
 * NOT always from White's perspective. When converting to White-relative eval
 * in the UI later, flip the sign if it is Black's turn.
 *
 * Examples:
 * - "info depth 12 seldepth 16 score cp 34 nodes 1234" -> { cp: 34 }
 * - "info depth 8 score mate -3 pv h5f7"              -> { mate: -3 }
 * - "info string Network replica 1..."                -> null
 */
export function parseInfoScore(line: string): UciScore | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith("info ") || trimmed.startsWith("info string")) {
    return null;
  }

  const scoreMatch = /\bscore\s+(cp|mate)\s+(-?\d+)\b/.exec(trimmed);
  if (!scoreMatch) {
    return null;
  }

  const [, kind, rawValue] = scoreMatch;
  const value = Number.parseInt(rawValue, 10);
  if (Number.isNaN(value)) {
    return null;
  }

  if (kind === "cp") {
    return { cp: value };
  }
  return { mate: value };
}

/**
 * Build a UCI "position fen ..." command from a FEN string.
 */
export function buildPositionCommand(fen: string): string {
  const trimmed = fen.trim();
  if (!trimmed) {
    throw new Error("FEN cannot be empty.");
  }
  return `position fen ${trimmed}`;
}

/**
 * Build a UCI "go movetime <ms>" command.
 */
export function buildGoMovetimeCommand(movetimeMs: number): string {
  if (!Number.isFinite(movetimeMs) || movetimeMs <= 0) {
    throw new Error(`Invalid movetimeMs: ${movetimeMs}`);
  }
  return `go movetime ${Math.round(movetimeMs)}`;
}

/**
 * Build a UCI "go depth <n>" command.
 */
export function buildGoDepthCommand(depth: number): string {
  if (!Number.isFinite(depth) || depth <= 0) {
    throw new Error(`Invalid depth: ${depth}`);
  }
  return `go depth ${Math.round(depth)}`;
}

/**
 * Build either a "go depth" or "go movetime" command from a SearchLimit.
 */
export function buildGoCommand(limit: GoLimit): string {
  if (limit.type === "depth") {
    return buildGoDepthCommand(limit.depth);
  }
  return buildGoMovetimeCommand(limit.movetimeMs);
}
