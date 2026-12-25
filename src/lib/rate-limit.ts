interface Bucket {
  count: number;
  resetAt: number;
}

const DEFAULT_MAX_BUCKETS = 1000;
/** Past this many live keys the oldest are dropped, so a flood cannot grow memory without end. */
const HARD_MAX_BUCKETS = 10_000;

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

  if (store.size >= HARD_MAX_BUCKETS && !store.has(key)) {
    const oldest = store.keys().next().value;
    if (oldest !== undefined) store.delete(oldest);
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
