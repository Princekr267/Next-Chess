import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms, matches, user } from "@/db/schema";
import { and, count, eq, isNotNull } from "drizzle-orm";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { getPusherServer } from "@/lib/pusher-server";
import { calculateNewRating, getKFactor, resultToScore } from "@/lib/elo";
import { validateFinishOutcome } from "@/lib/room-clock";
import { isRoomUnrated } from "@/lib/online-room-rules";
import { resolveParticipantColor } from "@/lib/room-server";
import { deriveRoomFinishMatchData } from "@/lib/match-records";
import { loadServerOpeningsSafe } from "@/lib/match-records-server";

export const runtime = "nodejs";

const finishSchema = z.strictObject({
  result: z.enum(["white", "black", "draw"]),
  reason: z.string().max(64).optional(),
});

/**
 * POST /api/rooms/[code]/finish — finalize a completed game.
 *
 * Body: { result: "white"|"black"|"draw", reason: string }
 *
 * Security & Rating Rules:
 * - Verifies every outcome server-side via `validateFinishOutcome` (self-resign,
 *   clock timeout, stored accepted draw offer, or strict PGN checkmate/stalemate).
 * - Reads `hintsLimit`/`takebackLimit` directly from DB; skips Elo updates when
 *   hints or takeback are enabled (while still writing `matches` rows with null ratings).
 */
