import { createHmac } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { db } from "@/db";
import { rateLimits } from "@/db/schema";
import { rateLimiter, type RateLimitResult, type RateLimitRule } from "@/lib/limits";

/** Visitor addresses and emails are stored only as a keyed hash. */
function storedKey(rule: RateLimitRule, key: string): string {
  const hash = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "").update(key).digest("hex");
  return `${rule.id}:${hash.slice(0, 40)}`;
}

/**
 * A request limit counted in the database, so every server shares one count and
 * a restart does not reset it. It costs a query, so it is for actions that are
 * rare, send email, cost money or guard an account; the rest use `rateLimiter`.
 *
 * The in-memory limit runs first and still applies when the database cannot be
 * reached or the `rate_limits` table is missing, so a fault never locks anyone out.
 */
export async function checkSharedRateLimit(
  key: string,
  rule: RateLimitRule,
  nowMs = Date.now(),
): Promise<RateLimitResult> {
  const local = rateLimiter.check(key, rule, nowMs);
  if (!local.allowed || !process.env.DATABASE_URL) return local;

  try {
    const expired = sql`${rateLimits.resetAt} <= ${nowMs}::bigint`;
    const [row] = await db
      .insert(rateLimits)
      .values({ key: storedKey(rule, key), count: 1, resetAt: nowMs + rule.windowMs })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: sql`case when ${expired} then 1 else least(${rateLimits.count} + 1, ${rule.limit + 1}::int) end`,
          resetAt: sql`case when ${expired} then ${nowMs + rule.windowMs}::bigint else ${rateLimits.resetAt} end`,
        },
      })
      .returning({ count: rateLimits.count, resetAt: rateLimits.resetAt });

    if (Math.random() < 0.02) {
      await db.delete(rateLimits).where(lt(rateLimits.resetAt, nowMs));
    }
    if (row && row.count > rule.limit) {
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((row.resetAt - nowMs) / 1000)) };
    }
    return { allowed: true };
  } catch (err) {
    console.error(
      "[rate-limit] Shared count failed, using this server's own:",
      err instanceof Error ? err.message.split("\n")[0].slice(0, 160) : "unknown",
    );
    return local;
  }
}
