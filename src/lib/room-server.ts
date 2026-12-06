import { and, eq, isNotNull, lte } from "drizzle-orm";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { getPusherServer } from "@/lib/pusher-server";
import {
  isPendingTakebackExpired,
  TAKEBACK_COOLDOWN_MS,
  type PlayerColor,
} from "@/lib/online-room-rules";

export type GameRoomRow = typeof gameRooms.$inferSelect;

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
