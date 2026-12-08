import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { user } from "@/db/schema";
import { generateFriendCode } from "@/lib/friends";

export const runtime = "nodejs";

/**
 * GET /api/friends/me — returns the signed-in user's 8-char friend code,
 * generating and persisting one lazily on first access with collision retry.
 */
export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const [existing] = await db
    .select({ friendCode: user.friendCode })
    .from(user)
    .where(eq(user.id, session.user.id))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  if (existing.friendCode) {
    return NextResponse.json({ friendCode: existing.friendCode });
  }

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateFriendCode();
    try {
      const [updated] = await db
        .update(user)
        .set({ friendCode: candidate })
        .where(and(eq(user.id, session.user.id), isNull(user.friendCode)))
        .returning({ friendCode: user.friendCode });

      if (updated?.friendCode) {
        return NextResponse.json({ friendCode: updated.friendCode });
      }

      // Another concurrent request may have populated friendCode first
      const [reloaded] = await db
        .select({ friendCode: user.friendCode })
        .from(user)
        .where(eq(user.id, session.user.id))
        .limit(1);
      if (reloaded?.friendCode) {
        return NextResponse.json({ friendCode: reloaded.friendCode });
      }
    } catch (err) {
      const pgCode =
        typeof err === "object" && err !== null && "code" in err
          ? (err as { code?: string }).code
          : undefined;
      if (pgCode !== "23505" || attempt === 4) {
        console.error("[friends/me] Failed to assign friend code:", err);
        return NextResponse.json(
          { error: "Failed to generate friend code" },
          { status: 500 },
        );
      }
    }
  }

  return NextResponse.json(
    { error: "Failed to generate unique friend code" },
    { status: 500 },
  );
}
