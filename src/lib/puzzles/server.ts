import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { puzzleProgress, savedPuzzles, userPuzzleStats } from "@/db/schema";
import {
  DEFAULT_PUZZLE_RATING,
  type PuzzleAttemptStatus,
  type PuzzleProgressRecord,
  type PuzzleSolvingMode,
  type ThemeStat,
  type UserPuzzleState,
} from "./types";

export async function readUserPuzzleState(userId: string): Promise<UserPuzzleState> {
  const [statsRows, savedRows, progressRows] = await Promise.all([
    db
      .select()
      .from(userPuzzleStats)
      .where(eq(userPuzzleStats.userId, userId))
      .limit(1),
    db
      .select({ puzzleId: savedPuzzles.puzzleId })
      .from(savedPuzzles)
      .where(eq(savedPuzzles.userId, userId))
      .orderBy(desc(savedPuzzles.createdAt)),
    db
      .select()
      .from(puzzleProgress)
      .where(eq(puzzleProgress.userId, userId)),
  ]);

  const stats = statsRows[0];
  const progressById: Record<string, PuzzleProgressRecord> = {};
  for (const row of progressRows) {
    const status: PuzzleAttemptStatus = row.status === "solved" ? "solved" : "failed";
    const mode: PuzzleSolvingMode = row.mode === "coach" ? "coach" : "independent";
    progressById[row.puzzleId] = {
      puzzleId: row.puzzleId,
      status,
      mode,
      attempts: row.attempts,
      hintsUsed: row.hintsUsed ?? 0,
      timeTakenMs: row.timeTakenMs ?? null,
      solvedAt: row.solvedAt ? row.solvedAt.toISOString() : null,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  const rawThemeStats =
    stats?.themeStats && typeof stats.themeStats === "object"
      ? (stats.themeStats as Record<string, ThemeStat>)
      : {};

  return {
    puzzleRating: stats?.puzzleRating ?? DEFAULT_PUZZLE_RATING,
    solvedCount: stats?.solvedCount ?? 0,
    streak: stats?.streak ?? 0,
    independentRating: stats?.independentRating ?? stats?.puzzleRating ?? DEFAULT_PUZZLE_RATING,
    independentSolvedCount: stats?.independentSolvedCount ?? stats?.solvedCount ?? 0,
    independentStreak: stats?.independentStreak ?? stats?.streak ?? 0,
    coachRating: stats?.coachRating ?? DEFAULT_PUZZLE_RATING,
    coachSolvedCount: stats?.coachSolvedCount ?? 0,
    coachStreak: stats?.coachStreak ?? 0,
    themeStats: rawThemeStats,
    savedIds: savedRows.map((r) => r.puzzleId),
    progressById,
  };
}
