import { beforeEach, describe, expect, it } from "vitest";
import {
  rateLimiter,
  rateLimitResponse,
  resetLimitsForTests,
  ROUTE_LIMITS,
} from "./limits";

describe("limits (H2)", () => {
  beforeEach(() => {
    resetLimitsForTests();
  });

  it("enforces per-rule limits and resets after window expires", () => {
    const rule = { id: "test:rule", limit: 2, windowMs: 10_000 };
    const t0 = 1_000_000;

    expect(rateLimiter.check("u1", rule, t0)).toEqual({ allowed: true });
    expect(rateLimiter.check("u1", rule, t0 + 100)).toEqual({ allowed: true });

    const blocked = rateLimiter.check("u1", rule, t0 + 200);
    expect(blocked).toEqual({ allowed: false, retryAfterSec: 10 });

    // Separate key is unaffected
    expect(rateLimiter.check("u2", rule, t0 + 200)).toEqual({ allowed: true });

    // Window expires
    expect(rateLimiter.check("u1", rule, t0 + 10_000)).toEqual({ allowed: true });
  });

  it("formats 429 response with Retry-After header", async () => {
    const res = rateLimitResponse(7);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("7");
    await expect(res.json()).resolves.toEqual({
      error: "Too many requests. Please slow down.",
    });
  });

  it("defines rules for rooms, join, preview, move, matches, and profile", () => {
    expect(ROUTE_LIMITS.roomsCreate.limit).toBeGreaterThan(0);
    expect(ROUTE_LIMITS.roomsJoin.limit).toBeGreaterThan(0);
    expect(ROUTE_LIMITS.roomsPreview.limit).toBeGreaterThan(0);
    expect(ROUTE_LIMITS.roomsMove.limit).toBeGreaterThan(0);
    expect(ROUTE_LIMITS.matchesCreate.limit).toBeGreaterThan(0);
    expect(ROUTE_LIMITS.profileUpdate.limit).toBeGreaterThan(0);
  });
});
