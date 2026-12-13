import { NextRequest, NextResponse } from "next/server";
import { and, eq, lte, or } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { challenges } from "@/db/schema";
import { jsonError, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { closeChallengeRoom } from "@/lib/challenges-server";
import { triggerUserEventSafe } from "@/lib/friends-server";

export const runtime = "nodejs";

/**
 * POST /api/challenges/[id]/expire — idempotent lazy expiry called by either party
 * when their local countdown reaches zero. Succeeds only when `expires_at <= now`.
 */
export const POST = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ id: string }> }) => {
    const originErr = requireSameOrigin(req);
    if (originErr) return originErr;

    const session = await auth.api.getSession({ headers: req.headers });
    if (!session) {
      return jsonError(401, "Not signed in");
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
        .set({ status: "expired", respondedAt: now })
        .where(
          and(
            eq(challenges.id, challengeId),
            or(eq(challenges.fromUserId, myId), eq(challenges.toUserId, myId)),
            eq(challenges.status, "pending"),
            lte(challenges.expiresAt, now),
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
        if (existing.fromUserId !== myId && existing.toUserId !== myId) {
          return { kind: "forbidden" as const };
        }
        if (existing.status === "pending" && existing.expiresAt > now) {
          return { kind: "not_expired_yet" as const };
        }
        return { kind: "already_resolved" as const, challenge: existing };
      }

      if (updated.roomCreatedByChallenge) {
        await closeChallengeRoom(tx, updated.roomCode, "challenge_expired");
      }

      return { kind: "transitioned" as const, challenge: updated };
    });

    if (txResult.kind === "not_found") {
      return jsonError(404, "Challenge not found");
    }
    if (txResult.kind === "forbidden") {
      return jsonError(403, "Not a participant in this challenge");
    }
    if (txResult.kind === "not_expired_yet") {
      return jsonError(409, "Challenge has not expired yet");
    }

    const { challenge } = txResult;

    if (txResult.kind === "transitioned") {
      await Promise.all([
        triggerUserEventSafe(challenge.fromUserId, "challenge-resolved", {
          challengeId: challenge.id,
          roomCode: challenge.roomCode,
          status: "expired",
        }),
        triggerUserEventSafe(challenge.toUserId, "challenge-resolved", {
          challengeId: challenge.id,
          roomCode: challenge.roomCode,
          status: "expired",
        }),
      ]);
    }

    return NextResponse.json({
      status: challenge.status,
      roomCode: challenge.roomCode,
      challengeId: challenge.id,
    });
  },
);
