import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { savedPuzzles } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { getPuzzleById } from "@/lib/puzzles/catalog";

export const runtime = "nodejs";

const toggleSavedSchema = z.strictObject({
  puzzleId: z.string().trim().min(1).max(32),
  saved: z.boolean(),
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

  const parsed = await readJson(req, toggleSavedSchema);
  if (!parsed.ok) return parsed.response;

  const { puzzleId, saved } = parsed.data;
  if (!getPuzzleById(puzzleId)) {
    return jsonError(404, "Puzzle not found");
  }

  if (saved) {
    await db
      .insert(savedPuzzles)
      .values({ userId: session.user.id, puzzleId })
      .onConflictDoNothing({
        target: [savedPuzzles.userId, savedPuzzles.puzzleId],
      });
  } else {
    await db
      .delete(savedPuzzles)
      .where(
        and(
          eq(savedPuzzles.userId, session.user.id),
          eq(savedPuzzles.puzzleId, puzzleId),
        ),
      );
  }

  return NextResponse.json({ puzzleId, saved }, { status: 200 });
});
