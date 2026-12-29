import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships, gameRooms } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import {
  CHALLENGE_TTL_MS,
  canonicalFriendPair,
  formatTimeControlLabel,
} from "@/lib/friends";
import { isRoomUnrated } from "@/lib/online-room-rules";
import {
  checkChallengePairRateLimit,
  checkFriendWriteRateLimit,
  checkUserOnline,
  triggerUserEventSafe,
} from "@/lib/friends-server";
import { roomCodeSchema } from "@/lib/schemas/common";

export const runtime = "nodejs";

const legacyChallengeSchema = z.strictObject({
  roomCode: roomCodeSchema,
});

/**
 * POST /api/friends/[userId]/challenge — notify an accepted friend about a waiting room.
 * Body: { roomCode: string }
 */
export const POST = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ userId: string }> }) => {
    const originErr = requireSameOrigin(req);
    if (originErr) return originErr;

    const session = await auth.api.getSession({ headers: req.headers });
    if (!session) {
      return jsonError(401, "Not signed in");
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
      return jsonError(400, "Invalid userId");
    }

    const parsed = await readJson(req, legacyChallengeSchema);
    if (!parsed.ok) return parsed.response;

    const roomCode = parsed.data.roomCode;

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
    timeControl: room.timeControl,
  });

  // An invite only reaches someone who has the site open, so say when it did not.
  const [presence, sent] = await Promise.all([
    checkUserOnline(targetUserId),
    triggerUserEventSafe(targetUserId, "challenge", {
      fromUserId: session.user.id,
      fromName: session.user.name,
      roomCode: room.code,
      timeLabel,
      isUnrated,
      expiresAt,
    }),
  ]);

  return NextResponse.json({
    ok: true,
    roomCode: room.code,
    expiresAt,
    delivered: sent && presence !== "offline",
  });
});
