import { describe, expect, it } from "vitest";
import { checkFixedWindowRateLimit } from "./rate-limit";

describe("checkFixedWindowRateLimit", () => {
  it("allows requests up to the limit and blocks excess requests until window resets", () => {
    const store = new Map<string, { count: number; resetAt: number }>();

    expect(checkFixedWindowRateLimit("ip:1", { limit: 2, windowMs: 60_000, nowMs: 1_000, store })).toEqual({
      allowed: true,
    });
    expect(checkFixedWindowRateLimit("ip:1", { limit: 2, windowMs: 60_000, nowMs: 2_000, store })).toEqual({
      allowed: true,
    });

    const blocked = checkFixedWindowRateLimit("ip:1", {
      limit: 2,
      windowMs: 60_000,
      nowMs: 5_000,
      store,
    });
    expect(blocked).toEqual({ allowed: false, retryAfterSec: 56 });

    expect(checkFixedWindowRateLimit("ip:1", { limit: 2, windowMs: 60_000, nowMs: 61_000, store })).toEqual({
      allowed: true,
    });
  });

  it("stays bounded under a flood of new keys, without forgetting who is over the limit", () => {
    const store = new Map<string, { count: number; resetAt: number }>();
    const options = { limit: 1, windowMs: 60_000, nowMs: 1_000, store };
    for (let i = 0; i < 10_050; i += 1) checkFixedWindowRateLimit(`ip:${i}`, options);
    expect(store.size).toBe(10_000);
    expect(checkFixedWindowRateLimit("ip:10049", options).allowed).toBe(false);
  });
});
