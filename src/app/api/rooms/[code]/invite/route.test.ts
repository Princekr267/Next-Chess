import { describe, it, expect } from "vitest";
import { checkInviteRateLimit } from "./route";

describe("checkInviteRateLimit", () => {
  it("allows the first invite and blocks rapid repeats within cooldown", () => {
    const store = new Map<string, { count: number; lastSentAt: number }>();

    expect(checkInviteRateLimit("ROOM01", 10_000, store)).toEqual({ allowed: true });

    store.set("ROOM01", { count: 1, lastSentAt: 10_000 });
    const tooFast = checkInviteRateLimit("ROOM01", 12_000, store);
    expect(tooFast.allowed).toBe(false);

    expect(checkInviteRateLimit("ROOM01", 15_000, store)).toEqual({ allowed: true });
  });

  it("blocks further invites once the per-room cap is reached", () => {
    const store = new Map<string, { count: number; lastSentAt: number }>();
    store.set("ROOM02", { count: 5, lastSentAt: 1_000 });

    const blocked = checkInviteRateLimit("ROOM02", 60_000, store);
    expect(blocked.allowed).toBe(false);
    if (!blocked.allowed) {
      expect(blocked.reason).toMatch(/Invite limit reached/i);
    }
  });
});
