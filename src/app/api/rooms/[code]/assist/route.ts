import { NextRequest, NextResponse } from "next/server";
import { and, eq, lt } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { getPusherServer } from "@/lib/pusher-server";
import { resolveActiveTurnFromRoom } from "@/lib/online-room-rules";
import { resolveParticipantColor } from "@/lib/room-server";

const assistSchema = z.strictObject({
  type: z.literal("hint"),
});

/**
 * POST /api/rooms/[code]/assist — authorize and atomically consume a hint use.
 *
 * Body: { type: "hint" }
 *
 * Verifies: signed-in, participant, room in_progress, it is requester's turn,
 * hints enabled on the room, and remaining count > 0. Never trusts client counters.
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

    const parsed = await readJson(req, assistSchema);
    if (!parsed.ok) return parsed.response;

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

  if (room.status !== "in_progress") {
    return NextResponse.json({ error: "Game is not in progress" }, { status: 409 });
  }

  if (room.hintsLimit <= 0) {
    return NextResponse.json({ error: "Hints are disabled for this match" }, { status: 403 });
  }

  const activeTurn = resolveActiveTurnFromRoom(room.currentFen, room.pgn);
  if (activeTurn !== participant.color) {
    return NextResponse.json({ error: "Hints are only available on your turn" }, { status: 409 });
  }

  const isWhite = participant.color === "white";
  const currentUsed = isWhite ? room.whiteHintsUsed : room.blackHintsUsed;
  if (currentUsed >= room.hintsLimit) {
    return NextResponse.json({ error: "No hints remaining" }, { status: 409 });
  }

  const [updated] = await db
    .update(gameRooms)
    .set(
      isWhite
        ? { whiteHintsUsed: room.whiteHintsUsed + 1 }
        : { blackHintsUsed: room.blackHintsUsed + 1 },
    )
    .where(
      and(
        eq(gameRooms.code, upperCode),
        eq(gameRooms.status, "in_progress"),
        eq(gameRooms.version, room.version),
        isWhite
          ? and(
              eq(gameRooms.whiteHintsUsed, room.whiteHintsUsed),
              lt(gameRooms.whiteHintsUsed, room.hintsLimit),
            )
          : and(
              eq(gameRooms.blackHintsUsed, room.blackHintsUsed),
              lt(gameRooms.blackHintsUsed, room.hintsLimit),
            ),
      ),
    )
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Could not claim hint; please retry" }, { status: 409 });
  }

  const used = isWhite ? updated.whiteHintsUsed : updated.blackHintsUsed;
  const remaining = Math.max(0, updated.hintsLimit - used);

  try {
    const pusher = getPusherServer();
    await pusher.trigger(`presence-room-${upperCode}`, "assist-update", {
      assistType: "hint",
      byColor: participant.color,
      whiteHintsUsed: updated.whiteHintsUsed,
      blackHintsUsed: updated.blackHintsUsed,
      whiteTakebacksUsed: updated.whiteTakebacksUsed,
      blackTakebacksUsed: updated.blackTakebacksUsed,
    });
  } catch (err) {
    console.error("[rooms/assist] Pusher trigger failed (non-fatal):", err);
  }

  return NextResponse.json({
    ok: true,
    used,
    remaining,
    limit: updated.hintsLimit,
    whiteHintsUsed: updated.whiteHintsUsed,
    blackHintsUsed: updated.blackHintsUsed,
  });
});
