import { NextRequest, NextResponse } from "next/server";
import { eq, inArray, or } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { friendships, user } from "@/db/schema";
import { jsonError, withApiHandler } from "@/lib/api-guard";
import type { FriendUserSummary } from "@/lib/friends";
import { getOnlineUserIds } from "@/lib/friends-server";

export const runtime = "nodejs";

/**
 * GET /api/friends — returns `{ friends, incoming, outgoing }` for the signed-in user.
 * Never returns email addresses.
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return jsonError(401, "Not signed in");
  }

  const myId = session.user.id;
  const rows = await db
    .select({
      userLowId: friendships.userLowId,
      userHighId: friendships.userHighId,
      requestedBy: friendships.requestedBy,
      status: friendships.status,
      createdAt: friendships.createdAt,
      respondedAt: friendships.respondedAt,
    })
    .from(friendships)
    .where(or(eq(friendships.userLowId, myId), eq(friendships.userHighId, myId)));

  if (rows.length === 0) {
    return NextResponse.json({ friends: [], incoming: [], outgoing: [] });
  }

  const otherIds = Array.from(
    new Set(rows.map((r) => (r.userLowId === myId ? r.userHighId : r.userLowId))),
  );

  const users = await db
    .select({
      id: user.id,
      name: user.name,
      image: user.image,
      rating: user.rating,
    })
    .from(user)
    .where(inArray(user.id, otherIds));

  const userById = new Map(users.map((u) => [u.id, u]));

  const friends: FriendUserSummary[] = [];
  const incoming: FriendUserSummary[] = [];
  const outgoing: FriendUserSummary[] = [];

  const onlineUserIds = await getOnlineUserIds();

  for (const row of rows) {
    const otherId = row.userLowId === myId ? row.userHighId : row.userLowId;
    const profile = userById.get(otherId);
    if (!profile) continue;

    const summary: FriendUserSummary = {
      id: profile.id,
      name: profile.name,
      image: profile.image,
      rating: profile.rating,
      since: (row.respondedAt ?? row.createdAt).toISOString(),
      ...(row.status === "accepted"
        ? { online: onlineUserIds ? onlineUserIds.has(profile.id) : false }
        : {}),
    };

    if (row.status === "accepted") {
      friends.push(summary);
    } else if (row.requestedBy === myId) {
      outgoing.push(summary);
    } else {
      incoming.push(summary);
    }
  }

  const byRecent = (a: FriendUserSummary, b: FriendUserSummary) =>
    b.since.localeCompare(a.since);

  friends.sort(byRecent);
  incoming.sort(byRecent);
  outgoing.sort(byRecent);

  return NextResponse.json({ friends, incoming, outgoing });
});
