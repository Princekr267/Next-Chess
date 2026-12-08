import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships, gameRooms } from "@/db/schema";
import {
  CHALLENGE_TTL_MS,
  canonicalFriendPair,
  formatTimeControlLabel,
} from "@/lib/friends";
import { isRoomUnrated } from "@/lib/online-room-rules";
import {
  checkChallengePairRateLimit,
  checkFriendWriteRateLimit,
  triggerUserEventSafe,
} from "@/lib/friends-server";

export const runtime = "nodejs";

/**
 * POST /api/friends/[userId]/challenge — notify an accepted friend about a waiting room.
 * Body: { roomCode: string }
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const writeRl = checkFriendWriteRateLimit(session.user.id);
  if (!writeRl.allowed) {
    return NextResponse.json(
      { error: "Too many friend actions. Please slow down." },
      { status: 429, headers: { "Retry-After": String(writeRl.retryAfterSec) } },
    );
  }

  const { userId } = await params;
  const targetUserId = userId.trim();
  if (!targetUserId || targetUserId === session.user.id) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const rawCode =
    typeof body === "object" && body !== null && "roomCode" in body
      ? (body as { roomCode?: unknown }).roomCode
      : undefined;

  if (typeof rawCode !== "string") {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }
  const roomCode = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(roomCode)) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  const pair = canonicalFriendPair(session.user.id, targetUserId);
  const [friendship] = await db
    .select({ id: friendships.id, status: friendships.status })
    .from(friendships)
    .where(
      and(
        eq(friendships.userLowId, pair.userLowId),
        eq(friendships.userHighId, pair.userHighId),
      ),
    )
    .limit(1);

  if (!friendship || friendship.status !== "accepted") {
    return NextResponse.json({ error: "Friend not found" }, { status: 404 });
  }

  const [room] = await db
    .select({
      code: gameRooms.code,
      hostUserId: gameRooms.hostUserId,
      status: gameRooms.status,
      timeControl: gameRooms.timeControl,
      increment: gameRooms.increment,
      hintsLimit: gameRooms.hintsLimit,
      takebackLimit: gameRooms.takebackLimit,
    })
    .from(gameRooms)
    .where(eq(gameRooms.code, roomCode))
    .limit(1);

  if (!room || room.hostUserId !== session.user.id) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  if (room.status !== "waiting") {
    return NextResponse.json(
      { error: "Room is no longer waiting for an opponent" },
      { status: 409 },
    );
  }

  const pairRl = checkChallengePairRateLimit(pair.userLowId, pair.userHighId);
  if (!pairRl.allowed) {
    return NextResponse.json(
      { error: "Please wait a few seconds before challenging this friend again." },
      { status: 429, headers: { "Retry-After": String(pairRl.retryAfterSec) } },
    );
  }

  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS).toISOString();
  const timeLabel = formatTimeControlLabel(room.timeControl, room.increment);
  const isUnrated = isRoomUnrated({
    hintsLimit: room.hintsLimit,
    takebackLimit: room.takebackLimit,
  });

  await triggerUserEventSafe(targetUserId, "challenge", {
    fromUserId: session.user.id,
    fromName: session.user.name,
    roomCode: room.code,
    timeLabel,
    isUnrated,
    expiresAt,
  });

  return NextResponse.json({
    ok: true,
    roomCode: room.code,
    expiresAt,
  });
}
