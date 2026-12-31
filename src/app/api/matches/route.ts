import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { matches } from "@/db/schema";
import { and, desc, eq, ne, sql } from "drizzle-orm";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import {
  MAX_CLIENT_PGN_LENGTH,
  normalizeReasonCode,
  validateAndNormalizePgn,
} from "@/lib/match-records";
import { deriveOpeningOnServer, MATCH_LIST_COLUMNS } from "@/lib/match-records-server";
import { botDifficultySchema, playerColorSchema, roomCodeSchema, safeText } from "@/lib/schemas/common";

export const runtime = "nodejs";

/** Nobody finishes this many games in a day; a script does. */
const MAX_SAVED_PER_DAY = 200;
/** Past this many bot and local games, new ones keep their result but not their moves. */
const MAX_GAMES_WITH_MOVES = 2_000;

const createMatchSchema = z
  .strictObject({
    opponentType: z.enum(["local", "bot"]),
    botDifficulty: botDifficultySchema.nullish(),
    playerColor: playerColorSchema,
    player2Name: safeText({ min: 0, max: 24 })
      .transform((v) => (v === "" ? null : v))
      .nullish(),
    result: z.enum(["win", "loss", "draw"]),
    pgn: z.string().max(MAX_CLIENT_PGN_LENGTH).nullish(),
    reasonCode: z.string().max(64).nullish(),
  })
  .superRefine((data, ctx) => {
    if (data.opponentType === "bot" && !data.botDifficulty) {
      ctx.addIssue({
        code: "custom",
        path: ["botDifficulty"],
        message: "botDifficulty is required for bot games",
      });
    }
    if (data.opponentType === "local" && data.botDifficulty != null) {
      ctx.addIssue({
        code: "custom",
        path: ["botDifficulty"],
        message: "botDifficulty is only allowed for bot games",
      });
    }
  });

// POST /api/matches -> save a finished unrated local or bot match for the logged-in user.
// Real Elo updates are reserved for validated online Friend Duels.
export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return jsonError(401, "Not signed in");
  }

  const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.matchesCreate);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSec);
  }

  const parsed = await readJson(req, createMatchSchema, { maxBytes: 32 * 1024 });
  if (!parsed.ok) return parsed.response;

  const { opponentType, botDifficulty, playerColor, player2Name, result, pgn, reasonCode } =
    parsed.data;

  const [saved] = await db
    .select({
      total: sql<number>`count(*)::int`,
      today: sql<number>`(count(*) filter (where ${matches.createdAt} > now() - interval '1 day'))::int`,
    })
    .from(matches)
    .where(and(eq(matches.userId, session.user.id), ne(matches.opponentType, "friend")));
  if ((saved?.today ?? 0) >= MAX_SAVED_PER_DAY) {
    return rateLimitResponse(60 * 60, "You have saved a lot of games today. Try again tomorrow.");
  }
  const keepMoves = (saved?.total ?? 0) < MAX_GAMES_WITH_MOVES;

  // Server-only validation & derivation of PGN, move count, opening, and finish reason
  let normalizedPgn: string | null = null;
  let moveCount: number | null = null;
  let openingEco: string | null = null;
  let openingName: string | null = null;
  let pgnSaved = false;
  let validatedPgn: ReturnType<typeof validateAndNormalizePgn> | null = null;

  if (pgn !== undefined && pgn !== null) {
    const validated = validateAndNormalizePgn(pgn);
    validatedPgn = validated;
    if (validated.ok) {
      normalizedPgn = keepMoves ? validated.pgn : null;
      moveCount = validated.moveCount;
      pgnSaved = keepMoves;

      const opening = await deriveOpeningOnServer(validated.moves);
      if (opening) {
        openingEco = opening.eco;
        openingName = opening.name;
      }
    }
  }

  let normalizedReasonCode = normalizeReasonCode(reasonCode);
  if (normalizedReasonCode === "checkmate") {
    const expectedWinnerColor =
      result === "win"
        ? playerColor
        : result === "loss"
          ? playerColor === "white"
            ? "black"
            : "white"
          : null;
    const isVerifiedCheckmate =
      Boolean(validatedPgn?.ok) &&
      validatedPgn!.ok &&
      validatedPgn!.chess.isCheckmate() &&
      expectedWinnerColor !== null &&
      (validatedPgn!.chess.turn() === "w" ? "black" : "white") === expectedWinnerColor;
    if (!isVerifiedCheckmate) {
      normalizedReasonCode = null;
    }
  }
  // Note: Other bot/local results (resignation, timeout, draws) remain client-reported
  // and are always stored as unrated (null ratingBefore/ratingAfter).

  // Keep both local pass-and-play and bot matches unrated to prevent self-play Elo farming.
  const ratingBefore: number | null = null;
  const ratingAfter: number | null = null;

  const [inserted] = await db
    .insert(matches)
    .values({
      userId: session.user.id,
      opponentType,
      botDifficulty: botDifficulty ?? null,
      playerColor,
      player2Name: player2Name ?? null,
      result,
      ratingBefore,
      ratingAfter,
      pgn: normalizedPgn,
      openingEco,
      openingName,
      resultReason: normalizedReasonCode,
      moveCount,
    })
    .returning();

  return NextResponse.json({ match: inserted, pgnSaved }, { status: 201 });
});

// GET /api/matches -> list the logged-in user's match history, most recent first (excludes PGN/analysis blobs).
// `?roomCode=` narrows it to one online game.
export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const roomCodeParam = req.nextUrl.searchParams.get("roomCode");
  const roomCode = roomCodeParam === null ? null : roomCodeSchema.safeParse(roomCodeParam);
  if (roomCode && !roomCode.success) {
    return jsonError(400, "Invalid room code");
  }

  const mine = eq(matches.userId, session.user.id);
  const history = await db
    .select(MATCH_LIST_COLUMNS)
    .from(matches)
    .where(roomCode ? and(mine, eq(matches.roomCode, roomCode.data)) : mine)
    .orderBy(desc(matches.createdAt));

  return NextResponse.json({ matches: history });
}
