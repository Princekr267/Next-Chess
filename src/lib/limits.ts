import { NextResponse } from "next/server";
import { checkFixedWindowRateLimit } from "@/lib/rate-limit";

export interface RateLimitRule {
  id: string;
  limit: number;
  windowMs: number;
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; retryAfterSec: number };

/**
 * Pluggable rate-limiter interface so a shared store (e.g. Redis / Upstash)
 * can replace the in-memory implementation later without changing route code.
 */
export interface RateLimiter {
  check(key: string, rule: RateLimitRule, nowMs?: number): RateLimitResult;
}

/**
 * Central table of per-route rate limits.
 * Note: DB-counted limits live in their respective domain queries where rows
 * already exist (3 waiting rooms per host, friend caps, 1 pending challenge per pair).
 */
export const ROUTE_LIMITS = {
  roomsCreate: { id: "rooms:create", limit: 10, windowMs: 60_000 },
  roomsJoin: { id: "rooms:join", limit: 20, windowMs: 60_000 },
  roomsPreview: { id: "rooms:preview", limit: 60, windowMs: 60_000 },
  roomsMove: { id: "rooms:move", limit: 120, windowMs: 60_000 },
  roomsEvent: { id: "rooms:event", limit: 30, windowMs: 60_000 },
  roomsAction: { id: "rooms:action", limit: 40, windowMs: 60_000 },
  roomsInviteRoom: { id: "rooms:invite-room", limit: 5, windowMs: 24 * 60 * 60 * 1000 },
  roomsInvite: { id: "rooms:invite", limit: 10, windowMs: 60 * 60 * 1000 },
  analysisSave: { id: "analysis:save", limit: 20, windowMs: 60_000 },
  puzzlesWrite: { id: "puzzles:write", limit: 60, windowMs: 60_000 },
  puzzleCoachUser: { id: "puzzle-coach:user", limit: 200, windowMs: 24 * 60 * 60 * 1000 },
  puzzleCoachGuest: { id: "puzzle-coach:guest", limit: 30, windowMs: 24 * 60 * 60 * 1000 },
  pusherAuth: { id: "pusher:auth", limit: 120, windowMs: 60_000 },
  matchesCreate: { id: "matches:create", limit: 20, windowMs: 60_000 },
  profileUpdate: { id: "profile:update", limit: 20, windowMs: 60_000 },
  friendsWrite: { id: "friends:write", limit: 30, windowMs: 60_000 },
  challengesCreate: { id: "challenges:create", limit: 20, windowMs: 60_000 },
  /** The whole site's share of the AI service, whoever asks. */
  puzzleCoachGuestsTotal: { id: "puzzle-coach:guests", limit: 1000, windowMs: 24 * 60 * 60 * 1000 },
  /** As strict as sign-up, which tells the same thing. */
  emailCheck: { id: "email-check", limit: 15, windowMs: 60 * 60 * 1000 },
  forgotPasswordIp: { id: "forgot-password:ip", limit: 10, windowMs: 60 * 60 * 1000 },
  forgotPasswordEmailGap: { id: "forgot-password:gap", limit: 1, windowMs: 60_000 },
  forgotPasswordEmail: { id: "forgot-password:email", limit: 5, windowMs: 60 * 60 * 1000 },
  bugReportAuthUser: { id: "bug-report:user", limit: 5, windowMs: 60 * 60 * 1000 },
  bugReportAuthIp: { id: "bug-report:auth-ip", limit: 5, windowMs: 60 * 60 * 1000 },
  bugReportGuestIp: { id: "bug-report:guest-ip", limit: 3, windowMs: 60 * 60 * 1000 },
} as const satisfies Record<string, RateLimitRule>;

interface Bucket {
  count: number;
  resetAt: number;
}

const storesByRule = new Map<string, Map<string, Bucket>>();

function getStore(ruleId: string): Map<string, Bucket> {
  let store = storesByRule.get(ruleId);
  if (!store) {
    store = new Map<string, Bucket>();
    storesByRule.set(ruleId, store);
  }
  return store;
}

/**
 * BEST-EFFORT PER INSTANCE on serverless (Vercel):
 * Counters live in a per-process Node `Map`, so they reset on cold starts and
 * are not shared across concurrent serverless instances. Actions that need a
 * firm limit use `checkSharedRateLimit` instead.
 */
export const inMemoryRateLimiter: RateLimiter = {
  check(key, rule, nowMs = Date.now()) {
    return checkFixedWindowRateLimit(`${rule.id}:${key}`, {
      limit: rule.limit,
      windowMs: rule.windowMs,
      nowMs,
      store: getStore(rule.id),
    });
  },
};

export const rateLimiter: RateLimiter = inMemoryRateLimiter;

export function rateLimitResponse(
  retryAfterSec: number,
  message = "Too many requests. Please slow down.",
): NextResponse {
  return NextResponse.json(
    { error: message },
    { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
  );
}

export function resetLimitsForTests(): void {
  storesByRule.clear();
}
