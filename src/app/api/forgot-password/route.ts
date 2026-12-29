import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getClientIp, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { emailSchema } from "@/lib/schemas/common";
import { checkSharedRateLimit } from "@/lib/shared-rate-limit";

const forgotPasswordSchema = z.strictObject({
  email: emailSchema,
});

/**
 * POST /api/forgot-password
 * Emails a reset link if the address has an account. The reply is the same, and
 * takes as long, either way, so it cannot be used to find out who plays here.
 */
export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const byIp = await checkSharedRateLimit(getClientIp(req.headers), ROUTE_LIMITS.forgotPasswordIp);
  if (!byIp.allowed) return rateLimitResponse(byIp.retryAfterSec, "Too many requests. Please try again later.");

  const parsed = await readJson(req, forgotPasswordSchema);
  if (!parsed.ok) return parsed.response;
  const email = parsed.data.email.toLowerCase();

  const gap = await checkSharedRateLimit(email, ROUTE_LIMITS.forgotPasswordEmailGap);
  const byEmail = gap.allowed ? await checkSharedRateLimit(email, ROUTE_LIMITS.forgotPasswordEmail) : gap;
  if (!byEmail.allowed) {
    return rateLimitResponse(
      byEmail.retryAfterSec,
      gap.allowed
        ? "Too many reset emails for this address. Please try again later."
        : `Please wait ${byEmail.retryAfterSec}s before requesting another reset email.`,
    );
  }

  const headers = new Headers(req.headers);
  after(async () => {
    try {
      await auth.api.requestPasswordReset({ body: { email, redirectTo: "/reset-password" }, headers });
    } catch (err) {
      console.error("[forgot-password] Failed to send reset email:", err instanceof Error ? err.message : "unknown");
    }
  });

  return NextResponse.json({
    ok: true,
    message: "If this email has an account, a reset link is on its way.",
  });
});
