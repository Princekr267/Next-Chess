/**
 * Elo rating calculation tailored to Chess.com guidelines:
 * - Standard logistic expected score: 1 / (1 + 10^((R_opp - R_player) / 400))
 * - Dynamic K-factor: K=40 provisional (<30 rated games), K=20 established, K=10 at 2400+
 * - Minimum rating floor of 100
 *
 * See: https://www.chess.com/terms/elo-rating-chess
 *
 * Pure functions only — no database, no React, no side effects.
 */

export type MatchScore = 1 | 0.5 | 0; // win | draw | loss

/** Fallback K-factor when game count is not provided. */
export const DEFAULT_K = 32;

/** Dynamic K-factor tiers aligned with Chess.com / FIDE Elo guidelines. */
export const PROVISIONAL_K = 40;
export const ESTABLISHED_K = 20;
export const MASTER_K = 10;
export const PROVISIONAL_GAMES_THRESHOLD = 30;
export const MASTER_RATING_THRESHOLD = 2400;

/** Minimum rating floor (matching Chess.com's 100 rating floor). */
export const MIN_RATING = 100;

/** The fixed rating used to stand in for an untracked local opponent. */
export const PHANTOM_OPPONENT_RATING = 1200;

/**
 * Selects the K-factor based on player rating and number of rated games played:
 * - `rating >= 2400`: K = 10 (top ratings stay stable)
 * - `gamesPlayed < 30`: K = 40 (provisional players converge quickly)
 * - otherwise: K = 20 (established players)
 */
export function getKFactor(params: { rating: number; gamesPlayed?: number }): number {
  const { rating, gamesPlayed } = params;
  if (rating >= MASTER_RATING_THRESHOLD) return MASTER_K;
  if (gamesPlayed !== undefined && gamesPlayed < PROVISIONAL_GAMES_THRESHOLD) {
    return PROVISIONAL_K;
  }
  return ESTABLISHED_K;
}

/**
 * The probability that the player rated `playerRating` beats an opponent
 * rated `opponentRating`, according to the Elo model.
 * Returns a number between 0 and 1. Equal ratings -> exactly 0.5.
 */
export function expectedScore(playerRating: number, opponentRating: number): number {
  return 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
}

/**
 * Computes the player's new rating after one game, clamped at `MIN_RATING`.
 *
 * @param playerRating   the player's rating before this game
 * @param opponentRating the opponent's rating (or a fixed stand-in rating)
 * @param score          1 for a win, 0.5 for a draw, 0 for a loss
 * @param k              the K-factor; defaults to DEFAULT_K (pass `getKFactor(...)` for dynamic K)
 */
export function calculateNewRating(
  playerRating: number,
  opponentRating: number,
  score: MatchScore,
  k: number = DEFAULT_K,
): number {
  const expected = expectedScore(playerRating, opponentRating);
  const newRating = Math.round(playerRating + k * (score - expected));
  return Math.max(MIN_RATING, newRating);
}

/** Converts your app's "win" | "loss" | "draw" result into an Elo score. */
export function resultToScore(result: "win" | "loss" | "draw"): MatchScore {
  if (result === "win") return 1;
  if (result === "draw") return 0.5;
  return 0;
}
