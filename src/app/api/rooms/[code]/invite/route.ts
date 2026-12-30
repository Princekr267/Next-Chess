import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { gameRooms } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { checkSharedRateLimit } from "@/lib/shared-rate-limit";
import {
  buildFriendInviteEmailHtml,
  sendEmail,
} from "@/lib/email";
import { plainName } from "@/lib/plain-name";
import { emailSchema } from "@/lib/schemas/common";

const inviteSchema = z.strictObject({
  email: emailSchema,
});

const MAX_INVITES_PER_ROOM = 5;
const INVITE_COOLDOWN_MS = 5_000;

interface InviteTracker {
  count: number;
  lastSentAt: number;
}

const roomInviteLog = new Map<string, InviteTracker>();

/**
 * Best-effort in-memory per-instance rate-limit check so a single room cannot
 * spam the email quota (resets on restart and is not shared across instances).
 */
export function checkInviteRateLimit(
  roomCode: string,
  nowMs = Date.now(),
  store: Map<string, InviteTracker> = roomInviteLog,
): { allowed: true } | { allowed: false; reason: string } {
  const existing = store.get(roomCode);
  if (!existing) {
    return { allowed: true };
  }
  if (existing.count >= MAX_INVITES_PER_ROOM) {
    return {
      allowed: false,
      reason: `Invite limit reached (${MAX_INVITES_PER_ROOM} emails per room). Copy the link instead.`,
    };
  }
  if (nowMs - existing.lastSentAt < INVITE_COOLDOWN_MS) {
    return {
      allowed: false,
      reason: "Please wait a few seconds before sending another invite.",
    };
  }
  return { allowed: true };
}

/**
 * POST /api/rooms/[code]/invite — email a direct room invite link to a friend.
 *
 * Body: { email: string }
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

    // Invites carry the sender's address, so it has to be theirs.
    if (session.user.emailVerified === false) {
      return jsonError(403, "Verify your email on your Profile page before sending invites, or copy the link instead.");
    }

    const parsed = await readJson(req, inviteSchema);
    if (!parsed.ok) return parsed.response;

    const recipientEmail = parsed.data.email;
  if (recipientEmail.toLowerCase() === session.user.email.toLowerCase()) {
    return NextResponse.json(
      { error: "You cannot invite your own email address." },
      { status: 400 },
    );
  }

  const upperCode = code.trim().toUpperCase();
  const [room] = await db
    .select()
    .from(gameRooms)
    .where(eq(gameRooms.code, upperCode));

  if (!room) {
    return NextResponse.json({ error: "Room not found" }, { status: 404 });
  }

  if (room.hostUserId !== session.user.id) {
    return NextResponse.json(
      { error: "Only the room host can send email invites." },
      { status: 403 },
    );
  }

  if (room.status !== "waiting") {
    return NextResponse.json(
      { error: "This room is no longer waiting for a player." },
      { status: 409 },
    );
  }

  const now = Date.now();
  const limit = checkInviteRateLimit(upperCode, now);
  if (!limit.allowed) {
    return NextResponse.json({ error: limit.reason }, { status: 429 });
  }
  // Rooms are cheap to open, so the sender has a limit of their own.
  const perRoom = await checkSharedRateLimit(upperCode, ROUTE_LIMITS.roomsInviteRoom);
  if (!perRoom.allowed) {
    return rateLimitResponse(perRoom.retryAfterSec, "Invite limit reached for this room. Copy the link instead.");
  }
  const rl = await checkSharedRateLimit(session.user.id, ROUTE_LIMITS.roomsInvite);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSec, "You have sent a lot of invites. Copy the link instead.");
  }

  const baseUrl = (
    process.env.BETTER_AUTH_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    req.nextUrl.origin
  ).replace(
    /\/$/,
    "",
  );
  const inviteUrl = `${baseUrl}/play?mode=friend&room=${encodeURIComponent(upperCode)}`;
  const timeLabel =
    room.timeControl > 0
      ? `${room.timeControl / 60}m + ${room.increment}s`
      : "Casual (No clock)";

  try {
    await sendEmail({
      to: recipientEmail,
      replyTo: session.user.email,
      subject: `${plainName(session.user.name)} invited you to a Chess Duel (${upperCode})`,
      html: buildFriendInviteEmailHtml({
        hostName: session.user.name,
        roomCode: upperCode,
        inviteUrl,
        timeLabel,
      }),
    });

    if (roomInviteLog.size >= 500) {
      const cutoff = now - 24 * 60 * 60 * 1000;
      for (const [k, tracker] of roomInviteLog) {
        if (tracker.lastSentAt < cutoff) roomInviteLog.delete(k);
      }
    }
    const prev = roomInviteLog.get(upperCode);
    roomInviteLog.set(upperCode, {
      count: (prev?.count ?? 0) + 1,
      lastSentAt: now,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[rooms/invite] Failed to send invite email:", err);
    return NextResponse.json(
      { error: "Failed to send invite email. Please try copying the link." },
      { status: 500 },
    );
  }
});
