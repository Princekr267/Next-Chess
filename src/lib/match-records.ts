import { Chess } from "chess.js";
import { resolveOpeningFromMoves, type OpeningsMap } from "./openings";

export const RESULT_REASON_CODES = [
  "checkmate",
  "resignation",
  "timeout",
  "stalemate",
  "threefold_repetition",
  "insufficient_material",
  "fifty_move",
  "draw_agreement",
  "abandoned",
] as const;

export type ResultReasonCode = (typeof RESULT_REASON_CODES)[number];

const RESULT_REASON_SET = new Set<string>(RESULT_REASON_CODES);

export const MAX_CLIENT_PGN_LENGTH = 20_000;
export const MAX_REPLAY_PLIES = 600;

/**
 * Formats a verified move sequence into pure headerless numbered SAN movetext
 * (e.g. `"1. e4 e5 2. Nf3"`), preventing any PGN header tag injection.
 */
export function formatSanMovetext(moves: readonly string[]): string {
  if (moves.length === 0) return "";
  const tokens: string[] = [];
  for (let i = 0; i < moves.length; i += 1) {
    if (i % 2 === 0) {
      tokens.push(`${Math.floor(i / 2) + 1}.`);
    }
    tokens.push(moves[i]);
  }
  return tokens.join(" ");
}

/**
 * Normalizes an incoming reason string into the closed canonical set,
 * mapping `"opponent_resignation"` to `"resignation"` and rejecting unknown strings.
 */
export function normalizeReasonCode(raw: unknown): ResultReasonCode | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return null;
  if (trimmed === "opponent_resignation") return "resignation";
  if (RESULT_REASON_SET.has(trimmed)) {
    return trimmed as ResultReasonCode;
  }
  return null;
}

/**
 * Inspects a replayed `Chess` position to derive a canonical draw reason code
 * in fixed precedence order: stalemate, insufficient_material, threefold_repetition, fifty_move.
 * Returns `null` if the position is not actually a draw under any of these rules.
 */
export function deriveDrawReasonCode(chess: Chess): ResultReasonCode | null {
  if (chess.isStalemate()) return "stalemate";
  if (chess.isInsufficientMaterial()) return "insufficient_material";
  if (chess.isThreefoldRepetition()) return "threefold_repetition";
  if (chess.isDrawByFiftyMoves()) return "fifty_move";
  return null;
}

/**
 * Client-side helper mapping game outcome flags in Bot/Local modes into a canonical code.
 */
export function deriveClientReasonCode(
  chess: Chess,
  options?: { resigned?: boolean; agreedDraw?: boolean },
): ResultReasonCode | null {
  if (options?.resigned) return "resignation";
  if (options?.agreedDraw) return "draw_agreement";
  if (chess.isCheckmate()) return "checkmate";
  return deriveDrawReasonCode(chess);
}

/**
 * Maps existing Bot UI human-readable outcome labels back into canonical codes.
 */
export function mapBotReasonTextToCode(reasonText: string | null | undefined): ResultReasonCode | null {
  if (!reasonText) return null;
  const lower = reasonText.toLowerCase();
  if (lower.includes("resign")) return "resignation";
  if (lower.includes("checkmate")) return "checkmate";
  if (lower.includes("stalemate")) return "stalemate";
  if (lower.includes("threefold") || lower.includes("repetition")) return "threefold_repetition";
  if (lower.includes("insufficient")) return "insufficient_material";
  if (lower.includes("50-move") || lower.includes("fifty")) return "fifty_move";
  return null;
}

export type PgnValidationResult =
  | {
      ok: true;
      pgn: string;
      moves: string[];
      moveCount: number;
      chess: Chess;
    }
  | {
      ok: false;
      reason: "not_string" | "too_long" | "empty" | "custom_fen_disallowed" | "too_many_plies" | "invalid_pgn";
    };

/**
 * Validates and re-serializes a client or stored PGN movetext using `chess.js`
 * (rejecting inputs > 20,000 chars, custom `[FEN]` tags, or > 600 plies)
 * so only clean headerless SAN movetext is ever persisted.
 */
export function validateAndNormalizePgn(rawPgn: unknown): PgnValidationResult {
  if (typeof rawPgn !== "string") {
    return { ok: false, reason: "not_string" };
  }
  if (rawPgn.length > MAX_CLIENT_PGN_LENGTH) {
    return { ok: false, reason: "too_long" };
  }
  if (!rawPgn.trim()) {
    return { ok: false, reason: "empty" };
  }

  const chess = new Chess();
  try {
    chess.loadPgn(rawPgn);
  } catch {
    return { ok: false, reason: "invalid_pgn" };
  }

  const headers = chess.getHeaders();
  if (Object.keys(headers).some((k) => k.toUpperCase() === "FEN" || k.toUpperCase() === "SETUP")) {
    return { ok: false, reason: "custom_fen_disallowed" };
  }

  const moves = chess.history();
  if (moves.length === 0) {
    return { ok: false, reason: "empty" };
  }
  if (moves.length > MAX_REPLAY_PLIES) {
    return { ok: false, reason: "too_many_plies" };
  }

  // Re-replay onto a fresh standard board to guarantee 100% standard start + clean SAN output
  const cleanChess = new Chess();
  for (const san of moves) {
    try {
      cleanChess.move(san);
    } catch {
      return { ok: false, reason: "invalid_pgn" };
    }
  }

  return {
    ok: true,
    pgn: formatSanMovetext(moves),
    moves,
    moveCount: moves.length,
    chess: cleanChess,
  };
}

export interface RoomFinishDerivedData {
  pgn: string | null;
  moveCount: number | null;
  openingEco: string | null;
  openingName: string | null;
  resultReason: ResultReasonCode | null;
}

/**
 * Pure derivation for `/api/rooms/[code]/finish`: replays room PGN, strips any headers,
 * computes move count and opening from the provided book, and resolves canonical draw/finish
 * reason codes without mutating `gameRooms.resultReason`.
 */
export function deriveRoomFinishMatchData(params: {
  roomPgn?: string | null;
  rawReason?: unknown;
  openingsBook?: OpeningsMap | null;
}): RoomFinishDerivedData {
  const { roomPgn, rawReason, openingsBook } = params;
  const validated = roomPgn ? validateAndNormalizePgn(roomPgn) : null;

  let pgn: string | null = null;
  let moveCount: number | null = null;
  let openingEco: string | null = null;
  let openingName: string | null = null;
  let replayedChess: Chess | null = null;

  if (validated && validated.ok) {
    pgn = validated.pgn;
    moveCount = validated.moveCount;
    replayedChess = validated.chess;
    if (openingsBook) {
      const opening = resolveOpeningFromMoves(validated.moves, openingsBook);
      if (opening) {
        openingEco = opening.eco;
        openingName = opening.name;
      }
    }
  }

  let resultReason = normalizeReasonCode(rawReason);
  if (
    !resultReason &&
    typeof rawReason === "string" &&
    rawReason.trim().toLowerCase() === "stalemate_or_repetition" &&
    replayedChess
  ) {
    resultReason = deriveDrawReasonCode(replayedChess);
  }

  return {
    pgn,
    moveCount,
    openingEco,
    openingName,
    resultReason,
  };
}
