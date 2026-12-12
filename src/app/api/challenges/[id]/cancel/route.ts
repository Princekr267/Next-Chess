import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { challenges } from "@/db/schema";
import { jsonError, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { closeChallengeRoom } from "@/lib/challenges-server";
import { checkFriendWriteRateLimit, triggerUserEventSafe } from "@/lib/friends-server";

export const runtime = "nodejs";

/**
 * POST /api/challenges/[id]/cancel — sender cancels a pending challenge.
 * Closes the room if it was created by the challenge flow.
 */
export const POST = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const originErr = requireSameOrigin(req);
    if (originErr) return originErr;

    const session = await auth.api.getSession({ headers: req.headers });
    if (!session) {
      return jsonError(401, "Not signed in");
    }

    const rl = checkFriendWriteRateLimit(session.user.id);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } },
      );
    }

    const { id: rawId } = await params;
    const challengeId = Number(rawId);
    if (!Number.isInteger(challengeId) || challengeId <= 0) {
      return jsonError(400, "Invalid challenge id");
    }

    const myId = session.user.id;
    const now = new Date();

    const txResult = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(challenges)
        .set({ status: "cancelled", respondedAt: now })
        .where(
          and(
            eq(challenges.id, challengeId),
            eq(challenges.fromUserId, myId),
            eq(challenges.status, "pending"),
            gt(challenges.expiresAt, now),
          ),
        )
        .returning();

      if (!updated) {
        const [existing] = await tx
          .select()
          .from(challenges)
          .where(eq(challenges.id, challengeId))
          .limit(1);

        if (!existing) {
          return { kind: "not_found" as const };
        }
        if (existing.fromUserId !== myId) {
          return { kind: "forbidden" as const };
        }
        return { kind: "conflict" as const, status: existing.status };
      }

      if (updated.roomCreatedByChallenge) {
        await closeChallengeRoom(tx, updated.roomCode, "challenge_cancelled");
      }

      return { kind: "ok" as const, challenge: updated };
    });

    if (txResult.kind === "not_found") {
      return jsonError(404, "Challenge not found");
    }
    if (txResult.kind === "forbidden") {
      return jsonError(403, "Only the sender can cancel this challenge");
    }
    if (txResult.kind === "conflict") {
      return jsonError(409, `Challenge already ${txResult.status}`);
    }

    const { challenge } = txResult;

    await Promise.all([
      triggerUserEventSafe(challenge.toUserId, "challenge-cancelled", {
        challengeId: challenge.id,
        roomCode: challenge.roomCode,
        byUserId: myId,
      }),
      triggerUserEventSafe(myId, "challenge-resolved", {
        challengeId: challenge.id,
        roomCode: challenge.roomCode,
        status: "cancelled",
      }),
    ]);

    return NextResponse.json({
      status: "cancelled",
      roomCode: challenge.roomCode,
      challengeId: challenge.id,
    });
  },
);
