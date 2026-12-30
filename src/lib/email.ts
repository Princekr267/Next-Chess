/**
 * Transactional email helper using Brevo's HTTP v3 API.
 *
 * Reads credentials from `.env`:
 * - BREVO_API_KEY
 * - BREVO_SENDER_EMAIL
 * - BREVO_SENDER_NAME (optional, defaults to "Next-Chess")
 */

import { plainName } from "@/lib/plain-name";
import { generateRoomCode } from "@/lib/room-code";
import type { BugReportCategory, BugReportContext } from "@/lib/schemas/bug-report";

const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface EmailAttachment {
  name: string;
  content: string; // Base64-encoded file content
}

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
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
 * Verifies both HTTP status and Brevo's returned `messageId` so failures
 * are surfaced honestly instead of showing false success messages.
 */
export async function sendEmail(
  { to, subject, html, text, replyTo, attachments }: SendEmailInput,
  deps: SendEmailDependencies = {},
): Promise<{ messageId: string }> {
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

  const cleanSubject = subject.replace(/[\r\n]+/g, " ").trim();

  const plainText =
    text ??
    html
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();

  const payload: {
    sender: { name: string; email: string };
    to: Array<{ email: string }>;
    subject: string;
    htmlContent: string;
    textContent: string;
    replyTo?: { email: string };
    attachment?: EmailAttachment[];
  } = {
    sender: { name: senderName, email: senderEmail },
    to: [{ email: to.trim() }],
    subject: cleanSubject,
    htmlContent: html,
    textContent: plainText,
  };

  if (replyTo && isValidEmail(replyTo)) {
    payload.replyTo = { email: replyTo.trim() };
  }

  if (attachments && attachments.length > 0) {
    payload.attachment = attachments.map((att) => ({
      name: att.name,
      content: att.content,
    }));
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
    if (response.status === 401 && /ip address/i.test(errorText)) {
      throw new Error(
        "Brevo refused this server's IP address (401). Hosts such as Vercel change address, so turn off IP blocking in Brevo under Settings > Security > Authorized IPs.",
      );
    }
    throw new Error(
      `Brevo email request failed (${response.status}): ${errorText || response.statusText}`,
    );
  }

  const data = (await response.json().catch(() => ({}))) as { messageId?: string };
  if (!data.messageId) {
    throw new Error("Email provider accepted the request without returning a messageId.");
  }

  return { messageId: data.messageId };
}

/**
 * Gmail-safe Claymorphism v2 email layout.
 * Uses table `bgcolor` + 3D top-left highlight / bottom-right shadow bevels
 * because Gmail strips CSS `linear-gradient` and `inset` box-shadows.
 */
