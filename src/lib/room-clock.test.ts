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
  drawOfferBy: null as string | null,
  drawOfferAcceptedBy: null as string | null,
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
  it("rejects fabricated checkmate and corrupt PGN, and accepts checkmate verified via PGN replay", () => {
    const fake = validateFinishOutcome({
      room: BASE_ROOM,
      result: "white",
      reason: "checkmate",
    });
    expect(fake.valid).toBe(false);

    // Corrupt PGN must NOT fall back silently to a checkmate FEN
    const corruptPgn = validateFinishOutcome({
      room: {
        ...BASE_ROOM,
        currentFen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
        pgn: "1. invalidmove",
      },
      result: "black",
      reason: "checkmate",
    });
    expect(corruptPgn.valid).toBe(false);

    // Real Fool's mate replayed via PGN (Black wins)
    const real = validateFinishOutcome({
      room: {
        ...BASE_ROOM,
        currentFen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
        pgn: "1. f3 e5 2. g4 Qh4#",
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

  it("enforces self-only resignation and rejects spoofed opponent_resignation or opponent_disconnected", () => {
    // Only the resigning player (losing color) may submit resignation
    const spoofedResign = validateFinishOutcome({
      room: BASE_ROOM,
      result: "white",
      reason: "resignation",
      claimantColor: "white",
    });
    expect(spoofedResign.valid).toBe(false);
    if (!spoofedResign.valid) expect(spoofedResign.status).toBe(403);

    const selfResign = validateFinishOutcome({
      room: BASE_ROOM,
      result: "white",
      reason: "resignation",
      claimantColor: "black",
    });
    expect(selfResign).toEqual({ valid: true });

    expect(
      validateFinishOutcome({
        room: BASE_ROOM,
        result: "white",
        reason: "opponent_resignation",
        claimantColor: "white",
      }).valid,
    ).toBe(false);

    expect(
      validateFinishOutcome({
        room: BASE_ROOM,
        result: "white",
        reason: "opponent_disconnected",
        claimantColor: "white",
      }).valid,
    ).toBe(false);
  });

  it("requires a stored accepted opponent offer for draw_agreement", () => {
    // Unilateral draw agreement without stored accepted offer must fail
    const noOffer = validateFinishOutcome({
      room: BASE_ROOM,
      result: "draw",
      reason: "draw_agreement",
      claimantColor: "white",
    });
    expect(noOffer.valid).toBe(false);

    // Pending (unaccepted) offer also fails
    const pendingOffer = validateFinishOutcome({
      room: { ...BASE_ROOM, drawOfferBy: "white", drawOfferAcceptedBy: null },
      result: "draw",
      reason: "draw_agreement",
      claimantColor: "black",
    });
    expect(pendingOffer.valid).toBe(false);

    // Accepted opponent offer passes
    const acceptedOffer = validateFinishOutcome({
      room: { ...BASE_ROOM, drawOfferBy: "white", drawOfferAcceptedBy: "black" },
      result: "draw",
      reason: "draw_agreement",
      claimantColor: "black",
    });
    expect(acceptedOffer).toEqual({ valid: true });
  });
});

describe("timeout endings", () => {
  const NOW = 2_000_000;
  const claim = (room: Partial<typeof BASE_ROOM>, result: "white" | "black") =>
    validateFinishOutcome({
      room: { ...BASE_ROOM, pgn: "", lastMoveAt: new Date(NOW), ...room },
      result,
      reason: "timeout",
      nowMs: NOW,
    });

  it("does not end a game while time is left, and says how much", () => {
    expect(claim({ whiteTimeMs: 2_400 }, "black")).toMatchObject({ valid: false, retryAfterMs: 2_400 });
    expect(claim({ whiteTimeMs: 0 }, "black")).toEqual({ valid: true });
  });

  it("is a draw when the side with time left has only a king", () => {
    expect(
      claim({ currentFen: "7k/5q2/8/8/8/8/8/K7 b - - 0 1", blackTimeMs: 0 }, "white"),
    ).toEqual({ valid: true, result: "draw", reason: "insufficient_material" });
  });

  it("keeps the ending already on the board", () => {
    expect(
      claim({ currentFen: "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1", blackTimeMs: 0 }, "white"),
    ).toMatchObject({ valid: true, result: "draw" });
  });
});
