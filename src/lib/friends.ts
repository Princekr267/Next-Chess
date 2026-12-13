import { generateRoomCode } from "@/lib/room-code";

export const FRIEND_CODE_LENGTH = 8;
export const MAX_FRIENDS = 50;
export const MAX_PENDING_OUTGOING = 20;
export const CHALLENGE_TTL_MS = 2 * 60 * 1000;
export const CHALLENGE_PAIR_COOLDOWN_MS = 5_000;

/** Bounded per-user write rate limit across friend API routes (best-effort in-memory). */
export const FRIEND_WRITE_RATE_LIMIT = {
  limit: 30,
  windowMs: 60_000,
} as const;

const FRIEND_CODE_REGEX = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$/;

export interface FriendUserSummary {
  id: string;
  name: string;
  image: string | null;
  rating: number;
  since: string;
  online?: boolean;
}

export interface CanonicalFriendPair {
  userLowId: string;
  userHighId: string;
}

/**
 * Normalizes two distinct user IDs into a canonical ordered pair (`userLowId < userHighId`)
 * so A->B and B->A always map to the same single `friendships` row.
 */
export function canonicalFriendPair(userIdA: string, userIdB: string): CanonicalFriendPair {
  const a = userIdA.trim();
  const b = userIdB.trim();
  if (!a || !b) {
    throw new Error("Both user IDs must be non-empty");
  }
  if (a === b) {
    throw new Error("Cannot create a friendship with yourself");
  }
  return a < b
    ? { userLowId: a, userHighId: b }
    : { userLowId: b, userHighId: a };
}

/**
 * Validates and normalizes an 8-character friend code using the unambiguous room-code alphabet.
 * Returns `null` when invalid.
 */
export function normalizeFriendCode(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().toUpperCase();
  return FRIEND_CODE_REGEX.test(cleaned) ? cleaned : null;
}

/** Generates a fresh 8-char friend code using the unambiguous alphabet. */
export function generateFriendCode(): string {
  return generateRoomCode(FRIEND_CODE_LENGTH);
}

export type FriendshipRequestTransition =
  | "create_pending"
  | "auto_accept"
  | "already_pending_outgoing"
  | "already_friends";

export interface ExistingFriendshipSnapshot {
  status: string;
  requestedBy: string;
}

/**
 * Pure request state machine:
 * - No row -> create pending request
 * - Already accepted -> conflict (409)
 * - Pending from caller -> idempotent no-op
 * - Pending from target (reverse request exists) -> auto-accept!
 */
export function classifyFriendRequest(
  existing: ExistingFriendshipSnapshot | null | undefined,
  callerId: string,
): FriendshipRequestTransition {
  if (!existing) return "create_pending";
  if (existing.status === "accepted") return "already_friends";
  return existing.requestedBy === callerId
    ? "already_pending_outgoing"
    : "auto_accept";
}

export function checkFriendsCap(
  acceptedCount: number,
  targetLabel: "You" | "This player" = "You",
): { ok: true } | { ok: false; status: 409; error: string } {
  if (acceptedCount >= MAX_FRIENDS) {
    return {
      ok: false,
      status: 409,
      error:
        targetLabel === "You"
          ? `Friend limit reached (${MAX_FRIENDS} friends max). Remove a friend to add another.`
          : `This player has already reached the ${MAX_FRIENDS}-friend limit.`,
    };
  }
  return { ok: true };
}

export function checkOutgoingPendingCap(
  outgoingCount: number,
): { ok: true } | { ok: false; status: 409; error: string } {
  if (outgoingCount >= MAX_PENDING_OUTGOING) {
    return {
      ok: false,
      status: 409,
      error: `Pending outgoing request limit reached (${MAX_PENDING_OUTGOING} max). Cancel one first.`,
    };
  }
  return { ok: true };
}

export function formatTimeControlLabel(timeControl: number, increment: number): string {
  if (timeControl <= 0) return "Casual (No Clock)";
  const mins = Math.round(timeControl / 60);
  return `${mins} min + ${increment}s`;
}