function wrapEmailLayout(
  badge: string,
  badgeBg: string,
  badgeColor: string,
  badgeShadowBorder: string,
  title: string,
  bodyHtml: string,
): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#43341e" style="background-color:#43341e;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
    <tr>
      <td align="center" style="padding:32px 14px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background-color:#faf3e4;border-radius:28px;border-top:2px solid #fffdf8;border-left:2px solid #fffdf8;border-right:4px solid #c9b38f;border-bottom:6px solid #bfa67e;">
          <tr>
            <td style="padding:28px 26px;color:#2e2010;">
              <div style="display:inline-block;background-color:${badgeBg};color:${badgeColor};font-size:11px;font-weight:900;letter-spacing:0.06em;text-transform:uppercase;padding:6px 14px;border-radius:9999px;border-top:1px solid #ffffff;border-left:1px solid #ffffff;border-right:2px solid ${badgeShadowBorder};border-bottom:3px solid ${badgeShadowBorder};margin-bottom:16px;">
                ♟ ${escapeHtml(badge)}
              </div>
              <div style="font-size:22px;font-weight:900;color:#2e2010;line-height:1.25;margin:0 0 12px;">
                ${escapeHtml(title)}
              </div>
              ${bodyHtml}
              <div style="height:1px;background-color:#e8dac0;margin:22px 0 12px;"></div>
              <p style="font-size:12px;color:#856c4c;margin:0;">
                Next-Chess · Play locally, challenge the bot, or duel friends online.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>`;
}

function clayButtonHtml(href: string, label: string, bg: string, color: string, shadowBorder: string): string {
  return `
    <a href="${href}" style="display:inline-block;background-color:${bg};color:${color};font-weight:900;font-size:14px;letter-spacing:0.02em;text-decoration:none;padding:13px 24px;border-radius:16px;border-top:2px solid #ffffff;border-left:2px solid #ffffff;border-right:3px solid ${shadowBorder};border-bottom:4px solid ${shadowBorder};">
      ${escapeHtml(label)}
    </a>`;
}

export function buildVerificationEmailHtml({
  name,
  url,
}: {
  name: string;
  url: string;
}): string {
  const safeName = escapeHtml(plainName(name) || "Tactician");
  const safeUrl = escapeHtml(url);
  return wrapEmailLayout(
    "Email Verification",
    "#f5e4b0",
    "#5c3800",
    "#d4b55c",
    "Verify Your Next-Chess Email",
    `
    <p style="font-size:14px;line-height:1.6;color:#3b2c18;margin:0 0 14px;">Hi <strong>${safeName}</strong>,</p>
    <p style="font-size:14px;line-height:1.6;color:#3b2c18;margin:0 0 20px;">
      Confirm your email address to verify your Next-Chess account:
    </p>
    <p style="margin:0 0 20px;">
      ${clayButtonHtml(safeUrl, "Verify Email Address", "#b0e5d0", "#053d2a", "#70b89c")}
    </p>
    <p style="font-size:12px;color:#6e573a;line-height:1.5;margin:0;">
      If the button doesn&apos;t work, paste this link into your browser:<br />
      <span style="word-break:break-all;color:#8a520a;">${safeUrl}</span>
    </p>
    <p style="font-size:12px;color:#6e573a;line-height:1.5;margin:14px 0 0;">
      Didn&apos;t create this account? Someone typed your address. Don&apos;t confirm it. You can ignore this email,
      or choose &quot;Forgot password&quot; on the sign-in page to take the account over.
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
  const safeName = escapeHtml(plainName(name) || "Tactician");
  const safeUrl = escapeHtml(url);
  return wrapEmailLayout(
    "Account Recovery",
    "#f5e4b0",
    "#5c3800",
    "#d4b55c",
    "Reset Your Next-Chess Password",
    `
    <p style="font-size:14px;line-height:1.6;color:#3b2c18;margin:0 0 14px;">Hi <strong>${safeName}</strong>,</p>
    <p style="font-size:14px;line-height:1.6;color:#3b2c18;margin:0 0 20px;">
      We received a request to reset your password. Click below to choose a new one:
    </p>
    <p style="margin:0 0 20px;">
      ${clayButtonHtml(safeUrl, "Reset Password", "#f5e4b0", "#5c3800", "#cfa848")}
    </p>
    <p style="font-size:12px;color:#6e573a;line-height:1.5;margin:0;">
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
  const safeHost = escapeHtml(plainName(hostName) || "A player");
  const safeCode = escapeHtml(roomCode);
  const safeUrl = escapeHtml(inviteUrl);
  const safeTime = escapeHtml(timeLabel);

  const codeTiles = roomCode
    .split("")
    .map(
      (char) => `
        <td align="center" style="padding:0 3px;">
          <div style="width:38px;height:44px;line-height:44px;background-color:#f5e4b0;color:#5c3800;font-family:monospace;font-size:20px;font-weight:900;text-align:center;border-radius:12px;border-top:2px solid #fffdf8;border-left:2px solid #fffdf8;border-right:2px solid #d4b55c;border-bottom:3px solid #c5a142;">
            ${escapeHtml(char)}
          </div>
        </td>`,
    )
    .join("");

  return wrapEmailLayout(
    "Private Room Created",
    "#e0dafc",
    "#250d54",
    "#b09ee6",
    "You're Invited to a Chess Duel",
    `
    <p style="font-size:14px;line-height:1.6;color:#3b2c18;margin:0 0 18px;">
      <strong>${safeHost}</strong> challenged you to an online Friend Duel on Next-Chess.
    </p>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto 16px;">
      <tr>${codeTiles}</tr>
    </table>
    <div style="background-color:#f2e7d2;border-radius:16px;padding:10px 14px;margin:0 0 20px;font-size:12px;font-weight:700;color:#5c3800;text-align:center;border-top:2px solid #dfcfb2;border-left:2px solid #dfcfb2;border-right:1px solid #fffaf0;border-bottom:1px solid #fffaf0;">
      Time Control: <strong>${safeTime}</strong>
    </div>
    <p style="margin:0 0 18px;text-align:center;">
      ${clayButtonHtml(safeUrl, "Join Duel Room ➔", "#e0dafc", "#250d54", "#b09ee6")}
    </p>
    <p style="font-size:12px;color:#6e573a;line-height:1.5;margin:0;text-align:center;">
      Or enter room code <strong>${safeCode}</strong> on the Friend Duel page.
    </p>`,
  );
}

/** Generate a reference ID like `NC-A7K2P9` using the unambiguous crypto alphabet. */
export function generateReportRef(): string {
  return `NC-${generateRoomCode(6)}`;
}

export interface BugReportEmailParams {
  ref: string;
  category: BugReportCategory;
  title: string;
  description: string;
  contactEmail?: string;
  accountId: string | null;
  context?: BugReportContext;
  userAgent: string;
  appVersion: string;
  screenshotCount: number;
}

export function buildBugReportEmail(params: BugReportEmailParams): {
  subject: string;
  html: string;
  text: string;
} {
  const cleanTitle = params.title.replace(/[\r\n]+/g, " ").trim();
  const subject = `[Next-Chess][${params.category}] ${cleanTitle} (${params.ref})`;
  const safeUa = params.userAgent.replace(/[\r\n]+/g, " ").trim().slice(0, 300) || "unknown";
  const ctx = params.context ?? {};

  const contextRows: Array<[string, string]> = [
    ["Reference", params.ref],
    ["Category", params.category],
    ["Contact Email", params.contactEmail ?? "Not provided"],
    ["Account ID", params.accountId ?? "Guest"],
    ["Path", ctx.path ?? "—"],
    ["Mode", ctx.mode ?? "—"],
    ["Room Code", ctx.roomCode ?? "—"],
    ["Match ID", ctx.matchId ?? "—"],
    ["Viewport", ctx.viewport ?? "—"],
    ["App Version", params.appVersion],
    ["Screenshots", params.screenshotCount > 0 ? `${params.screenshotCount} attached` : "None"],
    ["User Agent", safeUa],
  ];

  const metadataHtml = contextRows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:4px 10px 4px 0;font-size:12px;font-weight:700;color:#6e573a;vertical-align:top;">${escapeHtml(k)}</td><td style="padding:4px 0;font-size:12px;color:#2e2010;word-break:break-word;">${escapeHtml(v)}</td></tr>`,
    )
    .join("");

  const html = wrapEmailLayout(
    `Report · ${params.category}`,
    params.category === "bug" ? "#f5c5c5" : params.category === "idea" ? "#b0e5d0" : "#f5e4b0",
    params.category === "bug" ? "#5c1010" : params.category === "idea" ? "#053d2a" : "#5c3800",
    "#c9b38f",
    cleanTitle,
    `
    <div style="background-color:#f2e7d2;border-radius:16px;padding:14px 16px;margin:0 0 18px;font-size:14px;line-height:1.6;color:#2e2010;white-space:pre-wrap;word-break:break-word;">${escapeHtml(params.description)}</div>
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
      ${metadataHtml}
    </table>`,
  );

  const text = [
    subject,
    "",
    params.description,
    "",
    ...contextRows.map(([k, v]) => `${k}: ${v}`),
  ].join("\n");

  return { subject, html, text };
}
