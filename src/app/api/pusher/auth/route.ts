import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { readBodyCapped } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { getPusherServer } from "@/lib/pusher-server";

/**
 * POST /api/pusher/auth
 * Authenticates Pusher presence channels after checking room access.
 */
export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 403 });
  }

  const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.pusherAuth);
  if (!rl.allowed) return rateLimitResponse(rl.retryAfterSec);

  const body = await readBodyCapped(req, 2 * 1024);
  if (!body.ok) return body.response;
  const params = new URLSearchParams(new TextDecoder().decode(body.bytes));
  const socketId = params.get("socket_id");
  const channel = params.get("channel_name");

  if (!socketId || !channel) {
    return NextResponse.json({ error: "Missing socket_id or channel_name" }, { status: 400 });
  }

  // Authorize signed-in user's own private notification channel
  const userPrefix = "private-user-";
  if (channel.startsWith(userPrefix)) {
    const targetUserId = channel.slice(userPrefix.length).trim();
    if (!targetUserId) {
      return NextResponse.json({ error: "Invalid user channel" }, { status: 400 });
    }
    if (targetUserId !== session.user.id) {
      return NextResponse.json({ error: "Not authorized for this channel" }, { status: 403 });
    }
    try {
      const pusher = getPusherServer();
      const authResponse = pusher.authorizeChannel(socketId, channel);
      return NextResponse.json(authResponse);
    } catch (err) {
      console.error("[pusher/auth] Private channel authorization failed:", err);
      return NextResponse.json({ error: "Pusher authorization failed" }, { status: 500 });
    }
  }

  // Only authorize room presence channels the user belongs to (or open waiting rooms).
  const roomPrefix = "presence-room-";
  if (!channel.startsWith(roomPrefix)) {
    return NextResponse.json({ error: "Unauthorized channel" }, { status: 403 });
  }

  const roomCode = channel.slice(roomPrefix.length).trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    return NextResponse.json({ error: "Invalid room channel" }, { status: 400 });
  }

  const [room] = await db
    .select({
      status: gameRooms.status,
      hostUserId: gameRooms.hostUserId,
      guestUserId: gameRooms.guestUserId,
    })
    .from(gameRooms)
    .where(eq(gameRooms.code, roomCode))
    .limit(1);

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const isParticipant =
    room.hostUserId === session.user.id || room.guestUserId === session.user.id;
  if (!isParticipant) {
    return NextResponse.json({ error: "Not authorized for this room" }, { status: 403 });
  }

  try {
    const pusher = getPusherServer();

    const presenceData = {
      user_id: session.user.id,
      user_info: {
        name: session.user.name,
      },
    };

    const authResponse = pusher.authorizeChannel(socketId, channel, presenceData);
    return NextResponse.json(authResponse);
  } catch (err) {
    console.error("[pusher/auth] Authorization failed:", err);
    return NextResponse.json({ error: "Pusher authorization failed" }, { status: 500 });
  }
}
