import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { getPusherServer } from "@/lib/pusher-server";
import { loadRoomChess, TIMEOUT_GRACE_MS } from "@/lib/room-clock";
import {
  isPendingTakebackActive,
  TAKEBACK_COOLDOWN_MS,
} from "@/lib/online-room-rules";
import {
  expireStaleTakebackIfNeeded,
  resolveParticipantColor,
} from "@/lib/room-server";
import { promotionPieceSchema, roomCodeSchema, squareSchema } from "@/lib/schemas/common";

const moveSchema = z.strictObject({
  from: squareSchema,
  to: squareSchema,
  promotion: promotionPieceSchema.optional(),
});

/**
 * POST /api/rooms/[code]/move — record a move and relay it to the opponent.
 *
 * Body: { from, to, promotion? }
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

    const codeCheck = roomCodeSchema.safeParse(code);
    if (!codeCheck.success) {
      return jsonError(400, "Invalid room code");
    }
    const upperCode = codeCheck.data;

    const rl = rateLimiter.check(`${session.user.id}:${upperCode}`, ROUTE_LIMITS.roomsMove);
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSec);
    }

    const parsed = await readJson(req, moveSchema);
    if (!parsed.ok) return parsed.response;
    const { from, to, promotion } = parsed.data;

    const [initialRoom] = await db
      .select()
      .from(gameRooms)
      .where(eq(gameRooms.code, upperCode));

    if (!initialRoom) {
      return jsonError(404, "Room not found");
    }

    if (initialRoom.status !== "in_progress") {
      return jsonError(409, "Game is not in progress");
    }

    const participant = resolveParticipantColor(initialRoom, session.user.id);
    if (!participant) {
      return jsonError(403, "Not a participant");
    }

    const nowMs = Date.now();
    const room = await expireStaleTakebackIfNeeded(initialRoom, upperCode, nowMs, false);
    const moverColor = participant.color;

    // Reject moves when mover's adjusted clock is <= 0 (past network grace)
    let whiteTimeMs = room.whiteTimeMs;
    let blackTimeMs = room.blackTimeMs;
    if (room.timeControl > 0) {
      const elapsed = room.lastMoveAt
        ? Math.max(0, nowMs - room.lastMoveAt.getTime())
        : 0;
      const baseMs =
        (moverColor === "white" ? whiteTimeMs : blackTimeMs) ?? room.timeControl * 1000;
      const remainingBeforeIncrement = baseMs - elapsed;
      if (room.lastMoveAt && remainingBeforeIncrement + TIMEOUT_GRACE_MS <= 0) {
        return jsonError(409, "Clock expired");
      }
      if (moverColor === "white") {
        whiteTimeMs = Math.max(0, remainingBeforeIncrement) + room.increment * 1000;
      } else {
        blackTimeMs = Math.max(0, remainingBeforeIncrement) + room.increment * 1000;
      }
    }

    const chess = loadRoomChess(room.currentFen, room.pgn);
    try {
      const turnColor = chess.turn() === "w" ? "white" : "black";
      if (turnColor !== moverColor) {
        return jsonError(409, "It is not your turn");
      }
      chess.move({ from, to, promotion });
    } catch {
      return jsonError(409, "Move is not legal for the current position");
    }

    const now = new Date(nowMs);

  const hadActiveTakeback = isPendingTakebackActive(room, nowMs);
  const nextCooldownUntil = hadActiveTakeback
    ? new Date(nowMs + TAKEBACK_COOLDOWN_MS)
    : room.takebackCooldownUntil;

  // Compare version & FEN in WHERE so concurrent moves or takeback accepts cannot race.
  const [updated] = await db
    .update(gameRooms)
    .set({
      currentFen: chess.fen(),
      pgn: chess.pgn(),
      prevFen: room.currentFen,
      prevPgn: room.pgn ?? "",
      whiteTimeMs,
      blackTimeMs,
      lastMoveAt: now,
      version: room.version + 1,
      takebackRequestBy: null,
      takebackExpiresAt: null,
      takebackCooldownUntil: nextCooldownUntil,
      drawOfferBy: null,
      drawOfferAcceptedBy: null,
    })
    .where(
      and(
        eq(gameRooms.code, upperCode),
        eq(gameRooms.status, "in_progress"),
        eq(gameRooms.version, room.version),
        eq(gameRooms.currentFen, room.currentFen),
      ),
    )
    .returning({ currentFen: gameRooms.currentFen, version: gameRooms.version });

  if (!updated) {
    return NextResponse.json(
      { error: "Position changed; reload the latest move" },
      { status: 409 },
    );
  }

  // Relay move to the channel (non-fatal)
  try {
    const pusher = getPusherServer();
    await pusher.trigger(`presence-room-${upperCode}`, "move", {
      from,
      to,
      promotion: promotion ?? null,
      fen: chess.fen(),
      pgn: chess.pgn(),
      whiteTimeMs,
      blackTimeMs,
      version: updated.version,
      movedBy: session.user.id,
    });
  } catch (err) {
    console.error("[rooms/move] Pusher trigger failed (non-fatal):", err);
  }

  return NextResponse.json({
    ok: true,
    fen: chess.fen(),
    pgn: chess.pgn(),
    whiteTimeMs,
    blackTimeMs,
    version: updated.version,
  });
});
