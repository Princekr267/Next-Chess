import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { eq } from "drizzle-orm";
import { getAdjustedRoomClocks } from "@/lib/room-clock";
import {
  expireStaleTakebackIfNeeded,
  resolveParticipantColor,
} from "@/lib/room-server";

/**
 * GET /api/rooms/[code] — fetch authoritative room state for participants.
 * Used for initial load, reconnection, and state recovery.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const upperCode = code.trim().toUpperCase();

  const [initialRoom] = await db
    .select()
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode));

  if (!initialRoom) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const participant = resolveParticipantColor(initialRoom, session.user.id);
  if (!participant) {
    return NextResponse.json({ error: "Not authorized for this room" }, { status: 403 });
  }

  const nowMs = Date.now();
  const room = await expireStaleTakebackIfNeeded(initialRoom, upperCode, nowMs, true);
  const adjustedClocks = getAdjustedRoomClocks(room, nowMs);

  const takebackRemainingMs =
    room.takebackRequestBy && room.takebackExpiresAt
      ? Math.max(0, room.takebackExpiresAt.getTime() - nowMs)
      : 0;
  const takebackCooldownRemainingMs = room.takebackCooldownUntil
    ? Math.max(0, room.takebackCooldownUntil.getTime() - nowMs)
    : 0;

  return NextResponse.json({
    room: {
      ...room,
      whiteTimeMs: adjustedClocks.whiteTimeMs,
      blackTimeMs: adjustedClocks.blackTimeMs,
      takebackRemainingMs,
      takebackCooldownRemainingMs,
      serverNowMs: nowMs,
    },
    myRole: participant.role,
    myColor: participant.color,
  });
}
