import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { challenges, friendships, gameRooms, user } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import {
  CHALLENGE_TTL_MS,
  canonicalFriendPair,
  formatTimeControlLabel,
} from "@/lib/friends";
import { checkUserOnline, triggerUserEventSafe } from "@/lib/friends-server";
import { isRoomUnrated, MIN_TIME_CONTROL_SEC, parseOnlineMatchRules } from "@/lib/online-room-rules";
import { cleanupStaleWaitingRooms, createRoom } from "@/lib/room-server";
import { roomCodeSchema } from "@/lib/schemas/common";
import {
  checkChallengeCreateRateLimit,
  expireStaleChallenges,
} from "@/lib/challenges-server";

export const runtime = "nodejs";

const rulesSchema = z.strictObject({
  hintsLimit: z.number().int().min(0),
  takebackLimit: z.number().int().min(0),
  hintReveal: z.enum(["piece", "move"]),
});

const challengeExistingRoomSchema = z.strictObject({
  toUserId: z.string().trim().min(1),
  roomCode: roomCodeSchema,
});

const challengeNewRoomSchema = z
  .strictObject({
    toUserId: z.string().trim().min(1),
    timeControl: z.number().int().min(0).max(7200),
    increment: z.number().int().min(0).max(60),
    hostColor: z.enum(["white", "black", "random"]),
    rules: rulesSchema.optional(),
  })
  .refine((d) => !(d.timeControl === 0 && d.increment !== 0), {
    message: "Casual games cannot have an increment",
    path: ["increment"],
  })
  .refine((d) => d.timeControl === 0 || d.timeControl >= MIN_TIME_CONTROL_SEC, {
    message: "Choose at least 1 minute",
    path: ["timeControl"],
  });

const createChallengeSchema = z.union([
  challengeExistingRoomSchema,
  challengeNewRoomSchema,
]);

/**
 * GET /api/challenges — returns incoming & outgoing pending challenges for the signed-in user
 * along with `serverNowMs` so clients can correct clock skew.
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return jsonError(401, "Not signed in");
  }

  const myId = session.user.id;
  const nowMs = Date.now();
  const now = new Date(nowMs);

  // Lazily expire stale pending challenges involving this user
  await expireStaleChallenges(db, { userId: myId }, nowMs);

  const rows = await db
    .select({
      id: challenges.id,
      fromUserId: challenges.fromUserId,
      toUserId: challenges.toUserId,
      roomCode: challenges.roomCode,
      roomCreatedByChallenge: challenges.roomCreatedByChallenge,
      status: challenges.status,
      createdAt: challenges.createdAt,
      expiresAt: challenges.expiresAt,
    })
    .from(challenges)
    .where(
      and(
        or(eq(challenges.fromUserId, myId), eq(challenges.toUserId, myId)),
        eq(challenges.status, "pending"),
        gt(challenges.expiresAt, now),
      ),
    );

  if (rows.length === 0) {
    return NextResponse.json({
      incoming: [],
      outgoing: [],
      serverNowMs: nowMs,
    });
  }

  const userIds = Array.from(
    new Set(rows.flatMap((r) => [r.fromUserId, r.toUserId])),
  );
  const roomCodes = Array.from(new Set(rows.map((r) => r.roomCode)));

  const [users, rooms] = await Promise.all([
    db
      .select({
        id: user.id,
        name: user.name,
        image: user.image,
        rating: user.rating,
      })
      .from(user)
      .where(inArray(user.id, userIds)),
    db
      .select({
        code: gameRooms.code,
        timeControl: gameRooms.timeControl,
        increment: gameRooms.increment,
        hintsLimit: gameRooms.hintsLimit,
        takebackLimit: gameRooms.takebackLimit,
      })
      .from(gameRooms)
      .where(inArray(gameRooms.code, roomCodes)),
  ]);

  const userById = new Map(users.map((u) => [u.id, u]));
  const roomByCode = new Map(rooms.map((r) => [r.code, r]));

  const formatItem = (row: (typeof rows)[number]) => {
    const fromUser = userById.get(row.fromUserId);
    const toUser = userById.get(row.toUserId);
    const room = roomByCode.get(row.roomCode);
    const timeLabel = room
      ? formatTimeControlLabel(room.timeControl, room.increment)
      : "Friend Duel";
    const isUnrated = room
      ? isRoomUnrated({
          hintsLimit: room.hintsLimit,
          takebackLimit: room.takebackLimit,
          timeControl: room.timeControl,
        })
      : false;

    return {
      id: row.id,
      fromUserId: row.fromUserId,
      fromName: fromUser?.name ?? "Player",
      fromImage: fromUser?.image ?? null,
      fromRating: fromUser?.rating ?? 1200,
      toUserId: row.toUserId,
      toName: toUser?.name ?? "Player",
      toImage: toUser?.image ?? null,
      toRating: toUser?.rating ?? 1200,
      roomCode: row.roomCode,
      roomCreatedByChallenge: row.roomCreatedByChallenge,
      timeLabel,
      isUnrated,
      status: row.status,
      createdAt: row.createdAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    };
  };

  const incoming = rows
    .filter((r) => r.toUserId === myId)
    .map(formatItem);
  const outgoing = rows
    .filter((r) => r.fromUserId === myId)
    .map(formatItem);

  return NextResponse.json({
    incoming,
    outgoing,
    serverNowMs: nowMs,
  });
});

/**
 * POST /api/challenges — create a challenge to an accepted friend.
 * Supports `{ toUserId, roomCode }` or `{ toUserId, timeControl, increment, hostColor, rules }`.
 * If the friend is offline, creates nothing and returns `{ challenge: null, delivery: "offline" }`.
 */
