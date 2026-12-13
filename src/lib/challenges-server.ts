import { and, eq, inArray, lte, or } from "drizzle-orm";
import { db } from "@/db";
import { challenges, gameRooms } from "@/db/schema";
import { checkFixedWindowRateLimit } from "@/lib/rate-limit";

const challengeCreateRateStore = new Map<string, { count: number; resetAt: number }>();

export function checkChallengeCreateRateLimit(
  userId: string,
  nowMs = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  return checkFixedWindowRateLimit(`challenge-create:${userId}`, {
    limit: 20,
    windowMs: 60_000,
    nowMs,
    store: challengeCreateRateStore,
  });
}

export function resetChallengeRateStoreForTests(): void {
  challengeCreateRateStore.clear();
}

type DbLike = Pick<typeof db, "update">;

/**
 * Lazily marks any pending challenges involving `userId` (or a specific pair) whose
 * `expiresAt <= now` as `expired`, and closes any waiting rooms created by those challenges.
 */
export async function expireStaleChallenges(
  dbClient: DbLike,
  filter: { userId?: string; fromUserId?: string; toUserId?: string },
  nowMs = Date.now(),
): Promise<(typeof challenges.$inferSelect)[]> {
  const now = new Date(nowMs);
  const scope = filter.userId
    ? or(eq(challenges.fromUserId, filter.userId), eq(challenges.toUserId, filter.userId))
    : filter.fromUserId && filter.toUserId
      ? and(
          eq(challenges.fromUserId, filter.fromUserId),
          eq(challenges.toUserId, filter.toUserId),
        )
      : undefined;

  if (!scope) return [];

  const expiredRows = await dbClient
    .update(challenges)
    .set({ status: "expired", respondedAt: now })
    .where(and(scope, eq(challenges.status, "pending"), lte(challenges.expiresAt, now)))
    .returning();

  const roomCodesToClose = expiredRows
    .filter((r) => r.roomCreatedByChallenge)
    .map((r) => r.roomCode);

  if (roomCodesToClose.length > 0) {
    await dbClient
      .update(gameRooms)
      .set({ status: "abandoned", resultReason: "challenge_expired" })
      .where(
        and(inArray(gameRooms.code, roomCodesToClose), eq(gameRooms.status, "waiting")),
      );
  }

  return expiredRows;
}

/**
 * Closes a waiting room created by the challenge flow when declined/cancelled/expired.
 */
export async function closeChallengeRoom(
  dbClient: DbLike,
  roomCode: string,
  reason: "challenge_declined" | "challenge_cancelled" | "challenge_expired",
): Promise<void> {
  await dbClient
    .update(gameRooms)
    .set({ status: "abandoned", resultReason: reason })
    .where(and(eq(gameRooms.code, roomCode), eq(gameRooms.status, "waiting")));
}
