import { describe, expect, it } from "vitest";
import {
  FRIEND_CODE_LENGTH,
  MAX_FRIENDS,
  MAX_PENDING_OUTGOING,
  canonicalFriendPair,
  checkFriendsCap,
  checkOutgoingPendingCap,
  classifyFriendRequest,
  formatTimeControlLabel,
  generateFriendCode,
  normalizeFriendCode,
} from "./friends";

describe("friends pure helpers", () => {
  it("orders user pairs canonically regardless of argument order and rejects self-pairs", () => {
    expect(canonicalFriendPair("user_b", "user_a")).toEqual({
      userLowId: "user_a",
      userHighId: "user_b",
    });
    expect(canonicalFriendPair("user_a", "user_b")).toEqual({
      userLowId: "user_a",
      userHighId: "user_b",
    });
    expect(() => canonicalFriendPair("user_a", "user_a")).toThrow(/yourself/i);
    expect(() => canonicalFriendPair("", "user_a")).toThrow(/non-empty/i);
  });

  it("normalizes valid 8-char friend codes and rejects ambiguous/malformed ones", () => {
    expect(normalizeFriendCode(" abcd2345 ")).toBe("ABCD2345");
    expect(normalizeFriendCode("ABCD01IL")).toBeNull(); // 0, 1, I, L disallowed
    expect(normalizeFriendCode("ABC")).toBeNull();
    expect(normalizeFriendCode(null)).toBeNull();

    const generated = generateFriendCode();
    expect(generated).toHaveLength(FRIEND_CODE_LENGTH);
    expect(normalizeFriendCode(generated)).toBe(generated);
  });

  it("drives the request state machine cleanly (create, idempotent, auto-accept, conflict)", () => {
    expect(classifyFriendRequest(null, "u1")).toBe("create_pending");
    expect(
      classifyFriendRequest({ status: "pending", requestedBy: "u1" }, "u1"),
    ).toBe("already_pending_outgoing");
    expect(
      classifyFriendRequest({ status: "pending", requestedBy: "u2" }, "u1"),
    ).toBe("auto_accept");
    expect(
      classifyFriendRequest({ status: "accepted", requestedBy: "u2" }, "u1"),
    ).toBe("already_friends");
  });

  it("enforces MAX_FRIENDS (50) and MAX_PENDING_OUTGOING (20) caps", () => {
    expect(checkFriendsCap(MAX_FRIENDS - 1, "You")).toEqual({ ok: true });
    expect(checkFriendsCap(MAX_FRIENDS, "You")).toMatchObject({ ok: false, status: 409 });
    expect(checkFriendsCap(MAX_FRIENDS, "This player")).toMatchObject({ ok: false, status: 409 });

    expect(checkOutgoingPendingCap(MAX_PENDING_OUTGOING - 1)).toEqual({ ok: true });
    expect(checkOutgoingPendingCap(MAX_PENDING_OUTGOING)).toMatchObject({
      ok: false,
      status: 409,
    });
  });

  it("formats time control labels cleanly for challenge notifications", () => {
    expect(formatTimeControlLabel(0, 0)).toBe("Casual (No Clock)");
    expect(formatTimeControlLabel(300, 0)).toBe("5 min + 0s");
    expect(formatTimeControlLabel(180, 2)).toBe("3 min + 2s");
  });
});
