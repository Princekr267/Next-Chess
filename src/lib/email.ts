/**
 * Transactional email helper using Brevo's HTTP v3 API.
 *
 * Reads credentials from `.env`:
 * - BREVO_API_KEY
 * - BREVO_SENDER_EMAIL
 * - BREVO_SENDER_NAME (optional, defaults to "Next-Chess")
 */

const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  replyTo?: string;
}

export interface SendEmailDependencies {
  fetchImpl?: typeof fetch;
  apiKey?: string;
  senderEmail?: string;
  senderName?: string;
}

/** Validate a basic email address format. */
export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length <= 254 && EMAIL_PATTERN.test(trimmed);
}

/** Escape user-supplied strings before embedding them in HTML emails. */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Send a transactional email via Brevo's REST API.
 * Awaiting this call ensures Vercel/serverless functions finish delivery before exiting.
 */
export async function sendEmail(
  { to, subject, html, replyTo }: SendEmailInput,
  deps: SendEmailDependencies = {},
): Promise<void> {
  const apiKey = deps.apiKey ?? process.env.BREVO_API_KEY;
  const senderEmail = deps.senderEmail ?? process.env.BREVO_SENDER_EMAIL;
  const senderName = deps.senderName ?? process.env.BREVO_SENDER_NAME ?? "Next-Chess";
  const fetchFn = deps.fetchImpl ?? fetch;

  if (!apiKey) {
    throw new Error("Missing BREVO_API_KEY environment variable.");
  }
  if (!senderEmail) {
    throw new Error("Missing BREVO_SENDER_EMAIL environment variable.");
  }
  if (!isValidEmail(to)) {
    throw new Error("Invalid recipient email address.");
  }

  const payload: {
    sender: { name: string; email: string };
    to: Array<{ email: string }>;
    subject: string;
    htmlContent: string;
    replyTo?: { email: string };
  } = {
    sender: { name: senderName, email: senderEmail },
    to: [{ email: to.trim() }],
    subject,
    htmlContent: html,
  };

  if (replyTo && isValidEmail(replyTo)) {
    payload.replyTo = { email: replyTo.trim() };
  }

  const response = await fetchFn(BREVO_SEND_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "api-key": apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorText = await response.text().catch(() => "");
    throw new Error(
      `Brevo email request failed (${response.status}): ${errorText || response.statusText}`,
    );
  }
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `
  <div style="font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#191007;padding:32px 16px;color:#1c1206;">
    <div style="max-width:520px;margin:0 auto;background:#fffdfa;border-radius:16px;border:2px solid #f59e0b;padding:28px;box-shadow:0 8px 24px rgba(0,0,0,0.35);">
      <div style="font-size:20px;font-weight:900;margin-bottom:12px;">♟ ${escapeHtml(title)}</div>
      ${bodyHtml}
      <hr style="border:none;border-top:1px solid #f3e8d2;margin:24px 0 12px;" />
      <p style="font-size:12px;color:#78716c;margin:0;">Next-Chess · Play locally, challenge Stockfish, or duel friends online.</p>
    </div>
  </div>`;
}

export function buildVerificationEmailHtml({
  name,
  url,
}: {
  name: string;
  url: string;
}): string {
  const safeName = escapeHtml(name || "Tactician");
  const safeUrl = escapeHtml(url);
  return wrapEmailLayout(
    "Verify Your Next-Chess Email",
    `
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">Hi <strong>${safeName}</strong>,</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px;">
      Confirm your email address to verify your Next-Chess account:
    </p>
    <p style="margin:0 0 20px;">
      <a href="${safeUrl}" style="display:inline-block;background:#fbbf24;color:#1c1206;font-weight:800;text-decoration:none;padding:12px 22px;border-radius:10px;border:2px solid #000;">
        Verify Email Address
      </a>
    </p>
    <p style="font-size:12px;color:#57534e;line-height:1.5;margin:0;">
      If the button doesn&apos;t work, copy this link into your browser:<br />
      <span style="word-break:break-all;color:#92400e;">${safeUrl}</span>
    </p>`,
  );
}

export function buildPasswordResetEmailHtml({
  name,
  url,
}: {
  name: string;
  url: string;
}): string {
  const safeName = escapeHtml(name || "Tactician");
  const safeUrl = escapeHtml(url);
  return wrapEmailLayout(
    "Reset Your Next-Chess Password",
    `
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">Hi <strong>${safeName}</strong>,</p>
    <p style="font-size:14px;line-height:1.6;margin:0 0 20px;">
      We received a request to reset your password. Click below to choose a new one:
    </p>
    <p style="margin:0 0 20px;">
      <a href="${safeUrl}" style="display:inline-block;background:#fbbf24;color:#1c1206;font-weight:800;text-decoration:none;padding:12px 22px;border-radius:10px;border:2px solid #000;">
        Reset Password
      </a>
    </p>
    <p style="font-size:12px;color:#57534e;line-height:1.5;margin:0;">
      This link expires in 1 hour. If you didn&apos;t request a reset, you can safely ignore this email.
    </p>`,
  );
}

export function buildFriendInviteEmailHtml({
  hostName,
  roomCode,
  inviteUrl,
  timeLabel,
}: {
  hostName: string;
  roomCode: string;
  inviteUrl: string;
  timeLabel: string;
}): string {
  const safeHost = escapeHtml(hostName);
  const safeCode = escapeHtml(roomCode);
  const safeUrl = escapeHtml(inviteUrl);
  const safeTime = escapeHtml(timeLabel);
  return wrapEmailLayout(
    "You're Invited to a Chess Duel!",
    `
    <p style="font-size:14px;line-height:1.6;margin:0 0 16px;">
      <strong>${safeHost}</strong> challenged you to an online Friend Duel on Next-Chess!
    </p>
    <div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:10px;padding:12px 16px;margin:0 0 20px;font-size:13px;">
      <div><strong>Room Code:</strong> <span style="font-family:monospace;font-size:16px;letter-spacing:2px;">${safeCode}</span></div>
      <div style="margin-top:4px;"><strong>Time Control:</strong> ${safeTime}</div>
    </div>
    <p style="margin:0 0 20px;">
      <a href="${safeUrl}" style="display:inline-block;background:#a855f7;color:#ffffff;font-weight:800;text-decoration:none;padding:12px 22px;border-radius:10px;border:2px solid #000;">
        Join Duel Room
      </a>
    </p>
    <p style="font-size:12px;color:#57534e;line-height:1.5;margin:0;">
      Or enter code <strong>${safeCode}</strong> on the Friend Duel page.
    </p>`,
  );
}