export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return jsonError(401, "Not signed in");
  }

  const rl = checkChallengeCreateRateLimit(session.user.id);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many challenge requests. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const parsed = await readJson(req, createChallengeSchema);
  if (!parsed.ok) return parsed.response;

  const body = parsed.data;
  const targetUserId = body.toUserId;
  if (targetUserId === session.user.id) {
    return jsonError(400, "Cannot challenge yourself");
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
    return jsonError(404, "Friend not found");
  }

  // Check if friend is online via Pusher channel occupancy (unknown -> allow)
  const presence = await checkUserOnline(targetUserId);
  if (presence === "offline") {
    return NextResponse.json({
      challenge: null,
      delivery: "offline" as const,
      serverNowMs: Date.now(),
    });
  }

  const nowMs = Date.now();
  const expiresAt = new Date(nowMs + CHALLENGE_TTL_MS);

  // Lazy cleanup of stale waiting rooms > 24h (non-fatal)
  await cleanupStaleWaitingRooms(db, nowMs).catch((err) => {
    console.error("[challenges] Stale waiting room cleanup failed (non-fatal):", err);
  });

  const txResult = await db.transaction(async (tx) => {
    // Lazily expire any old pending challenge between this sender & recipient
    await expireStaleChallenges(
      tx,
      { fromUserId: session.user.id, toUserId: targetUserId },
      nowMs,
    );

    const [existingPending] = await tx
      .select({ id: challenges.id })
      .from(challenges)
      .where(
        and(
          eq(challenges.fromUserId, session.user.id),
          eq(challenges.toUserId, targetUserId),
          eq(challenges.status, "pending"),
          gt(challenges.expiresAt, new Date(nowMs)),
        ),
      )
      .limit(1);

    if (existingPending) {
      return { kind: "conflict" as const, error: "Challenge already pending for this friend" };
    }

    let room: typeof gameRooms.$inferSelect;
    let roomCreatedByChallenge: boolean;

    if ("roomCode" in body) {
      const [foundRoom] = await tx
        .select()
        .from(gameRooms)
        .where(eq(gameRooms.code, body.roomCode))
        .limit(1);

      if (!foundRoom || foundRoom.hostUserId !== session.user.id) {
        return { kind: "not_found" as const, error: "Room not found" };
      }
      if (foundRoom.status !== "waiting") {
        return { kind: "conflict" as const, error: "Room is no longer waiting for an opponent" };
      }
      room = foundRoom;
      roomCreatedByChallenge = false;
    } else {
      const parsedRules = parseOnlineMatchRules(body.rules);
      room = await createRoom(tx, {
        hostUserId: session.user.id,
        hostName: session.user.name,
        timeControl: body.timeControl,
        increment: body.increment,
        hostColor: body.hostColor,
        rules: parsedRules,
      });
      roomCreatedByChallenge = true;
    }

    const [created] = await tx
      .insert(challenges)
      .values({
        fromUserId: session.user.id,
        toUserId: targetUserId,
        roomCode: room.code,
        roomCreatedByChallenge,
        status: "pending",
        expiresAt,
      })
      .returning();

    return { kind: "ok" as const, challenge: created, room };
  });

  if (txResult.kind === "not_found") {
    return jsonError(404, txResult.error);
  }
  if (txResult.kind === "conflict") {
    return jsonError(409, txResult.error);
  }

  const timeLabel = formatTimeControlLabel(
    txResult.room.timeControl,
    txResult.room.increment,
  );
  const isUnrated = isRoomUnrated({
    hintsLimit: txResult.room.hintsLimit,
    takebackLimit: txResult.room.takebackLimit,
    timeControl: txResult.room.timeControl,
  });

  await triggerUserEventSafe(targetUserId, "challenge-received", {
    challengeId: txResult.challenge.id,
    fromUserId: session.user.id,
    fromName: session.user.name,
    roomCode: txResult.room.code,
    timeLabel,
    isUnrated,
    expiresAt: expiresAt.toISOString(),
  });

  return NextResponse.json(
    {
      challenge: {
        ...txResult.challenge,
        timeLabel,
        isUnrated,
        createdAt: txResult.challenge.createdAt.toISOString(),
        expiresAt: txResult.challenge.expiresAt.toISOString(),
      },
      room: txResult.room,
      delivery: "delivered" as const,
      serverNowMs: nowMs,
    },
    { status: 201 },
  );
});
