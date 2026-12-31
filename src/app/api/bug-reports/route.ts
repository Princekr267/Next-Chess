import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import {
  getClientIp,
  ipHash,
  jsonError,
  readBodyCapped,
  requireSameOrigin,
  withApiHandler,
} from "@/lib/api-guard";
import {
  attachCooldownCookie,
  checkCooldownCookie,
  isDuplicateReport,
  recordReportContent,
} from "@/lib/bug-report-server";
import { detectImageTypeFromMagicBytes } from "@/lib/bug-report-files";
import {
  buildBugReportEmail,
  generateReportRef,
  isValidEmail,
  sendEmail,
  type EmailAttachment,
} from "@/lib/email";
import { rateLimitResponse, ROUTE_LIMITS } from "@/lib/limits";
import { checkSharedRateLimit } from "@/lib/shared-rate-limit";
import {
  bugReportPayloadSchema,
  MAX_REPORT_REQUEST_BYTES,
  MAX_SCREENSHOT_BYTES,
  MAX_SCREENSHOT_FILES,
  MAX_SCREENSHOTS_TOTAL_BYTES,
} from "@/lib/schemas/bug-report";

export const runtime = "nodejs";

const MAX_RECIPIENTS = 5;

/**
 * Addresses in DEVELOPER_EMAIL, separated by commas. Semicolons, spaces and
 * stray quotes are fine too. Bad and repeated addresses are dropped.
 */
