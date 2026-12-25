import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { jsonError, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { getPusherServer } from "@/lib/pusher-server";
import { checkAbandonEligibility } from "@/lib/online-room-rules";
import { resolveParticipantColor } from "@/lib/room-server";

/**
 * POST /api/rooms/[code]/abandon — allow the waiting player to declare a game
 * abandoned once it has been the opponent's turn past `ABANDON_AFTER_MS` (3 minutes).
 *
 * Ends the room cleanly as `status = "abandoned"` with `result = null`,
 * no Elo rating updates, and no `matches` rows inserted.
 */
export const POST = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ code: string }> }) => {
    const originErr = requireSameOrigin(req);
    if (originErr) return originErr;

    const { code } = await params;
    const session = await auth.api.getSession({ headers: req.headers });

    if (!session) {
      return jsonError(401, "Not authenticated");
    }

    const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.roomsAction);
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSec);
    }

  const upperCode = code.trim().toUpperCase();

  const [room] = await db
    .select()
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode));

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const participant = resolveParticipantColor(room, session.user.id);
  if (!participant) {
    return NextResponse.json({ error: "Not a participant" }, { status: 403 });
  }

  if (room.status === "abandoned") {
    return NextResponse.json({ ok: true, status: "abandoned", alreadyAbandoned: true });
  }

  const nowMs = Date.now();
  const check = checkAbandonEligibility({
    status: room.status,
    currentFen: room.currentFen,
    pgn: room.pgn,
    lastMoveAt: room.lastMoveAt,
    claimantColor: participant.color,
    nowMs,
  });

  if (!check.ok) {
    return NextResponse.json(
      { error: check.error, remainingMs: check.remainingMs ?? 0 },
      { status: check.status },
    );
  }

  const [abandoned] = await db
    .update(gameRooms)
    .set({
      status: "abandoned",
      result: null,
      resultReason: "abandoned",
      takebackRequestBy: null,
      takebackExpiresAt: null,
      drawOfferBy: null,
      drawOfferAcceptedBy: null,
    })
    .where(
      and(
        eq(gameRooms.code, upperCode),
        eq(gameRooms.status, "in_progress"),
        eq(gameRooms.version, room.version),
      ),
    )
    .returning({ id: gameRooms.id });

  if (!abandoned) {
    return NextResponse.json({ error: "Game state changed; reload room" }, { status: 409 });
  }

  try {
    const pusher = getPusherServer();
    await pusher.trigger(`presence-room-${upperCode}`, "game-abandoned", {
      reason: "abandoned",
      abandonedBy: participant.color,
    });
  } catch (err) {
    console.error("[rooms/abandon] Pusher trigger failed (non-fatal):", err);
  }

  return NextResponse.json({ ok: true, status: "abandoned" });
});
