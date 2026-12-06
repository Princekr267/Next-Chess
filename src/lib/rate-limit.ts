interface Bucket {
  count: number;
  resetAt: number;
}

const DEFAULT_MAX_BUCKETS = 1000;

/**
 * Best-effort bounded fixed-window in-memory rate limiter for API routes.
 * Note: state lives in the local Node process `Map`, so counters reset on
 * restart and are not shared across multiple server instances/containers.
 * Prunes expired buckets before inserting new keys so memory stays bounded.
 */
export function checkFixedWindowRateLimit(
  key: string,
  options: {
    limit: number;
    windowMs: number;
    nowMs?: number;
    store: Map<string, Bucket>;
  },
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const { limit, windowMs, nowMs = Date.now(), store } = options;

  if (store.size >= DEFAULT_MAX_BUCKETS) {
    for (const [k, bucket] of store) {
      if (bucket.resetAt <= nowMs) {
        store.delete(k);
      }
    }
  }

  const existing = store.get(key);
  if (!existing || existing.resetAt <= nowMs) {
    store.set(key, { count: 1, resetAt: nowMs + windowMs });
    return { allowed: true };
  }

  if (existing.count >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - nowMs) / 1000)),
    };
  }

  existing.count += 1;
  return { allowed: true };
}

/** Extract best-effort client IP from Next.js request headers. */
export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return headers.get("x-real-ip")?.trim() || "unknown";
}
