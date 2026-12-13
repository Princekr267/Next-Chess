import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships } from "@/db/schema";
import { jsonError, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { canonicalFriendPair } from "@/lib/friends";
import {
  checkFriendWriteRateLimit,
  triggerUserEventSafe,
} from "@/lib/friends-server";

export const runtime = "nodejs";

/**
 * DELETE /api/friends/[userId] — remove an accepted friend, cancel an outgoing request,
 * or decline an incoming request. Returns 404 if no relationship exists.
 */
export const DELETE = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ userId: string }> }) => {
    const originErr = requireSameOrigin(req);
    if (originErr) return originErr;

    const session = await auth.api.getSession({ headers: req.headers });
    if (!session) {
      return jsonError(401, "Not signed in");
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

  const pair = canonicalFriendPair(session.user.id, targetUserId);
  const [deleted] = await db
    .delete(friendships)
    .where(
      and(
        eq(friendships.userLowId, pair.userLowId),
        eq(friendships.userHighId, pair.userHighId),
      ),
    )
    .returning({
      id: friendships.id,
      status: friendships.status,
    });

  if (!deleted) {
    return NextResponse.json(
      { error: "Friendship or request not found" },
      { status: 404 },
    );
  }

  await triggerUserEventSafe(targetUserId, "friend-removed", {
    byUserId: session.user.id,
  });

  return NextResponse.json({ ok: true, removedStatus: deleted.status });
});
