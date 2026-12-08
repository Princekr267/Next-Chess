import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { friendships } from "@/db/schema";
import { CHALLENGE_PAIR_COOLDOWN_MS, FRIEND_WRITE_RATE_LIMIT } from "@/lib/friends";
import { getPusherServer } from "@/lib/pusher-server";
import { checkFixedWindowRateLimit } from "@/lib/rate-limit";

const friendWriteRateStore = new Map<string, { count: number; resetAt: number }>();
const challengePairRateStore = new Map<string, { count: number; resetAt: number }>();

/**
 * Best-effort per-instance rate limit for friend mutation endpoints.
 */
export function checkFriendWriteRateLimit(
  userId: string,
  nowMs = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  return checkFixedWindowRateLimit(`friends-write:${userId}`, {
    limit: FRIEND_WRITE_RATE_LIMIT.limit,
    windowMs: FRIEND_WRITE_RATE_LIMIT.windowMs,
    nowMs,
    store: friendWriteRateStore,
  });
}

/**
 * Best-effort per-instance cooldown: at most 1 challenge per 5s per user pair.
 */
export function checkChallengePairRateLimit(
  userLowId: string,
  userHighId: string,
  nowMs = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  return checkFixedWindowRateLimit(`challenge-pair:${userLowId}:${userHighId}`, {
    limit: 1,
    windowMs: CHALLENGE_PAIR_COOLDOWN_MS,
    nowMs,
    store: challengePairRateStore,
  });
}

export function resetFriendWriteRateStoreForTests(): void {
  friendWriteRateStore.clear();
  challengePairRateStore.clear();
}

export async function triggerUserEventSafe(
  targetUserId: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<void> {
  try {
    const pusher = getPusherServer();
    await pusher.trigger(`private-user-${targetUserId}`, event, payload);
  } catch (err) {
    console.error(`[friends/pusher] Failed to trigger ${event} (non-fatal):`, err);
  }
}

type DbLike = Pick<typeof db, "select">;

/**
 * Counts a user's accepted friendships and outgoing pending requests in one query.
 */
export async function countUserFriendStats(
  dbClient: DbLike,
  userId: string,
): Promise<{ acceptedCount: number; outgoingCount: number }> {
  const rows = await dbClient
    .select({
      status: friendships.status,
      requestedBy: friendships.requestedBy,
    })
    .from(friendships)
    .where(or(eq(friendships.userLowId, userId), eq(friendships.userHighId, userId)));

  let acceptedCount = 0;
  let outgoingCount = 0;
  for (const row of rows) {
    if (row.status === "accepted") {
      acceptedCount += 1;
    } else if (row.status === "pending" && row.requestedBy === userId) {
      outgoingCount += 1;
    }
  }
  return { acceptedCount, outgoingCount };
}
