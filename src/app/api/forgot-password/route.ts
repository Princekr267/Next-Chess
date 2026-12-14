import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { user } from "@/db/schema";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { checkFixedWindowRateLimit, getClientIp } from "@/lib/rate-limit";
import { emailSchema } from "@/lib/schemas/common";

const forgotPasswordSchema = z.strictObject({
  email: emailSchema,
});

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
export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const clientIp = getClientIp(req.headers);
  const ipLimit = checkFixedWindowRateLimit(`fp-ip:${clientIp}`, {
    limit: 6,
    windowMs: 60_000,
    store: ipRateStore,
  });
  if (!ipLimit.allowed) {
    return jsonError(
      429,
      `Too many requests. Please wait ${ipLimit.retryAfterSec}s and try again.`,
    );
  }

  const parsed = await readJson(req, forgotPasswordSchema);
  if (!parsed.ok) return parsed.response;

  const normalizedEmail = parsed.data.email.toLowerCase();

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
});
