import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { matches } from "@/db/schema";
import { jsonError, readBodyCapped, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { buildReplayPositions } from "@/lib/match-replay";
import { validateAnalysisPayload } from "@/lib/analysis/schema";
import { MAX_ANALYSIS_BYTES } from "@/lib/analysis/config";

export const runtime = "nodejs";

/**
 * PATCH /api/matches/[id]/analysis — persists validated client-side post-game Stockfish
 * analysis onto the owner's saved match row. Never updates Elo ratings and returns 404
 * (never 403) for non-existent or non-owned matches.
 */
export const PATCH = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const originErr = requireSameOrigin(req);
    if (originErr) return originErr;

    const session = await auth.api.getSession({ headers: req.headers });
    if (!session) {
      return jsonError(401, "Not signed in");
    }

    const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.analysisSave);
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSec);
    }

  const { id } = await params;
  const matchId = /^\d+$/.test(id.trim()) ? Number(id.trim()) : NaN;
  if (!Number.isSafeInteger(matchId) || matchId <= 0) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  const [match] = await db
    .select({
      id: matches.id,
      userId: matches.userId,
      pgn: matches.pgn,
    })
    .from(matches)
    .where(and(eq(matches.id, matchId), eq(matches.userId, session.user.id)));

  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  if (!match.pgn || !match.pgn.trim()) {
    return NextResponse.json(
      { error: "Match has no saved PGN moves to attach analysis to" },
      { status: 400 },
    );
  }

  const body = await readBodyCapped(req, MAX_ANALYSIS_BYTES);
  if (!body.ok) return body.response;
  const rawBodyText = new TextDecoder().decode(body.bytes);

  const expectedPositions = buildReplayPositions(match.pgn).length;
  const validated = validateAnalysisPayload(rawBodyText, expectedPositions);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: validated.status });
  }

  await db
    .update(matches)
    .set({ analysis: validated.data })
    .where(and(eq(matches.id, matchId), eq(matches.userId, session.user.id)));

  return NextResponse.json({ ok: true, analysis: validated.data });
});
