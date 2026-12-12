import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { parseOnlineMatchRules } from "@/lib/online-room-rules";
import { cleanupStaleWaitingRooms, createRoom } from "@/lib/room-server";

/**
 * POST /api/rooms — create a new game room.
 *
 * Body: { timeControl?: number, increment?: number, hostColor?: "white"|"black"|"random", rules?: object }
 */
export async function POST(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json({ error: "Sign in to play online" }, { status: 401 });
  }

  const body = await req.json();
  const timeControl: number = body.timeControl ?? 0; // seconds, 0 = casual
  const increment: number = body.increment ?? 0;
  const hostColor: string = body.hostColor ?? "white";
  const rules = parseOnlineMatchRules(body.rules);

  if (
    !Number.isInteger(timeControl) || timeControl < 0 || timeControl > 7200 ||
    !Number.isInteger(increment) || increment < 0 || increment > 60 ||
    (timeControl === 0 && increment !== 0)
  ) {
    return NextResponse.json({ error: "Invalid time control" }, { status: 400 });
  }

  if (hostColor !== "white" && hostColor !== "black" && hostColor !== "random") {
    return NextResponse.json({ error: "Invalid hostColor" }, { status: 400 });
  }

  // Lazy cleanup of stale waiting rooms > 24h (non-fatal)
  await cleanupStaleWaitingRooms(db).catch((err) => {
    console.error("[rooms] Stale waiting room cleanup failed (non-fatal):", err);
  });

  try {
    const room = await createRoom(db, {
      hostUserId: session.user.id,
      hostName: session.user.name,
      timeControl,
      increment,
      hostColor,
      rules,
    });
    return NextResponse.json({ room }, { status: 201 });
  } catch (err) {
    console.error("[rooms] Failed to create room:", err);
    return NextResponse.json({ error: "Failed to generate unique room code" }, { status: 500 });
  }
}
