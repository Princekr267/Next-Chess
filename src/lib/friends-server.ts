import { eq, or } from "drizzle-orm";
import { db } from "@/db";
import { friendships } from "@/db/schema";
import { CHALLENGE_PAIR_COOLDOWN_MS, FRIEND_WRITE_RATE_LIMIT } from "@/lib/friends";
import { getPusherServer } from "@/lib/pusher-server";
import { checkFixedWindowRateLimit } from "@/lib/rate-limit";

const friendWriteRateStore = new Map<string, { count: number; resetAt: number }>();
const challengePairRateStore = new Map<string, { count: number; resetAt: number }>();

const ONLINE_CACHE_TTL_MS = 15_000;
const USER_CHANNEL_PREFIX = "private-user-";
let onlineCache: { userIds: Set<string>; expiresAt: number } | null = null;

export function isPusherServerConfigured(): boolean {
  return Boolean(
    process.env.PUSHER_APP_ID &&
      process.env.PUSHER_KEY &&
      process.env.PUSHER_SECRET &&
      process.env.PUSHER_CLUSTER,
  );
}

/**
 * Checks whether a specific user is currently subscribed to `private-user-<userId>`
 * via Pusher v5 REST API (`pusher.get({ path: "/channels/private-user-<id>" })`).
 * Returns `"unknown"` when Pusher env vars are missing so challenges are not blocked.
 */
export async function checkUserOnline(
  userId: string,
): Promise<"online" | "offline" | "unknown"> {
  if (!isPusherServerConfigured()) return "unknown";
  try {
    const pusher = getPusherServer();
    const res = await pusher.get({ path: `/channels/${USER_CHANNEL_PREFIX}${userId}` });
    if (!res.ok) return "unknown";
    const data = (await res.json()) as { occupied?: boolean };
    if (typeof data.occupied === "boolean") {
      return data.occupied ? "online" : "offline";
    }
    return "unknown";
  } catch (err) {
    console.error("[friends/pusher] Online check failed (treating as unknown):", err);
    return "unknown";
  }
}

/**
 * Fetches all currently occupied `private-user-*` channels in one prefix-filtered
 * Pusher REST call (`GET /channels?filter_by_prefix=private-user-`), cached for 15 s
 * per serverless instance. Returns `null` if Pusher is unconfigured or the call fails.
 */
export async function getOnlineUserIds(nowMs = Date.now()): Promise<Set<string> | null> {
  if (!isPusherServerConfigured()) return null;
  if (onlineCache && onlineCache.expiresAt > nowMs) {
    return onlineCache.userIds;
  }
  try {
    const pusher = getPusherServer();
    const res = await pusher.get({
      path: "/channels",
      params: { filter_by_prefix: USER_CHANNEL_PREFIX },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { channels?: Record<string, unknown> };
    const ids = new Set<string>();
    if (data.channels && typeof data.channels === "object") {
      for (const ch of Object.keys(data.channels)) {
        if (ch.startsWith(USER_CHANNEL_PREFIX)) {
          ids.add(ch.slice(USER_CHANNEL_PREFIX.length));
        }
      }
    }
    onlineCache = { userIds: ids, expiresAt: nowMs + ONLINE_CACHE_TTL_MS };
    return ids;
  } catch (err) {
    console.error("[friends/pusher] Prefix online lookup failed:", err);
    return null;
  }
}

export function resetOnlineCacheForTests(): void {
  onlineCache = null;
}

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

/** Resolves to whether Pusher took the event; it never throws. */
export async function triggerUserEventSafe(
  targetUserId: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<boolean> {
  try {
    const pusher = getPusherServer();
    await pusher.trigger(`private-user-${targetUserId}`, event, payload);
    return true;
  } catch (err) {
    console.error(`[friends/pusher] Failed to trigger ${event} (non-fatal):`, err);
    return false;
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
