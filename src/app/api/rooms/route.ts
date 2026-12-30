import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { MIN_TIME_CONTROL_SEC, parseOnlineMatchRules } from "@/lib/online-room-rules";
import { cleanupStaleWaitingRooms, createRoom } from "@/lib/room-server";

const MAX_WAITING_ROOMS_PER_HOST = 3;

const createRoomSchema = z
  .strictObject({
    timeControl: z.number().int().min(0).max(7200).default(0),
    increment: z.number().int().min(0).max(60).default(0),
    hostColor: z.enum(["white", "black", "random"]).default("white"),
    rules: z.unknown().optional(),
  })
  .refine((d) => !(d.timeControl === 0 && d.increment !== 0), {
    message: "Invalid time control",
    path: ["increment"],
  })
  .refine((d) => d.timeControl === 0 || d.timeControl >= MIN_TIME_CONTROL_SEC, {
    message: "Choose at least 1 minute",
    path: ["timeControl"],
  });

/**
 * POST /api/rooms — create a new game room.
 *
 * Body: { timeControl?: number, increment?: number, hostColor?: "white"|"black"|"random", rules?: object }
 */
export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return jsonError(401, "Sign in to play online");
  }

  const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.roomsCreate);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSec);
  }

  const parsed = await readJson(req, createRoomSchema);
  if (!parsed.ok) return parsed.response;

  const { timeControl, increment, hostColor } = parsed.data;
  const rules = parseOnlineMatchRules(parsed.data.rules);

  // Lazy cleanup of stale waiting rooms > 24h (non-fatal)
  await cleanupStaleWaitingRooms(db).catch((err) => {
    console.error("[rooms] Stale waiting room cleanup failed (non-fatal):", err);
  });

  // Cap open waiting rooms per host
  const [waitingCountRow] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(gameRooms)
    .where(and(eq(gameRooms.hostUserId, session.user.id), eq(gameRooms.status, "waiting")));

  if ((waitingCountRow?.count ?? 0) >= MAX_WAITING_ROOMS_PER_HOST) {
    return jsonError(
      409,
      `You already have ${MAX_WAITING_ROOMS_PER_HOST} open waiting rooms. Close or use an existing room first.`,
    );
  }

  const room = await createRoom(db, {
    hostUserId: session.user.id,
    hostName: session.user.name,
    timeControl,
    increment,
    hostColor,
    rules,
  });
  return NextResponse.json({ room }, { status: 201 });
});
