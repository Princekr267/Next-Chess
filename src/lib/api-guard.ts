/**
 * Shared API route guard helpers for Next-Chess.
 *
 * Reality check: these guards stop malformed input, other websites acting as our
 * users (CSRF), and unauthorized/invalid actions. They cannot stop a signed-in
 * user from sending their own valid-looking request with curl, so every route
 * must still re-check authorization and authoritative game state.
 *
 * Pattern for future API routes:
 * 1. Wrap the route handler with `withApiHandler(async (req) => { ... })` so unexpected
 *    errors are logged server-side with a short request id and return a generic 500.
 * 2. Call `const originErr = requireSameOrigin(req); if (originErr) return originErr;`
 *    at the top of mutating handlers (POST/PATCH/PUT/DELETE) for CSRF protection.
 * 3. Authenticate the user (`auth.api.getSession({ headers: req.headers })`) if required.
 * 4. Parse & validate the JSON body with `const parsed = await readJson(req, schema);`
 *    and return `parsed.response` when `!parsed.ok`.
 * 5. Use `jsonError(status, message, extra?)` for consistent error payloads and
 *    `ipHash(getClientIp(req.headers))` when rate-limiting by client IP.
 */
import crypto from "node:crypto";
import { NextResponse } from "next/server";
import type { z } from "zod";

export interface ApiErrorIssue {
  path: string;
  message: string;
}

export interface ApiErrorExtra {
  issues?: ApiErrorIssue[];
  [key: string]: unknown;
}

const DEFAULT_MAX_JSON_BYTES = 16 * 1024; // 16 KB
const EXEMPT_ORIGIN_METHODS = new Set(["GET", "HEAD"]);

/** Build a consistent JSON error response without echoing raw user input. */
export function jsonError(
  status: number,
  message: string,
  extra?: ApiErrorExtra,
): NextResponse {
  return NextResponse.json(
    {
      ...(extra ?? {}),
      error: message,
    },
    { status },
  );
}

/**
 * Read and validate a JSON object body against a Zod schema.
 * - 415 if Content-Type is not application/json
 * - 413 if Content-Length or actual byte length exceeds maxBytes (default 16 KB)
 * - 400 if JSON is invalid, not a plain object, or fails schema validation
 */
export async function readJson<T>(
  req: Request,
  schema: z.ZodType<T>,
  options?: { maxBytes?: number },
): Promise<{ ok: true; data: T } | { ok: false; response: NextResponse }> {
  const maxBytes = options?.maxBytes ?? DEFAULT_MAX_JSON_BYTES;

  const contentType = req.headers.get("content-type")?.toLowerCase() ?? "";
  const mimeType = contentType.split(";")[0]?.trim() ?? "";
  if (mimeType !== "application/json") {
    return {
      ok: false,
      response: jsonError(415, "Content-Type must be application/json"),
    };
  }

  const contentLengthHeader = req.headers.get("content-length");
  if (contentLengthHeader !== null) {
    const declaredBytes = Number(contentLengthHeader);
    if (Number.isFinite(declaredBytes) && declaredBytes > maxBytes) {
      return {
        ok: false,
        response: jsonError(413, "Request body too large"),
      };
    }
  }

  let rawText: string;
  if (req.body) {
    const reader = req.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          totalBytes += value.byteLength;
          if (totalBytes > maxBytes) {
            await reader.cancel().catch(() => {});
            return {
              ok: false,
              response: jsonError(413, "Request body too large"),
            };
          }
          chunks.push(value);
        }
      }
    } catch {
      return {
        ok: false,
        response: jsonError(400, "Failed to read request body"),
      };
    }

    const combined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    rawText = new TextDecoder().decode(combined);
  } else {
    rawText = await req.text();
    const byteLength = new TextEncoder().encode(rawText).byteLength;
    if (byteLength > maxBytes) {
      return {
        ok: false,
        response: jsonError(413, "Request body too large"),
      };
    }
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      response: jsonError(400, "Invalid JSON body"),
    };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      response: jsonError(400, "Request body must be a JSON object"),
    };
  }

  const result = schema.safeParse(parsed);
  if (!result.success) {
    const issues: ApiErrorIssue[] = result.error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    }));
    return {
      ok: false,
      response: jsonError(400, "Validation failed", { issues }),
    };
  }

  return { ok: true, data: result.data };
}

function getAllowedOrigins(): Set<string> {
  const raw = process.env.ALLOWED_ORIGINS ?? "";
  const origins = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return new Set(origins);
}

/**
 * Enforce same-origin requests on mutating HTTP methods (POST/PATCH/PUT/DELETE).
 * GET and HEAD are exempt.
 *
 * Note: This is CSRF defence only and does NOT stop a signed-in user from
 * calling the API with curl.
 */
export function requireSameOrigin(req: Request): NextResponse | null {
  const method = req.method.toUpperCase();
  if (EXEMPT_ORIGIN_METHODS.has(method)) {
    return null;
  }

  const originHeader = req.headers.get("origin");
  if (originHeader) {
    let originUrl: URL;
    try {
      originUrl = new URL(originHeader);
    } catch {
      return jsonError(403, "Forbidden: invalid origin");
    }

    if (originUrl.protocol !== "http:" && originUrl.protocol !== "https:") {
      return jsonError(403, "Forbidden: invalid origin");
    }

    const allowedOrigins = getAllowedOrigins();
    if (allowedOrigins.has(originUrl.origin)) {
      return null;
    }

    const requestHost =
      req.headers.get("host")?.split(",")[0]?.trim() ||
      (() => {
        try {
          return new URL(req.url).host;
        } catch {
          return "";
        }
      })();

    if (requestHost && originUrl.host.toLowerCase() === requestHost.toLowerCase()) {
      return null;
    }

    return jsonError(403, "Forbidden: cross-origin request");
  }

  const secFetchSite = req.headers.get("sec-fetch-site");
  if (secFetchSite === "same-origin") {
    return null;
  }

  return jsonError(403, "Forbidden: missing origin");
}

/**
 * Wrap an API route handler to catch unexpected errors, log them server-side
 * with a short request id, and return a generic 500 JSON error.
 */
export function withApiHandler<TArgs extends unknown[]>(
  handler: (...args: TArgs) => Promise<NextResponse | Response>,
): (...args: TArgs) => Promise<NextResponse | Response> {
  return async (...args: TArgs) => {
    try {
      return await handler(...args);
    } catch (error) {
      const requestId = crypto.randomUUID().slice(0, 8);
      console.error(`[api-error:${requestId}]`, error);
      return jsonError(500, "Something went wrong");
    }
  };
}

/**
 * Extract the client IP using Vercel's `x-vercel-forwarded-for` header only
 * (set/overwritten by Vercel's edge network so clients cannot spoof it).
 */
export function getClientIp(headers: Headers): string {
  const vercelForwarded = headers.get("x-vercel-forwarded-for");
  if (vercelForwarded) {
    const first = vercelForwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return "unknown";
}

/** Hash a client IP with HMAC-SHA256 using BETTER_AUTH_SECRET so raw IPs are never stored. */
export function ipHash(ip: string): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is not configured");
  }
  return crypto.createHmac("sha256", secret).update(ip).digest("hex");
}
