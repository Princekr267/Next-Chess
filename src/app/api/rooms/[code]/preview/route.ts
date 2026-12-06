import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { isRoomUnrated } from "@/lib/online-room-rules";

/**
 * GET /api/rooms/[code]/preview — public-safe pre-join rules preview.
 *
 * Returns only room code, status, host display name (when waiting),
 * host color preference, time control, and match rules (never FEN, PGN,
 * user IDs, or email addresses).
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> },
) {
  const { code } = await params;
  const upperCode = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(upperCode)) {
    return NextResponse.json({ error: "Invalid room code" }, { status: 400 });
  }

  const session = await auth.api.getSession({ headers: req.headers }).catch(() => null);

  const [room] = await db
    .select({
      code: gameRooms.code,
      status: gameRooms.status,
      hostName: gameRooms.hostName,
      hostUserId: gameRooms.hostUserId,
      guestUserId: gameRooms.guestUserId,
      hostColor: gameRooms.hostColor,
      timeControl: gameRooms.timeControl,
      increment: gameRooms.increment,
      hintsLimit: gameRooms.hintsLimit,
      takebackLimit: gameRooms.takebackLimit,
      hintReveal: gameRooms.hintReveal,
    })
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode))
    .limit(1);

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  const isHost = Boolean(session?.user?.id && room.hostUserId === session.user.id);
  const isGuest = Boolean(session?.user?.id && room.guestUserId === session.user.id);
  const viewerRole: "host" | "guest" | "visitor" = isHost
    ? "host"
    : isGuest
      ? "guest"
      : "visitor";

  if (viewerRole === "visitor" && room.status !== "waiting") {
    return NextResponse.json(
      { error: "Room is no longer open for joining", status: room.status },
      { status: 409 },
    );
  }

  return NextResponse.json({
    preview: {
      code: room.code,
      status: room.status,
      hostName: room.hostName,
      hostColor: room.hostColor,
      timeControl: room.timeControl,
      increment: room.increment,
      hintsLimit: room.hintsLimit,
      takebackLimit: room.takebackLimit,
      hintReveal: room.hintReveal === "piece" ? "piece" : "move",
      isUnrated: isRoomUnrated({
        hintsLimit: room.hintsLimit,
        takebackLimit: room.takebackLimit,
      }),
    },
    viewerRole,
    authenticated: Boolean(session?.user?.id),
  });
}
