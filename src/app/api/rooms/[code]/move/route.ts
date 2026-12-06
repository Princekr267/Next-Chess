import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getPusherServer } from "@/lib/pusher-server";
import { loadRoomChess } from "@/lib/room-clock";
import {
  isPendingTakebackActive,
  TAKEBACK_COOLDOWN_MS,
} from "@/lib/online-room-rules";
import {
  expireStaleTakebackIfNeeded,
  resolveParticipantColor,
} from "@/lib/room-server";

/**
 * POST /api/rooms/[code]/move — record a move and relay it to the opponent.
 *
 * Body: { from, to, promotion? }
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const session = await auth.api.getSession({ headers: req.headers });

  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const upperCode = code.trim().toUpperCase();
  const body = await req.json();
  const { from, to, promotion } = body;

  if (typeof from !== "string" || typeof to !== "string") {
    return NextResponse.json({ error: "Missing move data" }, { status: 400 });
  }

  const [initialRoom] = await db
    .select()
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode));

  if (!initialRoom) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  if (initialRoom.status !== "in_progress") {
    return NextResponse.json({ error: "Game is not in progress" }, { status: 409 });
  }

  const participant = resolveParticipantColor(initialRoom, session.user.id);
  if (!participant) {
    return NextResponse.json({ error: "Not a participant" }, { status: 403 });
  }

  const nowMs = Date.now();
  const room = await expireStaleTakebackIfNeeded(initialRoom, upperCode, nowMs, false);
  const moverColor = participant.color;

  const chess = loadRoomChess(room.currentFen, room.pgn);
  try {
    const turnColor = chess.turn() === "w" ? "white" : "black";
    if (turnColor !== moverColor) {
      return NextResponse.json({ error: "It is not your turn" }, { status: 409 });
    }
    chess.move({ from, to, promotion });
  } catch {
    return NextResponse.json(
      { error: "Move is not legal for the current position" },
      { status: 409 },
    );
  }

  const now = new Date(nowMs);
  let whiteTimeMs = room.whiteTimeMs;
  let blackTimeMs = room.blackTimeMs;
  if (room.timeControl > 0) {
    const elapsed = room.lastMoveAt
      ? Math.max(0, nowMs - room.lastMoveAt.getTime())
      : 0;
    if (moverColor === "white") {
      whiteTimeMs =
        Math.max(0, (whiteTimeMs ?? room.timeControl * 1000) - elapsed) + room.increment * 1000;
    } else {
      blackTimeMs =
        Math.max(0, (blackTimeMs ?? room.timeControl * 1000) - elapsed) + room.increment * 1000;
    }
  }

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
}