export const POST = withApiHandler(
  async (req: NextRequest, { params }: { params: Promise<{ code: string }> }) => {
    const originErr = requireSameOrigin(req);
    if (originErr) return originErr;

    const { code } = await params;
    const session = await auth.api.getSession({ headers: req.headers });

    if (!session) {
      return jsonError(401, "Not authenticated");
    }

    const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.roomsAction);
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSec);
    }

    const upperCode = code.trim().toUpperCase();
    const parsed = await readJson(req, finishSchema);
    if (!parsed.ok) return parsed.response;

    const { result, reason } = parsed.data;

  const [room] = await db
    .select()
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode));

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const participant = resolveParticipantColor(room, session.user.id);
  if (!participant) {
    return NextResponse.json({ error: "Not a participant" }, { status: 403 });
  }

  if (room.status === "completed") {
    return NextResponse.json({ ok: true, alreadyCompleted: true });
  }

  if (room.status === "abandoned") {
    return NextResponse.json({ ok: true, alreadyAbandoned: true, status: "abandoned" });
  }

  if (room.status !== "in_progress") {
    return NextResponse.json({ error: "Game is not in progress" }, { status: 409 });
  }

  const outcomeCheck = validateFinishOutcome({
    room,
    result,
    reason,
    claimantColor: participant.color,
  });
  if (!outcomeCheck.valid) {
    return NextResponse.json({ error: outcomeCheck.error }, { status: outcomeCheck.status });
  }

  const hostIsWhite = room.hostColor !== "black";
  const whiteUserId = hostIsWhite ? room.hostUserId : room.guestUserId;
  const blackUserId = hostIsWhite ? room.guestUserId : room.hostUserId;
  const whiteName = hostIsWhite ? room.hostName : (room.guestName ?? "Opponent");
  const blackName = hostIsWhite ? (room.guestName ?? "Opponent") : room.hostName;

  const whiteMatchResult =
    result === "white" ? "win" : result === "black" ? "loss" : "draw";
  const blackMatchResult =
    result === "black" ? "win" : result === "white" ? "loss" : "draw";

  // Derive SAN movetext, move count, opening, and canonical draw reason BEFORE the transaction
  const openingsBook = room.pgn ? await loadServerOpeningsSafe() : null;
  const finishDerived = deriveRoomFinishMatchData({
    roomPgn: room.pgn,
    rawReason: reason,
    openingsBook,
  });

  const txResult = await db.transaction(async (tx) => {
    const [completedRoom] = await tx
      .update(gameRooms)
      .set({
        status: "completed",
        result,
        resultReason: reason ?? null,
        takebackRequestBy: null,
        takebackExpiresAt: null,
      })
      .where(and(eq(gameRooms.code, upperCode), eq(gameRooms.status, "in_progress")))
      .returning();

    if (!completedRoom) {
      return { alreadyCompleted: true as const };
    }

    const unrated = isRoomUnrated({
      hintsLimit: completedRoom.hintsLimit,
      takebackLimit: completedRoom.takebackLimit,
    });

    let whiteRatingBefore: number | null = null;
    let whiteRatingAfter: number | null = null;
    let blackRatingBefore: number | null = null;
    let blackRatingAfter: number | null = null;

    if (!unrated) {
      const players: { id: string; rating: number; ratedGames: number }[] = [];
      // Locked, and always in the same order: two games ending together must not
      // overwrite each other's rating change, or wait on each other forever.
      for (const uid of [whiteUserId, blackUserId].sort()) {
        if (uid) {
          const [u] = await tx
            .select({ id: user.id, rating: user.rating })
            .from(user)
            .where(eq(user.id, uid))
            .for("update");
          if (u) {
            const [{ ratedGames }] = await tx
              .select({ ratedGames: count() })
              .from(matches)
              .where(and(eq(matches.userId, uid), isNotNull(matches.ratingAfter)));
            players.push({ ...u, ratedGames: Number(ratedGames ?? 0) });
          }
        }
      }

      const whitePlayer = players.find((p) => p.id === whiteUserId);
      const blackPlayer = players.find((p) => p.id === blackUserId);

      if (whitePlayer && blackPlayer) {
        whiteRatingBefore = whitePlayer.rating;
        blackRatingBefore = blackPlayer.rating;
        const whiteK = getKFactor({
          rating: whiteRatingBefore,
          gamesPlayed: whitePlayer.ratedGames,
        });
        const blackK = getKFactor({
          rating: blackRatingBefore,
          gamesPlayed: blackPlayer.ratedGames,
        });
        whiteRatingAfter = calculateNewRating(
          whiteRatingBefore,
          blackRatingBefore,
          resultToScore(whiteMatchResult as "win" | "loss" | "draw"),
          whiteK,
        );
        blackRatingAfter = calculateNewRating(
          blackRatingBefore,
          whiteRatingBefore,
          resultToScore(blackMatchResult as "win" | "loss" | "draw"),
          blackK,
        );

        await tx.update(user).set({ rating: whiteRatingAfter }).where(eq(user.id, whitePlayer.id));
        await tx.update(user).set({ rating: blackRatingAfter }).where(eq(user.id, blackPlayer.id));
      }
    }

    if (whiteUserId) {
      await tx.insert(matches).values({
        userId: whiteUserId,
        opponentType: "friend",
        playerColor: "white",
        player2Name: blackName,
        opponentUserId: blackUserId ?? undefined,
        roomCode: upperCode,
        result: whiteMatchResult,
        ratingBefore: whiteRatingBefore,
        ratingAfter: whiteRatingAfter,
        pgn: finishDerived.pgn,
        openingEco: finishDerived.openingEco,
        openingName: finishDerived.openingName,
        resultReason: finishDerived.resultReason,
        moveCount: finishDerived.moveCount,
      });
    }
    if (blackUserId) {
      await tx.insert(matches).values({
        userId: blackUserId,
        opponentType: "friend",
        playerColor: "black",
        player2Name: whiteName,
        opponentUserId: whiteUserId ?? undefined,
        roomCode: upperCode,
        result: blackMatchResult,
        ratingBefore: blackRatingBefore,
        ratingAfter: blackRatingAfter,
        pgn: finishDerived.pgn,
        openingEco: finishDerived.openingEco,
        openingName: finishDerived.openingName,
        resultReason: finishDerived.resultReason,
        moveCount: finishDerived.moveCount,
      });
    }

    return {
      alreadyCompleted: false as const,
      unrated,
      whiteRatingBefore,
      whiteRatingAfter,
      blackRatingBefore,
      blackRatingAfter,
    };
  });

  if (txResult.alreadyCompleted) {
    return NextResponse.json({ ok: true, alreadyCompleted: true });
  }

  const {
    unrated,
    whiteRatingBefore,
    whiteRatingAfter,
    blackRatingBefore,
    blackRatingAfter,
  } = txResult;

  try {
    const pusher = getPusherServer();
    await pusher.trigger(`presence-room-${upperCode}`, "game-ended", {
      result,
      reason: reason ?? null,
      unrated,
      whiteRatingBefore,
      whiteRatingAfter,
      blackRatingBefore,
      blackRatingAfter,
    });
  } catch (err) {
    console.error("[rooms/finish] Pusher trigger failed (non-fatal):", err);
  }

  return NextResponse.json({
    ok: true,
    unrated,
    whiteRatingBefore,
    whiteRatingAfter,
    blackRatingBefore,
    blackRatingAfter,
  });
});
