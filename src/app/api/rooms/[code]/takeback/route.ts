import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { getPusherServer } from "@/lib/pusher-server";
import {
  buildTakebackAcceptValues,
  checkTakebackRequestEligibility,
  isPendingTakebackExpired,
  TAKEBACK_COOLDOWN_MS,
  TAKEBACK_EXPIRE_MS,
} from "@/lib/online-room-rules";
import {
  expireStaleTakebackIfNeeded,
  resolveParticipantColor,
} from "@/lib/room-server";

/**
 * POST /api/rooms/[code]/takeback — handle takeback request lifecycle.
 *
 * Body:
 * - `{ action: "request" }`
 * - `{ action: "respond", accept: boolean }`
 * - `{ action: "expire" }`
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
  const body = await req.json().catch(() => ({}));
  const action = body?.action;

  if (action !== "request" && action !== "respond" && action !== "expire") {
    return NextResponse.json({ error: "Invalid takeback action" }, { status: 400 });
  }

  const [initialRoom] = await db
    .select()
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode));

  if (!initialRoom) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const participant = resolveParticipantColor(initialRoom, session.user.id);
  if (!participant) {
    return NextResponse.json({ error: "Not a participant" }, { status: 403 });
  }

  if (initialRoom.status !== "in_progress") {
    return NextResponse.json({ error: "Game is not in progress" }, { status: 409 });
  }

  const nowMs = Date.now();

  if (action === "expire") {
    if (!isPendingTakebackExpired(initialRoom, nowMs)) {
      return NextResponse.json({ ok: true, expired: false });
    }
    const updated = await expireStaleTakebackIfNeeded(initialRoom, upperCode, nowMs, true);
    return NextResponse.json({
      ok: true,
      expired: true,
      cooldownUntil: updated.takebackCooldownUntil?.toISOString() ?? null,
    });
  }

  // Expire any stale pending request before handling new actions
  const room = await expireStaleTakebackIfNeeded(initialRoom, upperCode, nowMs, true);

  if (action === "request") {
    const check = checkTakebackRequestEligibility(room, participant.color, nowMs);
    if (!check.ok) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    const expiresAt = new Date(nowMs + TAKEBACK_EXPIRE_MS);
    const [updated] = await db
      .update(gameRooms)
      .set({
        takebackRequestBy: participant.color,
        takebackExpiresAt: expiresAt,
      })
      .where(
        and(
          eq(gameRooms.code, upperCode),
          eq(gameRooms.status, "in_progress"),
          eq(gameRooms.version, room.version),
        ),
      )
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Position changed before request was sent" },
        { status: 409 },
      );
    }

    try {
      const pusher = getPusherServer();
      await pusher.trigger(`presence-room-${upperCode}`, "takeback-request", {
        fromColor: participant.color,
        fromName: session.user.name,
        expiresAt: expiresAt.toISOString(),
        remainingMs: TAKEBACK_EXPIRE_MS,
        version: updated.version,
      });
    } catch (err) {
      console.error("[rooms/takeback] Pusher request trigger failed (non-fatal):", err);
    }

    return NextResponse.json({
      ok: true,
      expiresAt: expiresAt.toISOString(),
      remainingMs: TAKEBACK_EXPIRE_MS,
    });
  }

  // action === "respond": only the opponent of takebackRequestBy may accept/decline
  if (room.takebackRequestBy !== participant.opponentColor) {
    return NextResponse.json(
      { error: "No active takeback request from opponent" },
      { status: 409 },
    );
  }

  const requesterColor = participant.opponentColor;
  const accept = body?.accept === true;
  const now = new Date(nowMs);

  if (!accept) {
    const cooldownUntil = new Date(nowMs + TAKEBACK_COOLDOWN_MS);
    const [declined] = await db
      .update(gameRooms)
      .set({
        takebackRequestBy: null,
        takebackExpiresAt: null,
        takebackCooldownUntil: cooldownUntil,
      })
      .where(
        and(
          eq(gameRooms.code, upperCode),
          eq(gameRooms.status, "in_progress"),
          eq(gameRooms.version, room.version),
          eq(gameRooms.takebackRequestBy, requesterColor),
        ),
      )
      .returning();

    if (!declined) {
      return NextResponse.json({ error: "Takeback request already resolved" }, { status: 409 });
    }

    try {
      const pusher = getPusherServer();
      await pusher.trigger(`presence-room-${upperCode}`, "takeback-response", {
        accepted: false,
        reason: "declined",
        requesterColor,
        cooldownUntil: cooldownUntil.toISOString(),
        version: declined.version,
      });
    } catch (err) {
      console.error("[rooms/takeback] Pusher decline trigger failed (non-fatal):", err);
    }

    return NextResponse.json({
      ok: true,
      accepted: false,
      cooldownUntil: cooldownUntil.toISOString(),
    });
  }

  // accept === true: atomically restore snapshot (FEN/PGN/turn only, keep clocks, reset lastMoveAt)
  if (!room.prevFen) {
    return NextResponse.json(
      { error: "No previous move snapshot available" },
      { status: 409 },
    );
  }

  const acceptValues = buildTakebackAcceptValues(room, requesterColor, now);

  const [acceptedRoom] = await db
    .update(gameRooms)
    .set(acceptValues)
    .where(
      and(
        eq(gameRooms.code, upperCode),
        eq(gameRooms.status, "in_progress"),
        eq(gameRooms.version, room.version),
        eq(gameRooms.takebackRequestBy, requesterColor),
      ),
    )
    .returning();

  if (!acceptedRoom) {
    return NextResponse.json(
      { error: "Move or state changed before takeback could be applied" },
      { status: 409 },
    );
  }

  try {
    const pusher = getPusherServer();
    await pusher.trigger(`presence-room-${upperCode}`, "takeback-response", {
      accepted: true,
      requesterColor,
      fen: acceptedRoom.currentFen,
      pgn: acceptedRoom.pgn,
      version: acceptedRoom.version,
      whiteTimeMs: acceptedRoom.whiteTimeMs,
      blackTimeMs: acceptedRoom.blackTimeMs,
      whiteTakebacksUsed: acceptedRoom.whiteTakebacksUsed,
      blackTakebacksUsed: acceptedRoom.blackTakebacksUsed,
      cooldownUntil: acceptedRoom.takebackCooldownUntil?.toISOString() ?? null,
    });
    await pusher.trigger(`presence-room-${upperCode}`, "assist-update", {
      assistType: "takeback",
      byColor: requesterColor,
      whiteHintsUsed: acceptedRoom.whiteHintsUsed,
      blackHintsUsed: acceptedRoom.blackHintsUsed,
      whiteTakebacksUsed: acceptedRoom.whiteTakebacksUsed,
      blackTakebacksUsed: acceptedRoom.blackTakebacksUsed,
    });
  } catch (err) {
    console.error("[rooms/takeback] Pusher accept trigger failed (non-fatal):", err);
  }

  return NextResponse.json({
    ok: true,
    accepted: true,
    fen: acceptedRoom.currentFen,
    pgn: acceptedRoom.pgn,
    version: acceptedRoom.version,
    whiteTimeMs: acceptedRoom.whiteTimeMs,
    blackTimeMs: acceptedRoom.blackTimeMs,
    whiteTakebacksUsed: acceptedRoom.whiteTakebacksUsed,
    blackTakebacksUsed: acceptedRoom.blackTakebacksUsed,
    cooldownUntil: acceptedRoom.takebackCooldownUntil?.toISOString() ?? null,
  });
}
