import type { Chess } from "chess.js";
import type { DifficultyId } from "@/lib/engine/difficulty";

/** Playable bot difficulty levels (excludes "full", which is reserved for hints). */
export type BotDifficultyId = Exclude<DifficultyId, "full">;

export const BOT_DIFFICULTIES: readonly BotDifficultyId[] = [
  "beginner",
  "easy",
  "medium",
  "hard",
  "expert",
] as const;

export interface WhitePerspectiveScore {
  cp?: number;
  mate?: number;
}

/**
 * Convert a UCI search score (reported from `sideToMove`'s perspective)
 * into White-relative coordinates (+ = White ahead, - = Black ahead).
 */
export function toWhitePerspectiveScore(
  score: { scoreCp?: number; mate?: number },
  sideToMove: "w" | "b",
): WhitePerspectiveScore | null {
  const sign = sideToMove === "w" ? 1 : -1;

  if (score.mate !== undefined) {
    const normalized = score.mate * sign;
    return { mate: normalized === 0 ? 0 : normalized };
  }

  if (score.scoreCp !== undefined) {
    const normalized = score.scoreCp * sign;
    return { cp: normalized === 0 ? 0 : normalized };
  }

  return null;
}

/**
 * Format a White-relative score for compact display (e.g. "+1.4", "-0.3", "+M2").
 */
export function formatEvalLabel(score: WhitePerspectiveScore | null): string {
  if (!score) return "—";

  if (score.mate !== undefined) {
    if (score.mate === 0) return "M0";
    return score.mate > 0 ? `+M${score.mate}` : `-M${Math.abs(score.mate)}`;
  }

  if (score.cp !== undefined) {
    const pawns = score.cp / 100;
    if (Math.abs(pawns) < 0.05) return "0.0";
    return pawns > 0 ? `+${pawns.toFixed(1)}` : pawns.toFixed(1);
  }

  return "—";
}

export interface BotGameOutcome {
  result: "win" | "loss" | "draw";
  reason: string;
}

/**
 * Determine the match outcome from the human player's perspective.
 */
export function getBotGameOutcome(
  game: Chess,
  playerColor: "white" | "black",
  resigned: boolean,
): BotGameOutcome | null {
  if (resigned) {
    return { result: "loss", reason: "You resigned." };
  }

  if (!game.isGameOver()) {
    return null;
  }

  if (game.isCheckmate()) {
    const checkmatedColor = game.turn() === "w" ? "white" : "black";
    const playerWon = checkmatedColor !== playerColor;
    return {
      result: playerWon ? "win" : "loss",
      reason: playerWon
        ? "Checkmate! You defeated the bot."
        : "Checkmate! Base Bot wins.",
    };
  }

  if (game.isStalemate()) {
    return { result: "draw", reason: "Draw by stalemate." };
  }
  if (game.isThreefoldRepetition()) {
    return { result: "draw", reason: "Draw by threefold repetition." };
  }
  if (game.isInsufficientMaterial()) {
    return { result: "draw", reason: "Draw by insufficient material." };
  }
  return { result: "draw", reason: "Draw by 50-move rule." };
}

/**
 * Calculate how many half-moves (plies) Undo should roll back so the player
 * lands back on their own turn instead of letting the bot replay immediately.
 */
export function getUndoPlyCount(
  moveCount: number,
  playerColor: "white" | "black",
  isPlayerTurn: boolean,
): number {
  if (!isPlayerTurn) {
    return moveCount >= 1 ? 1 : 0;
  }

  const minMovesBeforeUndo = playerColor === "white" ? 2 : 3;
  return moveCount >= minMovesBeforeUndo ? 2 : 0;
}
