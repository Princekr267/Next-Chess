import { sql } from "drizzle-orm";
import { matches } from "@/db/schema";
import { resolveOpeningFromMoves, type OpeningInfo, type OpeningsMap } from "./openings";

/**
 * Explicit Drizzle projection for match summaries (`GET /api/matches` and `GET /api/user/profile`).
 * Deliberately EXCLUDES `pgn` and `analysis` payloads while exposing `hasPgn`, `openingName`,
 * `moveCount`, and `resultReason`.
 */
export const MATCH_LIST_COLUMNS = {
  id: matches.id,
  userId: matches.userId,
  opponentType: matches.opponentType,
  botDifficulty: matches.botDifficulty,
  playerColor: matches.playerColor,
  player2Name: matches.player2Name,
  opponentUserId: matches.opponentUserId,
  roomCode: matches.roomCode,
  result: matches.result,
  ratingBefore: matches.ratingBefore,
  ratingAfter: matches.ratingAfter,
  openingEco: matches.openingEco,
  openingName: matches.openingName,
  resultReason: matches.resultReason,
  moveCount: matches.moveCount,
  createdAt: matches.createdAt,
  hasPgn: sql<boolean>`(${matches.pgn} is not null)`,
} as const;

/**
 * Server-only helper that dynamically imports `src/data/openings.json` on the Node runtime
 * so client bundles never pull the JSON. Wrapped in try/catch so a missing/corrupt book
 * degrades cleanly to `null` opening metadata instead of failing match saves.
 */
export async function loadServerOpeningsSafe(): Promise<OpeningsMap | null> {
  try {
    const mod = await import("@/data/openings.json");
    return (mod.default ?? mod) as OpeningsMap;
  } catch (err) {
    console.error("[openings] Failed to dynamically import server openings book:", err);
    return null;
  }
}

export async function deriveOpeningOnServer(moves: readonly string[]): Promise<OpeningInfo | null> {
  if (moves.length === 0) return null;
  const book = await loadServerOpeningsSafe();
  if (!book) return null;
  return resolveOpeningFromMoves(moves, book);
}
