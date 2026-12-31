import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimiter, rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { broadcast } from "@/lib/broadcast";
import { resolveParticipantColor } from "@/lib/room-server";

const eventSchema = z.strictObject({
  type: z.enum(["draw-offer", "draw-response", "draw-cancel"]),
  payload: z.strictObject({ accepted: z.boolean().optional() }).optional(),
});

/**
 * POST /api/rooms/[code]/event — persist & broadcast draw offers/responses.
 *
 * Body: { type: "draw-offer"|"draw-response", payload?: { accepted?: boolean } }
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

    const rl = rateLimiter.check(session.user.id, ROUTE_LIMITS.roomsEvent);
    if (!rl.allowed) {
      return rateLimitResponse(rl.retryAfterSec);
    }

    const upperCode = code.trim().toUpperCase();
    const parsed = await readJson(req, eventSchema);
    if (!parsed.ok) return parsed.response;

    const { type, payload } = parsed.data;

  const [room] = await db
    .select()
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode));

    if (!room) {
      return jsonError(404, "Room not found");
    }

    if (room.status !== "in_progress") {
      return jsonError(409, "Game is not in progress");
    }

  const participant = resolveParticipantColor(room, session.user.id);
  if (!participant) {
    return NextResponse.json({ error: "Not a participant" }, { status: 403 });
  }

  if (type === "draw-offer") {
    if (room.drawOfferBy === participant.color) {
      return NextResponse.json({ error: "Draw offer already pending" }, { status: 409 });
    }

    const [updated] = await db
      .update(gameRooms)
      .set({
        drawOfferBy: participant.color,
        drawOfferAcceptedBy: null,
      })
      .where(and(eq(gameRooms.code, upperCode), eq(gameRooms.status, "in_progress")))
      .returning({ id: gameRooms.id });

    if (!updated) {
      return NextResponse.json({ error: "Game state changed" }, { status: 409 });
    }

    await broadcast(`presence-room-${upperCode}`, "draw-offer", {
      fromColor: participant.color,
      fromName: session.user.name,
    });

    return NextResponse.json({ ok: true });
  }

  if (type === "draw-cancel") {
    // Idempotent: if the offer was already declined, accepted, cleared by a move, or expired, succeed quietly.
    if (room.drawOfferBy !== participant.color) {
      return NextResponse.json({ ok: true, alreadyCleared: true });
    }

    await db
      .update(gameRooms)
      .set({
        drawOfferBy: null,
        drawOfferAcceptedBy: null,
      })
      .where(
        and(
          eq(gameRooms.code, upperCode),
          eq(gameRooms.status, "in_progress"),
          eq(gameRooms.drawOfferBy, participant.color),
        ),
      );

    await broadcast(`presence-room-${upperCode}`, "draw-cancel", {
      fromColor: participant.color,
    });

    return NextResponse.json({ ok: true, cancelled: true });
  }

  // draw-response: only the opponent of drawOfferBy may accept or decline
  if (room.drawOfferBy !== participant.opponentColor) {
    return NextResponse.json({ error: "No pending draw offer from opponent" }, { status: 409 });
  }

  const accepted = payload?.accepted === true;
  if (accepted) {
    const [updated] = await db
      .update(gameRooms)
      .set({ drawOfferAcceptedBy: participant.color })
      .where(
        and(
          eq(gameRooms.code, upperCode),
          eq(gameRooms.status, "in_progress"),
          eq(gameRooms.drawOfferBy, participant.opponentColor),
        ),
      )
      .returning({ id: gameRooms.id });

    if (!updated) {
      return NextResponse.json({ error: "Draw offer no longer active" }, { status: 409 });
    }

    return NextResponse.json({ ok: true, accepted: true });
  }

  // Declined: clear stored offer & notify opponent
  await db
    .update(gameRooms)
    .set({
      drawOfferBy: null,
      drawOfferAcceptedBy: null,
    })
    .where(and(eq(gameRooms.code, upperCode), eq(gameRooms.status, "in_progress")));

  await broadcast(`presence-room-${upperCode}`, "draw-response", {
    accepted: false,
    fromColor: participant.color,
    fromName: session.user.name,
  });

  return NextResponse.json({ ok: true, accepted: false });
});
