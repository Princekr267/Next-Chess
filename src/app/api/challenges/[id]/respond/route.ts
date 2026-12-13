import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { challenges } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { closeChallengeRoom } from "@/lib/challenges-server";
import { checkFriendWriteRateLimit, triggerUserEventSafe } from "@/lib/friends-server";

export const runtime = "nodejs";

const respondSchema = z.strictObject({
  accept: z.boolean(),
});

/**
 * POST /api/challenges/[id]/respond — recipient accepts or declines a pending challenge.
 * Conditional UPDATE ensures two simultaneous accepts/declines have exactly one winner.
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

    const parsed = await readJson(req, respondSchema);
    if (!parsed.ok) return parsed.response;

    const { accept } = parsed.data;
    const myId = session.user.id;
    const nowMs = Date.now();
    const now = new Date(nowMs);
    const nextStatus = accept ? "accepted" : "declined";

    const txResult = await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(challenges)
        .set({ status: nextStatus, respondedAt: now })
        .where(
          and(
            eq(challenges.id, challengeId),
            eq(challenges.toUserId, myId),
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
        if (existing.toUserId !== myId) {
          return { kind: "forbidden" as const };
        }
        if (existing.status === "pending" && existing.expiresAt <= now) {
          await tx
            .update(challenges)
            .set({ status: "expired", respondedAt: now })
            .where(and(eq(challenges.id, challengeId), eq(challenges.status, "pending")));
          if (existing.roomCreatedByChallenge) {
            await closeChallengeRoom(tx, existing.roomCode, "challenge_expired");
          }
          return { kind: "expired" as const };
        }
        return { kind: "conflict" as const, status: existing.status };
      }

      if (!accept && updated.roomCreatedByChallenge) {
        await closeChallengeRoom(tx, updated.roomCode, "challenge_declined");
      }

      return { kind: "ok" as const, challenge: updated };
    });

    if (txResult.kind === "not_found") {
      return jsonError(404, "Challenge not found");
    }
    if (txResult.kind === "forbidden") {
      return jsonError(403, "Only the recipient can respond to this challenge");
    }
    if (txResult.kind === "expired") {
      return jsonError(409, "Challenge has expired");
    }
    if (txResult.kind === "conflict") {
      return jsonError(409, `Challenge already ${txResult.status}`);
    }

    const { challenge } = txResult;
    const eventName = accept ? "challenge-accepted" : "challenge-declined";

    await Promise.all([
      triggerUserEventSafe(challenge.fromUserId, eventName, {
        challengeId: challenge.id,
        roomCode: challenge.roomCode,
        byUserId: myId,
        byName: session.user.name,
      }),
      triggerUserEventSafe(myId, "challenge-resolved", {
        challengeId: challenge.id,
        roomCode: challenge.roomCode,
        status: nextStatus,
      }),
    ]);

    return NextResponse.json({
      status: nextStatus,
      roomCode: challenge.roomCode,
      challengeId: challenge.id,
    });
  },
);