function parseRecipients(raw: string | undefined): string[] {
  const all = (raw ?? "").toLowerCase().split(/[\s,;"']+/).filter(isValidEmail);
  return [...new Set(all)].slice(0, MAX_RECIPIENTS);
}

/**
 * POST /api/bug-reports — sends a user bug report or idea directly to DEVELOPER_EMAIL
 * via Brevo (no database storage), with optional screenshots for signed-in users.
 */
export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > MAX_REPORT_REQUEST_BYTES) {
      return jsonError(413, "Request body exceeds 3.5 MB limit");
    }
  }

  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("multipart/form-data")) {
    return jsonError(415, "Content-Type must be multipart/form-data");
  }

  const body = await readBodyCapped(req, MAX_REPORT_REQUEST_BYTES);
  if (!body.ok) return body.response;
  let formData: FormData;
  try {
    formData = await new Response(body.bytes, {
      headers: { "content-type": req.headers.get("content-type") ?? "" },
    }).formData();
  } catch {
    return jsonError(400, "Invalid multipart form data");
  }

  const rawPayload = formData.get("payload");
  if (typeof rawPayload !== "string") {
    return jsonError(400, "Missing payload field");
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(rawPayload);
  } catch {
    return jsonError(400, "Invalid JSON in payload field");
  }

  if (typeof parsedJson !== "object" || parsedJson === null || Array.isArray(parsedJson)) {
    return jsonError(400, "Payload must be a JSON object");
  }

  const validation = bugReportPayloadSchema.safeParse(parsedJson);
  if (!validation.success) {
    const issues = validation.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
    return jsonError(400, "Validation failed", { issues });
  }

  const payload = validation.data;

  // Honeypot: return fake 201 and send nothing when filled by bots
  if (payload.website && payload.website.trim().length > 0) {
    return NextResponse.json({ ref: generateReportRef() }, { status: 201 });
  }

  // Signed cooldown cookie check (60s)
  const cooldown = checkCooldownCookie(req);
  if (!cooldown.allowed) {
    return rateLimitResponse(
      cooldown.retryAfterSec,
      `Please wait ${cooldown.retryAfterSec}s before sending another report.`,
    );
  }

  const session = await auth.api.getSession({ headers: req.headers }).catch(() => null);
  const clientIp = getClientIp(req.headers);
  const clientIpKey = process.env.BETTER_AUTH_SECRET ? ipHash(clientIp) : clientIp;

  if (session?.user?.id) {
    const userRl = await checkSharedRateLimit(session.user.id, ROUTE_LIMITS.bugReportAuthUser);
    if (!userRl.allowed) {
      return rateLimitResponse(userRl.retryAfterSec);
    }
    const ipRl = await checkSharedRateLimit(clientIpKey, ROUTE_LIMITS.bugReportAuthIp);
    if (!ipRl.allowed) {
      return rateLimitResponse(ipRl.retryAfterSec);
    }
  } else {
    const guestRl = await checkSharedRateLimit(clientIpKey, ROUTE_LIMITS.bugReportGuestIp);
    if (!guestRl.allowed) {
      return rateLimitResponse(guestRl.retryAfterSec);
    }
  }

  // Collect uploaded screenshot files
  const rawFiles = [
    ...formData.getAll("screenshots"),
    ...formData.getAll("screenshot"),
  ].filter((entry): entry is File => entry instanceof File && entry.size > 0);

  if (!session?.user?.id && rawFiles.length > 0) {
    return jsonError(403, "Sign in to attach screenshots.");
  }

  if (rawFiles.length > MAX_SCREENSHOT_FILES) {
    return jsonError(400, `Maximum ${MAX_SCREENSHOT_FILES} screenshots allowed.`);
  }

  const attachments: EmailAttachment[] = [];
  let totalFileBytes = 0;

  for (const file of rawFiles) {
    const buf = new Uint8Array(await file.arrayBuffer());
    if (buf.byteLength > MAX_SCREENSHOT_BYTES) {
      return jsonError(413, "Each screenshot must be 1.2 MB or smaller.");
    }
    totalFileBytes += buf.byteLength;
    if (totalFileBytes > MAX_SCREENSHOTS_TOTAL_BYTES) {
      return jsonError(413, "Total screenshots size must be 2.4 MB or smaller.");
    }

    const detected = detectImageTypeFromMagicBytes(buf);
    if (!detected) {
      return jsonError(400, "Screenshots must be valid JPEG, PNG, or WebP images.");
    }

    attachments.push({
      name: `screenshot-${attachments.length + 1}.${detected.ext}`,
      content: Buffer.from(buf).toString("base64"),
    });
  }

  if (isDuplicateReport(payload.title, payload.description)) {
    return jsonError(409, "This report was already submitted recently.");
  }

  const recipients = parseRecipients(process.env.DEVELOPER_EMAIL);
  if (recipients.length === 0) {
    console.error("[bug-reports] DEVELOPER_EMAIL is missing or holds no valid address.");
    return jsonError(503, "Bug reporting is temporarily unavailable.", { retryable: true });
  }

  const ref = generateReportRef();
  const appVersion = process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) || "local";
  const userAgent = req.headers.get("user-agent") ?? "unknown";

  const { subject, html, text } = buildBugReportEmail({
    ref,
    category: payload.category,
    title: payload.title,
    description: payload.description,
    contactEmail: payload.contactEmail,
    accountId: session?.user?.id ?? null,
    context: payload.context,
    userAgent,
    appVersion,
    screenshotCount: attachments.length,
  });

  // One email each, in turn, so nobody sees another developer's address. Once
  // any of them has it the report counts as sent: a retry would send it twice.
  let delivered = 0;
  for (const [i, to] of recipients.entries()) {
    try {
      await sendEmail({
        to,
        subject,
        html,
        text,
        replyTo: payload.contactEmail,
        attachments,
      });
      delivered += 1;
    } catch (err) {
      // Log only non-PII status/ref, never report content or the address
      console.error(
        `[bug-reports] Delivery of ${ref} to recipient ${i + 1} failed:`,
        err instanceof Error ? err.message : "unknown",
      );
    }
  }
  if (delivered === 0) {
    return jsonError(
      502,
      "Could not deliver your report right now. Please retry or copy your report.",
      { retryable: true },
    );
  }

  recordReportContent(payload.title, payload.description);

  const res = NextResponse.json({ ref }, { status: 201 });
  attachCooldownCookie(res);
  return res;
});
