import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { user } from "@/db/schema";
import { isValidEmail } from "@/lib/email";
import { checkFixedWindowRateLimit, getClientIp } from "@/lib/rate-limit";

const ipRateStore = new Map<string, { count: number; resetAt: number }>();
const emailRateStore = new Map<string, { count: number; resetAt: number }>();

export function checkForgotPasswordEligibility(
  foundUser: { email: string; emailVerified: boolean } | undefined,
): { eligible: true } | { eligible: false; status: number; error: string } {
  if (!foundUser) {
    return {
      eligible: false,
      status: 404,
      error: "No account found with this email address.",
    };
  }
  if (!foundUser.emailVerified) {
    return {
      eligible: false,
      status: 403,
      error:
        "This email is not verified yet. Please sign in and verify your email on your Profile page first.",
    };
  }
  return { eligible: true };
}

/**
 * POST /api/forgot-password
 * Sends a password reset email ONLY if the email exists in the database
 * AND is already verified, and reports real delivery failures instead of
 * claiming the email was sent.
 */
export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req.headers);
  const ipLimit = checkFixedWindowRateLimit(`fp-ip:${clientIp}`, {
    limit: 6,
    windowMs: 60_000,
    store: ipRateStore,
  });
  if (!ipLimit.allowed) {
    return NextResponse.json(
      { error: `Too many requests. Please wait ${ipLimit.retryAfterSec}s and try again.` },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const rawEmail =
    typeof body === "object" && body !== null && "email" in body
      ? (body as { email?: unknown }).email
      : undefined;

  if (typeof rawEmail !== "string" || !isValidEmail(rawEmail)) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 },
    );
  }

  const normalizedEmail = rawEmail.trim().toLowerCase();

  const emailLimit = checkFixedWindowRateLimit(`fp-email:${normalizedEmail}`, {
    limit: 1,
    windowMs: 60_000,
    store: emailRateStore,
  });
  if (!emailLimit.allowed) {
    return NextResponse.json(
      {
        error: `Please wait ${emailLimit.retryAfterSec}s before requesting another reset email.`,
      },
      { status: 429 },
    );
  }

  try {
    const [foundUser] = await db
      .select({
        email: user.email,
        emailVerified: user.emailVerified,
      })
      .from(user)
      .where(sql`lower(${user.email}) = ${normalizedEmail}`)
      .limit(1);

    const check = checkForgotPasswordEligibility(foundUser);
    if (!check.eligible) {
      return NextResponse.json({ error: check.error }, { status: check.status });
    }

    await auth.api.requestPasswordReset({
      body: {
        email: foundUser.email,
        redirectTo: "/reset-password",
      },
      headers: req.headers,
    });

    return NextResponse.json({
      ok: true,
      message: "Password reset link sent!",
    });
  } catch (err) {
    console.error("[forgot-password] Failed to send reset email:", err);
    return NextResponse.json(
      { error: "Failed to send reset email. Please try again later." },
      { status: 500 },
    );
  }
}
