import crypto from "node:crypto";
import type { NextRequest, NextResponse } from "next/server";

/**
 * Best-effort abuse controls for bug reports without database storage:
 * - Signed cooldown cookie (60 s)
 * - In-memory per-instance rate limiters (via RateLimiter)
 * - In-memory per-instance duplicate content window (10 min)
 *
 * Reality check: on Vercel serverless, in-memory Maps and cookies are
 * best-effort per instance/browser; a Vercel Firewall WAF rate-limit rule
 * on `POST /api/bug-reports` provides the enforceable edge layer.
 */

export const REPORT_COOLDOWN_COOKIE = "nc_report_cd";
export const REPORT_COOLDOWN_MS = 60_000;
export const REPORT_DUPLICATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_DUPLICATE_ENTRIES = 500;

const recentReportHashes = new Map<string, number>();

function getCookieSecret(): string | null {
  return process.env.BETTER_AUTH_SECRET || null;
}

export function createCooldownCookieValue(nowMs = Date.now()): string | null {
  const secret = getCookieSecret();
  if (!secret) return null;
  const ts = String(nowMs);
  const sig = crypto.createHmac("sha256", secret).update(ts).digest("hex");
  return `${ts}.${sig}`;
}

export function checkCooldownCookie(
  req: NextRequest,
  nowMs = Date.now(),
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const secret = getCookieSecret();
  if (!secret) return { allowed: true };

  const raw = req.cookies.get(REPORT_COOLDOWN_COOKIE)?.value;
  if (!raw) return { allowed: true };

  const dotIdx = raw.indexOf(".");
  if (dotIdx <= 0) return { allowed: true };

  const tsStr = raw.slice(0, dotIdx);
  const sigHex = raw.slice(dotIdx + 1);
  if (!/^\d+$/.test(tsStr) || !/^[a-f0-9]{64}$/.test(sigHex)) {
    return { allowed: true };
  }

  const expectedHex = crypto.createHmac("sha256", secret).update(tsStr).digest("hex");
  const actualBuf = Buffer.from(sigHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");
  if (
    actualBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(actualBuf, expectedBuf)
  ) {
    return { allowed: true };
  }

  const issuedAtMs = Number(tsStr);
  const elapsedMs = nowMs - issuedAtMs;
  if (elapsedMs >= 0 && elapsedMs < REPORT_COOLDOWN_MS) {
    const retryAfterSec = Math.max(1, Math.ceil((REPORT_COOLDOWN_MS - elapsedMs) / 1000));
    return { allowed: false, retryAfterSec };
  }

  return { allowed: true };
}

export function attachCooldownCookie(res: NextResponse, nowMs = Date.now()): void {
  const value = createCooldownCookieValue(nowMs);
  if (!value) return;
  res.cookies.set(REPORT_COOLDOWN_COOKIE, value, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: Math.ceil(REPORT_COOLDOWN_MS / 1000),
    secure: process.env.NODE_ENV === "production",
  });
}

function hashReportContent(title: string, description: string): string {
  return crypto
    .createHash("sha256")
    .update(`${title}\n${description}`)
    .digest("hex");
}

export function isDuplicateReport(
  title: string,
  description: string,
  nowMs = Date.now(),
): boolean {
  const key = hashReportContent(title, description);
  const expiresAt = recentReportHashes.get(key);
  if (expiresAt !== undefined && expiresAt > nowMs) {
    return true;
  }
  if (expiresAt !== undefined) {
    recentReportHashes.delete(key);
  }
  return false;
}

export function recordReportContent(
  title: string,
  description: string,
  nowMs = Date.now(),
): void {
  if (recentReportHashes.size >= MAX_DUPLICATE_ENTRIES) {
    for (const [k, exp] of recentReportHashes) {
      if (exp <= nowMs) {
        recentReportHashes.delete(k);
      }
    }
    if (recentReportHashes.size >= MAX_DUPLICATE_ENTRIES) {
      const oldestKey = recentReportHashes.keys().next().value;
      if (oldestKey) recentReportHashes.delete(oldestKey);
    }
  }
  recentReportHashes.set(hashReportContent(title, description), nowMs + REPORT_DUPLICATE_WINDOW_MS);
}

export function resetBugReportServerStateForTests(): void {
  recentReportHashes.clear();
}
