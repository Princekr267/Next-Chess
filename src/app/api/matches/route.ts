import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { matches } from "@/db/schema";
import { eq, desc } from "drizzle-orm";
import { normalizeReasonCode, validateAndNormalizePgn } from "@/lib/match-records";
import { deriveOpeningOnServer, MATCH_LIST_COLUMNS } from "@/lib/match-records-server";

export const runtime = "nodejs";

// POST /api/matches -> save a finished unrated local or bot match for the logged-in user.
// Real Elo updates are reserved for validated online Friend Duels.
export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const body = await req.json();
  const { opponentType, botDifficulty, playerColor, player2Name, result, pgn, reasonCode } = body;

  if (!["local", "bot"].includes(opponentType)) {
    return NextResponse.json({ error: "Invalid opponentType" }, { status: 400 });
  }
  if (!["white", "black"].includes(playerColor)) {
    return NextResponse.json({ error: "Invalid playerColor" }, { status: 400 });
  }
  if (!["win", "loss", "draw"].includes(result)) {
    return NextResponse.json({ error: "Invalid result" }, { status: 400 });
  }

  // Server-only validation & derivation of PGN, move count, opening, and finish reason
  let normalizedPgn: string | null = null;
  let moveCount: number | null = null;
  let openingEco: string | null = null;
  let openingName: string | null = null;
  let pgnSaved = false;

  if (pgn !== undefined && pgn !== null) {
    const validated = validateAndNormalizePgn(pgn);
    if (validated.ok) {
      normalizedPgn = validated.pgn;
      moveCount = validated.moveCount;
      pgnSaved = true;

      const opening = await deriveOpeningOnServer(validated.moves);
      if (opening) {
        openingEco = opening.eco;
        openingName = opening.name;
      }
    }
  }

  const normalizedReasonCode = normalizeReasonCode(reasonCode);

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
}

// GET /api/matches -> list the logged-in user's match history, most recent first (excludes PGN/analysis blobs)
export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const history = await db
    .select(MATCH_LIST_COLUMNS)
    .from(matches)
    .where(eq(matches.userId, session.user.id))
    .orderBy(desc(matches.createdAt));

  return NextResponse.json({ matches: history });
}
