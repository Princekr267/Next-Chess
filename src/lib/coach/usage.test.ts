import { describe, expect, it, vi } from "vitest";
import { computeRemainingQuota, consumeUserDailyQuota, getUtcDateKey } from "./usage";

describe("daily usage quota & UTC boundary math", () => {
  it("computes UTC date keys cleanly across midnight boundaries", () => {
    const beforeMidnight = new Date("2026-12-06T23:59:59.000Z");
    const afterMidnight = new Date("2026-12-07T00:00:00.000Z");
    expect(getUtcDateKey(beforeMidnight)).toBe("2026-12-06");
    expect(getUtcDateKey(afterMidnight)).toBe("2026-12-07");

    expect(computeRemainingQuota(3, 10)).toBe(7);
    expect(computeRemainingQuota(15, 10)).toBe(0);
  });

  it("enforces atomic conditional quota in DB", async () => {
    const dbAllow = {
      execute: vi.fn(async () => ({ rows: [{ count: 4 }] })),
    };
    const resAllowed = await consumeUserDailyQuota(dbAllow, "user-1", 10);
    expect(resAllowed).toEqual({ allowed: true, count: 4 });

    const dbDenied = {
      execute: vi.fn(async () => ({ rows: [] })),
    };
    const resDenied = await consumeUserDailyQuota(dbDenied, "user-1", 10);
    expect(resDenied).toEqual({ allowed: false });
  });
});
