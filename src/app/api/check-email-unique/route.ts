import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";
import { getClientIp } from "@/lib/api-guard";
import { isValidEmail } from "@/lib/email";
import { checkFixedWindowRateLimit } from "@/lib/rate-limit";

const emailCheckStore = new Map<string, { count: number; resetAt: number }>();

/**
 * GET /api/check-email-unique?email=...
 * Checks whether an email address is already registered in the database.
 */
export async function GET(req: NextRequest) {
  const clientIp = getClientIp(req.headers);
  const rateLimit = checkFixedWindowRateLimit(`check-email:${clientIp}`, {
    limit: 30,
    windowMs: 60_000,
    store: emailCheckStore,
  });
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        available: false,
        message: "Too many checks. Please wait a moment and try again.",
      },
      { status: 429 },
    );
  }

  const rawEmail = req.nextUrl.searchParams.get("email") ?? "";
  const normalizedEmail = rawEmail.trim().toLowerCase();

  if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
    return NextResponse.json(
      {
        available: false,
        message: "Please enter a valid email address.",
      },
      { status: 400 },
    );
  }

  try {
    const existing = await db
      .select({ id: user.id })
      .from(user)
      .where(sql`lower(${user.email}) = ${normalizedEmail}`)
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json({
        available: false,
        message: "This email is already registered.",
      });
    }

    return NextResponse.json({
      available: true,
      message: "Email is available.",
    });
  } catch (err) {
    console.error("[check-email-unique] Database query failed:", err);
    return NextResponse.json(
      {
        available: false,
        message: "Could not verify email availability right now.",
      },
      { status: 500 },
    );
  }
}
