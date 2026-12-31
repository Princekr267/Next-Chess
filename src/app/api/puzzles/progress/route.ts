import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { puzzleProgress, user, userPuzzleStats } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { getPuzzleById } from "@/lib/puzzles/catalog";
import { computeNextPuzzleRating } from "@/lib/puzzles/recommender";
import { readUserPuzzleState } from "@/lib/puzzles/server";
import { updateThemeStats } from "@/lib/puzzles/storage";
import { DEFAULT_PUZZLE_RATING, type ThemeStat } from "@/lib/puzzles/types";

export const runtime = "nodejs";

const progressSchema = z.strictObject({
  puzzleId: z.string().trim().min(1).max(32),
  outcome: z.enum(["solved_clean", "solved_retry", "failed"]),
  mode: z.enum(["independent", "coach"]).optional(),
  hintsUsed: z.number().int().min(0).max(3).optional(),
  timeTakenMs: z.number().int().min(0).max(3_600_000).nullable().optional(),
});

export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return jsonError(401, "Not signed in");
  }

    const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.puzzlesWrite);
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSec);
    }

  const parsed = await readJson(req, progressSchema);
  if (!parsed.ok) return parsed.response;

  const {
    puzzleId,
    outcome,
    mode = "independent",
    hintsUsed = 0,
    timeTakenMs = null,
  } = parsed.data;
  const puzzle = getPuzzleById(puzzleId);
  if (!puzzle) {
    return jsonError(404, "Puzzle not found");
  }

  const userId = session.user.id;
  const isSolved = outcome === "solved_clean" || outcome === "solved_retry";
  const isClean = outcome === "solved_clean";

  await db.transaction(async (tx) => {
    // One answer at a time per player, so two sent together cannot overwrite each other.
    await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
    const existingStatsRows = await tx
      .select()
      .from(userPuzzleStats)
      .where(eq(userPuzzleStats.userId, userId))
      .limit(1);
    const existingProgressRows = await tx
      .select()
      .from(puzzleProgress)
      .where(and(eq(puzzleProgress.userId, userId), eq(puzzleProgress.puzzleId, puzzleId)))
      .limit(1);

    const prevStats = existingStatsRows[0];
    const prevProgress = existingProgressRows[0];

    const wasAlreadySolved = prevProgress?.status === "solved";
    const nextStatus = wasAlreadySolved || isSolved ? "solved" : "failed";
    const newlySolved = !wasAlreadySolved && nextStatus === "solved";

    const prevIndRating = prevStats?.independentRating ?? DEFAULT_PUZZLE_RATING;
    const prevCoachRating = prevStats?.coachRating ?? DEFAULT_PUZZLE_RATING;

    // Replaying a solved puzzle is practice: the answer is known, so it earns nothing.
    const counts = !wasAlreadySolved;
    const nextIndRating =
      counts && mode === "independent"
        ? computeNextPuzzleRating({
            currentRating: prevIndRating,
            puzzleRating: puzzle.rating,
            outcome,
            solvedCount: prevStats?.independentSolvedCount ?? 0,
          })
        : prevIndRating;

    const nextCoachRating =
      counts && mode === "coach"
        ? computeNextPuzzleRating({
            currentRating: prevCoachRating,
            puzzleRating: puzzle.rating,
            outcome,
            solvedCount: prevStats?.coachSolvedCount ?? 0,
          })
        : prevCoachRating;

    const nextIndSolved =
      (prevStats?.independentSolvedCount ?? 0) + (mode === "independent" && newlySolved ? 1 : 0);
    const nextCoachSolved =
      (prevStats?.coachSolvedCount ?? 0) + (mode === "coach" && newlySolved ? 1 : 0);

    const nextIndStreak =
      counts && mode === "independent"
        ? isClean
          ? (prevStats?.independentStreak ?? 0) + 1
          : outcome === "failed"
            ? 0
            : (prevStats?.independentStreak ?? 0)
        : (prevStats?.independentStreak ?? 0);

    const nextCoachStreak =
      counts && mode === "coach"
        ? isClean
          ? (prevStats?.coachStreak ?? 0) + 1
          : outcome === "failed"
            ? 0
            : (prevStats?.coachStreak ?? 0)
        : (prevStats?.coachStreak ?? 0);

    const prevThemeStats =
      prevStats?.themeStats && typeof prevStats.themeStats === "object"
        ? (prevStats.themeStats as Record<string, ThemeStat>)
        : {};
    const nextThemeStats = updateThemeStats(prevThemeStats, puzzle.themes, isSolved, isClean);

    const now = new Date();

    if (prevProgress) {
      await tx
        .update(puzzleProgress)
        .set({
          status: nextStatus,
          // The solve was counted under this mode, so a replay must not move it.
          mode: wasAlreadySolved ? prevProgress.mode : mode,
          attempts: prevProgress.attempts + 1,
          hintsUsed,
          timeTakenMs,
          solvedAt:
            nextStatus === "solved" ? (prevProgress.solvedAt ?? now) : prevProgress.solvedAt,
          updatedAt: now,
        })
        .where(eq(puzzleProgress.id, prevProgress.id));
    } else {
      await tx.insert(puzzleProgress).values({
        userId,
        puzzleId,
        status: nextStatus,
        mode,
        attempts: 1,
        hintsUsed,
        timeTakenMs,
        solvedAt: isSolved ? now : null,
      });
    }

    await tx
      .insert(userPuzzleStats)
      .values({
        userId,
        puzzleRating: nextIndRating,
        solvedCount: nextIndSolved,
        streak: nextIndStreak,
        independentRating: nextIndRating,
        independentSolvedCount: nextIndSolved,
        independentStreak: nextIndStreak,
        coachRating: nextCoachRating,
        coachSolvedCount: nextCoachSolved,
        coachStreak: nextCoachStreak,
        themeStats: nextThemeStats,
      })
      .onConflictDoUpdate({
        target: userPuzzleStats.userId,
        set: {
          puzzleRating: nextIndRating,
          solvedCount: nextIndSolved,
          streak: nextIndStreak,
          independentRating: nextIndRating,
          independentSolvedCount: nextIndSolved,
          independentStreak: nextIndStreak,
          coachRating: nextCoachRating,
          coachSolvedCount: nextCoachSolved,
          coachStreak: nextCoachStreak,
          themeStats: nextThemeStats,
          updatedAt: now,
        },
      });
  });

  const updatedState = await readUserPuzzleState(userId);
  return NextResponse.json(updatedState, { status: 200 });
});
