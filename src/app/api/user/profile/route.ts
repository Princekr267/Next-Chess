import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { matches, user } from "@/db/schema";
import { eq, asc } from "drizzle-orm";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import {
  AVATAR_COLOR_PALETTES,
  CHESS_PIECE_OPTIONS,
  serializeAvatar,
} from "@/lib/avatar";
import { MATCH_LIST_COLUMNS } from "@/lib/match-records-server";
import { safeText } from "@/lib/schemas/common";

export const runtime = "nodejs";

const avatarObjectSchema = z.strictObject({
  piece: z.string(),
  label: z.string(),
  bg: z.string(),
  textColor: z.string(),
});

const avatarJsonStringSchema = z
  .string()
  .max(1000, "Avatar data is too large.")
  .transform((raw, ctx) => {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      ctx.addIssue({ code: "custom", message: "Avatar must be valid JSON." });
      return z.NEVER;
    }

    const objResult = avatarObjectSchema.safeParse(parsedJson);
    if (!objResult.success) {
      ctx.addIssue({ code: "custom", message: "Invalid avatar shape." });
      return z.NEVER;
    }

    const { piece, label, bg, textColor } = objResult.data;
    const validPiece = CHESS_PIECE_OPTIONS.some((p) => p.piece === piece && p.label === label);
    const validPalette = AVATAR_COLOR_PALETTES.some(
      (c) => c.bg === bg && c.textColor === textColor,
    );

    if (!validPiece || !validPalette) {
      ctx.addIssue({ code: "custom", message: "Invalid avatar piece or color palette." });
      return z.NEVER;
    }

    return serializeAvatar({ piece, label, bg, textColor });
  });

const updateProfileSchema = z
  .strictObject({
    name: safeText({ min: 2, max: 50 }).optional(),
    image: avatarJsonStringSchema.optional(),
  })
  .refine((data) => data.name !== undefined || data.image !== undefined, {
    message: "No fields provided to update.",
  });

// GET /api/user/profile
// Fetches the authenticated user's profile, tactical Elo rating, match stats, and chronological rating history for the chart.
export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [dbUser] = await db
    .select()
    .from(user)
    .where(eq(user.id, session.user.id));

  if (!dbUser) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Fetch all matches for this user ordered chronologically (explicitly excluding pgn & analysis)
  const userMatches = await db
    .select(MATCH_LIST_COLUMNS)
    .from(matches)
    .where(eq(matches.userId, session.user.id))
    .orderBy(asc(matches.createdAt));

  const totalGames = userMatches.length;
  const wins = userMatches.filter((m) => m.result === "win").length;
  const losses = userMatches.filter((m) => m.result === "loss").length;
  const draws = userMatches.filter((m) => m.result === "draw").length;
  const winRate = totalGames > 0 ? Math.round((wins / totalGames) * 100) : 0;

  // Build rating history: starting point is 1200, followed by every match that has ratingAfter
  const ratedMatches = userMatches.filter((m) => m.ratingAfter !== null);

  const ratingHistory = [
    {
      id: 0,
      rating: 1200,
      ratingBefore: 1200,
      delta: 0,
      date: dbUser.createdAt.toISOString(),
      result: "start" as const,
      opponent: "Initial Calibration",
    },
    ...ratedMatches.map((m) => ({
      id: m.id,
      rating: m.ratingAfter!,
      ratingBefore: m.ratingBefore ?? m.ratingAfter!,
      delta: (m.ratingAfter ?? 0) - (m.ratingBefore ?? 0),
      date: m.createdAt.toISOString(),
      result: m.result as "win" | "loss" | "draw",
      opponent:
        m.opponentType === "friend"
          ? m.player2Name || "Friend Duel"
          : m.opponentType === "local"
            ? m.player2Name || "Local Opponent"
            : `AI Bot (${m.botDifficulty || "Normal"})`,
    })),
  ];

  // Peak rating: highest rating in history or current rating (at least 1200)
  const allRatings = [1200, dbUser.rating, ...ratedMatches.map((m) => m.ratingAfter!)];
  const peakRating = Math.max(...allRatings);
  const lowestRating = Math.min(...allRatings);

  // Recent 5 matches (newest first)
  const recentMatches = [...userMatches].reverse().slice(0, 5);

  return NextResponse.json({
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      emailVerified: dbUser.emailVerified,
      image: dbUser.image,
      rating: dbUser.rating,
      createdAt: dbUser.createdAt.toISOString(),
    },
    stats: {
      totalGames,
      wins,
      losses,
      draws,
      winRate,
      peakRating,
      lowestRating,
      ratedGamesCount: ratedMatches.length,
    },
    ratingHistory,
    recentMatches,
  });
}

// PATCH /api/user/profile
// Updates the user's display name and/or avatar image
export const PATCH = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return jsonError(401, "Unauthorized");
  }

  const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.profileUpdate);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSec);
  }

  const parsed = await readJson(req, updateProfileSchema);
  if (!parsed.ok) return parsed.response;

  const updateData: { name?: string; image?: string; updatedAt: Date } = {
    updatedAt: new Date(),
  };

  if (parsed.data.name !== undefined) {
    updateData.name = parsed.data.name;
  }
  if (parsed.data.image !== undefined) {
    updateData.image = parsed.data.image;
  }

  const [updated] = await db
    .update(user)
    .set(updateData)
    .where(eq(user.id, session.user.id))
    .returning();

  return NextResponse.json({
    user: {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      emailVerified: updated.emailVerified,
      image: updated.image,
      rating: updated.rating,
    },
  });
});
