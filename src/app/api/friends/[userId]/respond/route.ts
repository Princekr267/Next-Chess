import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships } from "@/db/schema";
import { canonicalFriendPair, checkFriendsCap } from "@/lib/friends";
import {
  checkFriendWriteRateLimit,
  countUserFriendStats,
  triggerUserEventSafe,
} from "@/lib/friends-server";

export const runtime = "nodejs";

/**
 * POST /api/friends/[userId]/respond — accept or decline an incoming friend request.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const rl = checkFriendWriteRateLimit(session.user.id);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many friend actions. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  const { userId } = await params;
  const targetUserId = userId.trim();
  if (!targetUserId || targetUserId === session.user.id) {
    return NextResponse.json({ error: "Invalid userId" }, { status: 400 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  if (
    typeof body !== "object" ||
    body === null ||
    !("accept" in body) ||
    typeof (body as { accept?: unknown }).accept !== "boolean"
  ) {
    return NextResponse.json({ error: "Missing boolean accept field" }, { status: 400 });
  }

  const accept = (body as { accept: boolean }).accept;
  const pair = canonicalFriendPair(session.user.id, targetUserId);

  const outcome = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: friendships.id,
        status: friendships.status,
        requestedBy: friendships.requestedBy,
      })
      .from(friendships)
      .where(
        and(
          eq(friendships.userLowId, pair.userLowId),
          eq(friendships.userHighId, pair.userHighId),
        ),
      )
      .limit(1);

    if (!existing) {
      return { status: 404 as const, error: "Friend request not found" };
    }
    if (existing.status === "accepted") {
      return { status: 409 as const, error: "Already friends" };
    }
    if (existing.requestedBy === session.user.id) {
      return { status: 404 as const, error: "Friend request not found" };
    }

    if (!accept) {
      const [deleted] = await tx
        .delete(friendships)
        .where(
          and(
            eq(friendships.id, existing.id),
            eq(friendships.status, "pending"),
            eq(friendships.requestedBy, targetUserId),
          ),
        )
        .returning({ id: friendships.id });

      if (!deleted) {
        return { status: 404 as const, error: "Friend request not found" };
      }
      return { status: 200 as const, action: "declined" as const };
    }

    const myStats = await countUserFriendStats(tx, session.user.id);
    const myCap = checkFriendsCap(myStats.acceptedCount, "You");
    if (!myCap.ok) return { status: myCap.status, error: myCap.error };

    const requesterStats = await countUserFriendStats(tx, targetUserId);
    const reqCap = checkFriendsCap(requesterStats.acceptedCount, "This player");
    if (!reqCap.ok) return { status: reqCap.status, error: reqCap.error };

    const now = new Date();
    const [accepted] = await tx
      .update(friendships)
      .set({ status: "accepted", respondedAt: now })
      .where(
        and(
          eq(friendships.id, existing.id),
          eq(friendships.status, "pending"),
          eq(friendships.requestedBy, targetUserId),
        ),
      )
      .returning({ id: friendships.id });

    if (!accepted) {
      return { status: 409 as const, error: "Request state changed; please refresh." };
    }

    return { status: 200 as const, action: "accepted" as const };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  if (outcome.action === "accepted") {
    await triggerUserEventSafe(targetUserId, "friend-accepted", {
      byUserId: session.user.id,
      byName: session.user.name,
    });
  } else {
    await triggerUserEventSafe(targetUserId, "friend-removed", {
      byUserId: session.user.id,
    });
  }

  return NextResponse.json({ ok: true, status: outcome.action });
}
