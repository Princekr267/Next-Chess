import { and, eq, isNotNull, lt, lte } from "drizzle-orm";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { getPusherServer } from "@/lib/pusher-server";
import { generateRoomCode } from "@/lib/room-code";
import {
  isPendingTakebackExpired,
  TAKEBACK_COOLDOWN_MS,
  type OnlineMatchRules,
  type PlayerColor,
} from "@/lib/online-room-rules";

export type GameRoomRow = typeof gameRooms.$inferSelect;

export const STALE_WAITING_ROOM_TTL_MS = 24 * 60 * 60 * 1000;

type RoomDbLike = Pick<typeof db, "select" | "insert" | "update">;

export interface CreateRoomParams {
  hostUserId: string;
  hostName: string;
  timeControl: number;
  increment: number;
  hostColor: "white" | "black" | "random";
  rules: OnlineMatchRules;
}

/**
 * Shared room creation helper used by both `POST /api/rooms` and `POST /api/challenges`
 * so creating a room + challenge can run inside a single transaction.
 */
export async function createRoom(
  dbClient: RoomDbLike,
  params: CreateRoomParams,
): Promise<GameRoomRow> {
  let code = "";
  for (let attempt = 0; attempt < 5; attempt++) {
    code = generateRoomCode();
    const existing = await dbClient
      .select({ id: gameRooms.id })
      .from(gameRooms)
      .where(eq(gameRooms.code, code))
      .limit(1);
    if (existing.length === 0) break;
    if (attempt === 4) {
      throw new Error("Failed to generate unique room code");
    }
  }

  const whiteTimeMs = params.timeControl > 0 ? params.timeControl * 1000 : null;
  const blackTimeMs = params.timeControl > 0 ? params.timeControl * 1000 : null;

  const [room] = await dbClient
    .insert(gameRooms)
    .values({
      code,
      hostUserId: params.hostUserId,
      hostName: params.hostName,
      hostColor: params.hostColor,
      timeControl: params.timeControl,
      increment: params.increment,
      whiteTimeMs,
      blackTimeMs,
      hintsLimit: params.rules.hintsLimit,
      takebackLimit: params.rules.takebackLimit,
      hintReveal: params.rules.hintReveal,
    })
    .returning();

  return room;
}

/**
 * Lazy cleanup for waiting rooms older than 24 hours so orphan rooms do not pile up.
 */
export async function cleanupStaleWaitingRooms(
  dbClient: Pick<typeof db, "update">,
  nowMs = Date.now(),
): Promise<void> {
  const cutoff = new Date(nowMs - STALE_WAITING_ROOM_TTL_MS);
  await dbClient
    .update(gameRooms)
    .set({ status: "abandoned", resultReason: "expired" })
    .where(and(eq(gameRooms.status, "waiting"), lt(gameRooms.createdAt, cutoff)));
}

export function resolveParticipantColor(
  room: Pick<GameRoomRow, "hostUserId" | "guestUserId" | "hostColor">,
  userId: string,
): { role: "host" | "guest"; color: PlayerColor; opponentColor: PlayerColor } | null {
  const isHost = room.hostUserId === userId;
  const isGuest = room.guestUserId === userId;
  if (!isHost && !isGuest) return null;

  const resolvedHostColor: PlayerColor = room.hostColor === "black" ? "black" : "white";
  const color: PlayerColor = isHost
    ? resolvedHostColor
    : resolvedHostColor === "white"
      ? "black"
      : "white";
  const opponentColor: PlayerColor = color === "white" ? "black" : "white";

  return {
    role: isHost ? "host" : "guest",
    color,
    opponentColor,
  };
}

/**
 * If a pending takeback has passed its 15-second expiry window, clear it atomically,
 * set the 30s cooldown measured from expiry, and return the refreshed row.
 */
export async function expireStaleTakebackIfNeeded(
  room: GameRoomRow,
  upperCode: string,
  nowMs = Date.now(),
  broadcast = false,
): Promise<GameRoomRow> {
  if (!isPendingTakebackExpired(room, nowMs) || !room.takebackExpiresAt) {
    return room;
  }

  const resolvedAtMs = room.takebackExpiresAt.getTime();
  const cooldownUntil = new Date(resolvedAtMs + TAKEBACK_COOLDOWN_MS);
  const expiredRequester = room.takebackRequestBy;

  const [updated] = await db
    .update(gameRooms)
    .set({
      takebackRequestBy: null,
      takebackExpiresAt: null,
      takebackCooldownUntil: cooldownUntil,
    })
    .where(
      and(
        eq(gameRooms.code, upperCode),
        eq(gameRooms.version, room.version),
        isNotNull(gameRooms.takebackRequestBy),
        lte(gameRooms.takebackExpiresAt, new Date(nowMs)),
      ),
    )
    .returning();

  if (!updated) {
    const [latest] = await db
      .select()
      .from(gameRooms)
      .where(eq(gameRooms.code, upperCode));
    return latest ?? room;
  }

  if (broadcast) {
    try {
      const pusher = getPusherServer();
      await pusher.trigger(`presence-room-${upperCode}`, "takeback-response", {
        accepted: false,
        reason: "expired",
        requesterColor: expiredRequester,
        cooldownUntil: cooldownUntil.toISOString(),
        version: updated.version,
      });
    } catch (err) {
      console.error("[takeback] Pusher expire trigger failed (non-fatal):", err);
    }
  }

  return updated;
}
