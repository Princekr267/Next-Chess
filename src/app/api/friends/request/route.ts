import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships, user } from "@/db/schema";
import {
  canonicalFriendPair,
  checkFriendsCap,
  checkOutgoingPendingCap,
  classifyFriendRequest,
  normalizeFriendCode,
} from "@/lib/friends";
import {
  checkFriendWriteRateLimit,
  countUserFriendStats,
  triggerUserEventSafe,
} from "@/lib/friends-server";

export const runtime = "nodejs";

/**
 * POST /api/friends/request — send a friend request by 8-char friend code.
 * Auto-accepts if the target already sent an incoming pending request.
 */
export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const rl = checkFriendWriteRateLimit(session.user.id);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many friend requests. Please slow down." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const rawCode =
    typeof body === "object" && body !== null && "code" in body
      ? (body as { code?: unknown }).code
      : undefined;

  const code = normalizeFriendCode(rawCode);
  if (!code) {
    return NextResponse.json(
      { error: "Enter a valid 8-character friend code." },
      { status: 400 },
    );
  }

  const [target] = await db
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      rating: user.rating,
    })
    .from(user)
    .where(eq(user.friendCode, code))
    .limit(1);

  if (!target) {
    return NextResponse.json({ error: "Friend code not found" }, { status: 404 });
  }

  if (target.id === session.user.id) {
    return NextResponse.json(
      { error: "You cannot add yourself as a friend" },
      { status: 400 },
    );
  }

  const pair = canonicalFriendPair(session.user.id, target.id);

  const outcome = await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({
        id: friendships.id,
        status: friendships.status,
        requestedBy: friendships.requestedBy,
        createdAt: friendships.createdAt,
        respondedAt: friendships.respondedAt,
      })
      .from(friendships)
      .where(
        and(
          eq(friendships.userLowId, pair.userLowId),
          eq(friendships.userHighId, pair.userHighId),
        ),
      )
      .limit(1);

    const transition = classifyFriendRequest(existing, session.user.id);

    if (transition === "already_friends") {
      return { status: 409 as const, error: "You are already friends with this player" };
    }

    if (transition === "already_pending_outgoing") {
      return {
        status: 200 as const,
        requestStatus: "pending" as const,
        since: (existing?.createdAt ?? new Date()).toISOString(),
      };
    }

    const myStats = await countUserFriendStats(tx, session.user.id);
    const myCap = checkFriendsCap(myStats.acceptedCount, "You");
    if (!myCap.ok) return { status: myCap.status, error: myCap.error };

    if (transition === "auto_accept") {
      const targetStats = await countUserFriendStats(tx, target.id);
      const targetCap = checkFriendsCap(targetStats.acceptedCount, "This player");
      if (!targetCap.ok) return { status: targetCap.status, error: targetCap.error };

      const now = new Date();
      const [accepted] = await tx
        .update(friendships)
        .set({ status: "accepted", respondedAt: now })
        .where(
          and(
            eq(friendships.id, existing!.id),
            eq(friendships.status, "pending"),
            eq(friendships.requestedBy, target.id),
          ),
        )
        .returning({ respondedAt: friendships.respondedAt });

      if (!accepted) {
        return { status: 409 as const, error: "Request state changed; please refresh." };
      }

      return {
        status: 200 as const,
        requestStatus: "accepted" as const,
        since: (accepted.respondedAt ?? now).toISOString(),
      };
    }

    const outCap = checkOutgoingPendingCap(myStats.outgoingCount);
    if (!outCap.ok) return { status: outCap.status, error: outCap.error };

    const now = new Date();
    await tx.insert(friendships).values({
      userLowId: pair.userLowId,
      userHighId: pair.userHighId,
      requestedBy: session.user.id,
      status: "pending",
      createdAt: now,
    });

    return {
      status: 201 as const,
      requestStatus: "pending" as const,
      since: now.toISOString(),
    };
  });

  if ("error" in outcome) {
    return NextResponse.json({ error: outcome.error }, { status: outcome.status });
  }

  if (outcome.requestStatus === "accepted") {
    await triggerUserEventSafe(target.id, "friend-accepted", {
      byUserId: session.user.id,
      byName: session.user.name,
    });
  } else if (outcome.status === 201) {
    await triggerUserEventSafe(target.id, "friend-request", {
      fromUserId: session.user.id,
      fromName: session.user.name,
    });
  }

  return NextResponse.json(
    {
      ok: true,
      status: outcome.requestStatus,
      friend: {
        id: target.id,
        name: target.name,
        image: target.image,
        rating: target.rating,
        since: outcome.since,
      },
    },
    { status: outcome.status },
  );
}
