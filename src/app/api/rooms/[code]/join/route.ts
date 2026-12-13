import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { and, eq, isNull } from "drizzle-orm";
import { jsonError, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { getPusherServer } from "@/lib/pusher-server";
import { STALE_WAITING_ROOM_TTL_MS } from "@/lib/room-server";

/**
 * POST /api/rooms/[code]/join — join an existing room as Player 2.
 */
export const POST = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ code: string }> }) => {
    const originErr = requireSameOrigin(req);
    if (originErr) return originErr;

    const { code } = await params;
    const session = await auth.api.getSession({ headers: req.headers });

    if (!session) {
      return jsonError(401, "Sign in to play online");
    }

    const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.roomsJoin);
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSec);
    }

    const upperCode = code.trim().toUpperCase();

    const [room] = await db
      .select()
      .from(gameRooms)
      .where(eq(gameRooms.code, upperCode));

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
      return jsonError(409, "Room has expired and is no longer open");
    }

  // If this user is already the host, let them re-enter their own room
  if (room.hostUserId === session.user.id) {
    const hostColor = room.hostColor === "black" ? "black" : "white";
    return NextResponse.json({
      room,
      myRole: "host" as const,
      myColor: hostColor,
    });
  }

  // Idempotent: if this user is already the guest, return the room as-is
  if (room.guestUserId === session.user.id) {
    const guestColor = room.hostColor === "black" ? "white" : "black";
    return NextResponse.json({
      room,
      myRole: "guest" as const,
      myColor: guestColor,
    });
  }

  if (room.status !== "waiting") {
    return NextResponse.json({ error: "Room is no longer open" }, { status: 409 });
  }

  // Resolve "random" host color now that guest is joining
  let resolvedHostColor = room.hostColor;
  if (resolvedHostColor === "random") {
    resolvedHostColor = Math.random() < 0.5 ? "white" : "black";
  }

  const [updated] = await db
    .update(gameRooms)
    .set({
      guestUserId: session.user.id,
      guestName: session.user.name,
      hostColor: resolvedHostColor,
      status: "in_progress",
      lastMoveAt: new Date(),
    })
    .where(and(
      eq(gameRooms.code, upperCode),
      eq(gameRooms.status, "waiting"),
      isNull(gameRooms.guestUserId),
    ))
    .returning();

  if (!updated) {
    return NextResponse.json({ error: "Room was just joined" }, { status: 409 });
  }

  // Notify the host that the guest joined via Pusher (non-fatal)
  try {
    const pusher = getPusherServer();
    await pusher.trigger(`presence-room-${upperCode}`, "player-joined", {
      guestUserId: session.user.id,
      guestName: session.user.name,
      hostColor: resolvedHostColor,
    });
  } catch (err) {
    console.error("[rooms/join] Pusher trigger failed (non-fatal):", err);
  }

  const guestColor = resolvedHostColor === "white" ? "black" : "white";

  return NextResponse.json({
    room: updated,
    myRole: "guest" as const,
    myColor: guestColor,
  });
});
