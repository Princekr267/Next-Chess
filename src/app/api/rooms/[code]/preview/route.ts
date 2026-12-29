import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { getClientIp, jsonError, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { isRoomUnrated } from "@/lib/online-room-rules";
import { STALE_WAITING_ROOM_TTL_MS } from "@/lib/room-server";

/**
 * GET /api/rooms/[code]/preview — public-safe pre-join rules preview.
 *
 * Returns only room code, status, host display name (when waiting),
 * host color preference, time control, and match rules (never FEN, PGN,
 * user IDs, or email addresses).
 */
export const GET = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ code: string }> }) => {
    const rl = rateLimiter.check(getClientIp(req.headers), ROUTE_LIMITS.roomsPreview);
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSec);
    }

    const { code } = await params;
    const upperCode = code.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(upperCode)) {
      return jsonError(400, "Invalid room code");
    }

    const session = await auth.api.getSession({ headers: req.headers }).catch(() => null);

    const [room] = await db
      .select({
        code: gameRooms.code,
        status: gameRooms.status,
        hostName: gameRooms.hostName,
        hostUserId: gameRooms.hostUserId,
        guestUserId: gameRooms.guestUserId,
        hostColor: gameRooms.hostColor,
        timeControl: gameRooms.timeControl,
        increment: gameRooms.increment,
        hintsLimit: gameRooms.hintsLimit,
        takebackLimit: gameRooms.takebackLimit,
        hintReveal: gameRooms.hintReveal,
        createdAt: gameRooms.createdAt,
      })
      .from(gameRooms)
      .where(eq(gameRooms.code, upperCode))
      .limit(1);

    if (!room) {
      return jsonError(404, "Room not found");
    }

    // Lazy-expire waiting rooms older than 24h
    if (
      room.status === "waiting" &&
      room.createdAt instanceof Date &&
      Date.now() - room.createdAt.getTime() > STALE_WAITING_ROOM_TTL_MS
    ) {
      await db
        .update(gameRooms)
        .set({ status: "abandoned", resultReason: "expired" })
        .where(and(eq(gameRooms.code, upperCode), eq(gameRooms.status, "waiting")));
      return NextResponse.json(
        { error: "Room has expired and is no longer open", status: "abandoned" },
        { status: 409 },
      );
    }

  const isHost = Boolean(session?.user?.id && room.hostUserId === session.user.id);
  const isGuest = Boolean(session?.user?.id && room.guestUserId === session.user.id);
  const viewerRole: "host" | "guest" | "visitor" = isHost
    ? "host"
    : isGuest
      ? "guest"
      : "visitor";

  if (viewerRole === "visitor" && room.status !== "waiting") {
    return NextResponse.json(
      { error: "Room is no longer open for joining", status: room.status },
      { status: 409 },
    );
  }

  return NextResponse.json({
    preview: {
      code: room.code,
      status: room.status,
      hostName: room.hostName,
      hostColor: room.hostColor,
      timeControl: room.timeControl,
      increment: room.increment,
      hintsLimit: room.hintsLimit,
      takebackLimit: room.takebackLimit,
      hintReveal: room.hintReveal === "piece" ? "piece" : "move",
      isUnrated: isRoomUnrated({
        hintsLimit: room.hintsLimit,
        takebackLimit: room.takebackLimit,
        timeControl: room.timeControl,
      }),
    },
    viewerRole,
    authenticated: Boolean(session?.user?.id),
  });
});
