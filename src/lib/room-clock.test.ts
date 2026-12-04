import { describe, expect, it } from "vitest";
import { getAdjustedRoomClocks, validateFinishOutcome } from "./room-clock";

const BASE_ROOM = {
  status: "in_progress",
  hostColor: "white",
  timeControl: 300,
  currentFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  pgn: "",
  whiteTimeMs: 300_000,
  blackTimeMs: 300_000,
  lastMoveAt: new Date(1_000_000),
};

describe("getAdjustedRoomClocks", () => {
  it("subtracts elapsed time only from the active turn side during in_progress timed games", () => {
    const adjusted = getAdjustedRoomClocks(BASE_ROOM, 1_015_000);
    expect(adjusted.activeTurn).toBe("white");
    expect(adjusted.whiteTimeMs).toBe(285_000);
    expect(adjusted.blackTimeMs).toBe(300_000);
  });

  it("clamps expired clock at 0 and leaves untimed games unchanged", () => {
    expect(getAdjustedRoomClocks(BASE_ROOM, 2_000_000).whiteTimeMs).toBe(0);

    const untimed = getAdjustedRoomClocks(
      { ...BASE_ROOM, timeControl: 0, whiteTimeMs: null, blackTimeMs: null },
      2_000_000,
    );
    expect(untimed.whiteTimeMs).toBeNull();
    expect(untimed.blackTimeMs).toBeNull();
  });
});

describe("validateFinishOutcome", () => {
  it("rejects fabricated checkmate on a non-checkmate board and accepts real checkmate", () => {
    const fake = validateFinishOutcome({
      room: BASE_ROOM,
      result: "white",
      reason: "checkmate",
    });
    expect(fake.valid).toBe(false);

    // Fool's mate (Black wins)
    const real = validateFinishOutcome({
      room: {
        ...BASE_ROOM,
        currentFen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
      },
      result: "black",
      reason: "checkmate",
    });
    expect(real).toEqual({ valid: true });
  });

  it("validates timeout claims against elapsed active clock time", () => {
    const tooEarly = validateFinishOutcome({
      room: BASE_ROOM,
      result: "black",
      reason: "timeout",
      nowMs: 1_050_000,
    });
    expect(tooEarly.valid).toBe(false);

    const expired = validateFinishOutcome({
      room: BASE_ROOM,
      result: "black",
      reason: "timeout",
      nowMs: 1_301_000,
    });
    expect(expired).toEqual({ valid: true });
  });

  it("rejects draws claimed as resignation and non-draws claimed as draw_agreement", () => {
    expect(
      validateFinishOutcome({ room: BASE_ROOM, result: "draw", reason: "resignation" }).valid,
    ).toBe(false);
    expect(
      validateFinishOutcome({ room: BASE_ROOM, result: "white", reason: "draw_agreement" }).valid,
    ).toBe(false);
    expect(
      validateFinishOutcome({ room: BASE_ROOM, result: "draw", reason: "draw_agreement" }),
    ).toEqual({ valid: true });
  });
});
