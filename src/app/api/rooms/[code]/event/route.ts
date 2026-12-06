import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { and, eq } from "drizzle-orm";
import { getPusherServer } from "@/lib/pusher-server";
import { resolveParticipantColor } from "@/lib/room-server";

/**
 * POST /api/rooms/[code]/event — persist & broadcast draw offers/responses.
 *
 * Body: { type: "draw-offer"|"draw-response", payload?: { accepted?: boolean } }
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
  const type = body?.type;
  const payload = body?.payload as { accepted?: unknown } | undefined;

  if (type !== "draw-offer" && type !== "draw-response") {
    return NextResponse.json({ error: "Invalid event type" }, { status: 400 });
  }

  const [room] = await db
    .select()
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode));

  if (!room || room.status !== "in_progress") {
    return NextResponse.json({ error: "Game is not in progress" }, { status: 409 });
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

    try {
      const pusher = getPusherServer();
      await pusher.trigger(`presence-room-${upperCode}`, "draw-offer", {
        fromColor: participant.color,
        fromName: session.user.name,
      });
    } catch (err) {
      console.error("[rooms/event] Pusher trigger failed (non-fatal):", err);
    }

    return NextResponse.json({ ok: true });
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

  try {
    const pusher = getPusherServer();
    await pusher.trigger(`presence-room-${upperCode}`, "draw-response", {
      accepted: false,
      fromColor: participant.color,
      fromName: session.user.name,
    });
  } catch (err) {
    console.error("[rooms/event] Pusher trigger failed (non-fatal):", err);
  }

  return NextResponse.json({ ok: true, accepted: false });
}
