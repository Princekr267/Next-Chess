import { describe, expect, it } from "vitest";
import { ONLINE_MAX_HINTS, ONLINE_MAX_UNDOS } from "./game-settings";
import {
  ABANDON_AFTER_MS,
  buildTakebackAcceptValues,
  checkAbandonEligibility,
  checkTakebackRequestEligibility,
  isPendingTakebackActive,
  isPendingTakebackExpired,
  findUnratedReason,
  isRoomUnrated,
  parseOnlineMatchRules,
  sanitizeNextPath,
  TAKEBACK_COOLDOWN_MS,
  TAKEBACK_EXPIRE_MS,
  type RoomTakebackSnapshotState,
} from "./online-room-rules";

const FEN_START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const FEN_AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";

function makeTakebackRoom(
  overrides: Partial<RoomTakebackSnapshotState> = {},
): RoomTakebackSnapshotState {
  return {
    status: "in_progress",
    takebackLimit: 2,
    currentFen: FEN_AFTER_E4,
    pgn: "1. e4",
    prevFen: FEN_START,
    prevPgn: "",
    whiteTakebacksUsed: 0,
    blackTakebacksUsed: 0,
    whiteTimeMs: 280_000,
    blackTimeMs: 300_000,
    version: 1,
    takebackRequestBy: null,
    takebackExpiresAt: null,
    takebackCooldownUntil: null,
    ...overrides,
  };
}

describe("parseOnlineMatchRules & unrated logic", () => {
  it("clamps flat limits and converts Phase A unlimited settings to online caps", () => {
    expect(parseOnlineMatchRules(null)).toEqual({
      hintsLimit: 0,
      takebackLimit: 0,
      hintReveal: "move",
    });

    expect(
      parseOnlineMatchRules({
        hintsLimit: 99,
        takebackLimit: -5,
        hintReveal: "piece",
      }),
    ).toEqual({
      hintsLimit: ONLINE_MAX_HINTS,
      takebackLimit: 0,
      hintReveal: "piece",
    });

    expect(
      parseOnlineMatchRules({
        hints: { mode: "unlimited", limit: 20 },
        undo: { mode: "limited", limit: 10 },
        hintReveal: "piece",
      }),
    ).toEqual({
      hintsLimit: ONLINE_MAX_HINTS,
      takebackLimit: ONLINE_MAX_UNDOS,
      hintReveal: "piece",
    });
  });

  it("marks duels unrated whenever hints or takeback are enabled", () => {
    expect(isRoomUnrated({ hintsLimit: 0, takebackLimit: 0 })).toBe(false);
    expect(isRoomUnrated({ hintsLimit: 1, takebackLimit: 0 })).toBe(true);
    expect(isRoomUnrated({ hintsLimit: 0, takebackLimit: 2 })).toBe(true);
  });
});

describe("sanitizeNextPath", () => {
  it("allows safe same-origin relative paths and blocks external or protocol-relative URLs", () => {
    expect(sanitizeNextPath("/play?mode=friend&room=ABC123")).toBe(
      "/play?mode=friend&room=ABC123",
    );
    expect(sanitizeNextPath("https://evil.example/phish", "/")).toBe("/");
    expect(sanitizeNextPath("//evil.example/phish", "/")).toBe("/");
    expect(sanitizeNextPath("/\\evil.example", "/")).toBe("/");
    expect(sanitizeNextPath(null, "/")).toBe("/");
    // A browser drops the tab and folds the dot, and would leave the site.
    expect(sanitizeNextPath("/\t/evil.example", "/")).toBe("/");
    expect(sanitizeNextPath("/.//evil.example", "/")).toBe("/");
    expect(sanitizeNextPath("/a/..//evil.example", "/")).toBe("/");
  });
});

describe("takeback state transitions, snapshot restore & cooldowns", () => {
  it("allows request only on opponent's turn with snapshot, quota, no pending request, and outside cooldown", () => {
    const nowMs = 1_000_000;
    expect(checkTakebackRequestEligibility(makeTakebackRoom(), "white", nowMs)).toEqual({
      ok: true,
    });

    // Wrong turn (Black did not play last move)
    const wrongTurn = checkTakebackRequestEligibility(makeTakebackRoom(), "black", nowMs);
    expect(wrongTurn.ok).toBe(false);

    // Exhausted quota
    const noQuota = checkTakebackRequestEligibility(
      makeTakebackRoom({ whiteTakebacksUsed: 2, takebackLimit: 2 }),
      "white",
      nowMs,
    );
    expect(noQuota.ok).toBe(false);

    // Missing snapshot (must play a new move after an accepted takeback)
    const noSnap = checkTakebackRequestEligibility(
      makeTakebackRoom({ prevFen: null }),
      "white",
      nowMs,
    );
    expect(noSnap.ok).toBe(false);

    // Active cooldown (30s)
    const cooling = checkTakebackRequestEligibility(
      makeTakebackRoom({ takebackCooldownUntil: new Date(nowMs + 15_000) }),
      "white",
      nowMs,
    );
    expect(cooling.ok).toBe(false);
    if (!cooling.ok) expect(cooling.status).toBe(429);

    // Expired cooldown allows request again
    expect(
      checkTakebackRequestEligibility(
        makeTakebackRoom({ takebackCooldownUntil: new Date(nowMs - 1) }),
        "white",
        nowMs,
      ),
    ).toEqual({ ok: true });
  });

  it("tracks 15s takeback expiration accurately", () => {
    const baseMs = 500_000;
    const req = {
      takebackRequestBy: "white",
      takebackExpiresAt: new Date(baseMs + TAKEBACK_EXPIRE_MS),
    };
    expect(isPendingTakebackActive(req, baseMs + 10_000)).toBe(true);
    expect(isPendingTakebackExpired(req, baseMs + 10_000)).toBe(false);
    expect(isPendingTakebackActive(req, baseMs + TAKEBACK_EXPIRE_MS)).toBe(false);
    expect(isPendingTakebackExpired(req, baseMs + TAKEBACK_EXPIRE_MS)).toBe(true);
  });

  it("restores only fen/pgn/turn on accept, keeps stored clocks, resets lastMoveAt, and starts 30s cooldown", () => {
    const now = new Date(2_000_000);
    const room = makeTakebackRoom({
      whiteTimeMs: 245_000,
      blackTimeMs: 291_000,
      whiteTakebacksUsed: 0,
      blackTakebacksUsed: 1,
      version: 4,
    });

    const update = buildTakebackAcceptValues(room, "white", now);
    expect(update.currentFen).toBe(FEN_START);
    expect(update.pgn).toBe("");
    expect(update.prevFen).toBeNull();
    expect(update.prevPgn).toBeNull();
    expect(update.whiteTakebacksUsed).toBe(1);
    expect(update.blackTakebacksUsed).toBe(1);
    // Clocks MUST remain unchanged (no time refund) and lastMoveAt resets to now
    expect(update.whiteTimeMs).toBe(245_000);
    expect(update.blackTimeMs).toBe(291_000);
    expect(update.lastMoveAt).toBe(now);
    expect(update.version).toBe(5);
    expect(update.takebackCooldownUntil.getTime()).toBe(now.getTime() + TAKEBACK_COOLDOWN_MS);
  });
});

describe("checkAbandonEligibility", () => {
  it("allows waiting player to claim abandonment only on opponent's turn after ABANDON_AFTER_MS", () => {
    const lastMove = new Date(1_000_000);
    // Current FEN has black to move -> white is waiting
    const tooSoon = checkAbandonEligibility({
      status: "in_progress",
      currentFen: FEN_AFTER_E4,
      pgn: "1. e4",
      lastMoveAt: lastMove,
      claimantColor: "white",
      nowMs: lastMove.getTime() + ABANDON_AFTER_MS - 5000,
    });
    expect(tooSoon.ok).toBe(false);

    // Wrong turn (black cannot claim abandonment on black's own turn)
    const wrongTurn = checkAbandonEligibility({
      status: "in_progress",
      currentFen: FEN_AFTER_E4,
      pgn: "1. e4",
      lastMoveAt: lastMove,
      claimantColor: "black",
      nowMs: lastMove.getTime() + ABANDON_AFTER_MS + 1000,
    });
    expect(wrongTurn.ok).toBe(false);

    const allowed = checkAbandonEligibility({
      status: "in_progress",
      currentFen: FEN_AFTER_E4,
      pgn: "1. e4",
      lastMoveAt: lastMove,
      claimantColor: "white",
      nowMs: lastMove.getTime() + ABANDON_AFTER_MS,
    });
    expect(allowed).toEqual({ ok: true });
  });
});

describe("rating protection", () => {
  it("lets the clock decide timed games instead of calling them off", () => {
    const claim = (timeControl: number) =>
      checkAbandonEligibility({
        status: "in_progress",
        currentFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        pgn: "",
        lastMoveAt: new Date(0),
        claimantColor: "black",
        timeControl,
        nowMs: ABANDON_AFTER_MS + 1,
      });
    expect(claim(1800)).toMatchObject({ ok: false, status: 409 });
    expect(claim(0)).toEqual({ ok: true });
  });

  it("rates only clocked games that both verified players really played", () => {
    expect(isRoomUnrated({ hintsLimit: 0, takebackLimit: 0, timeControl: 0 })).toBe(true);
    expect(isRoomUnrated({ hintsLimit: 0, takebackLimit: 0, timeControl: 60 })).toBe(false);
    expect(findUnratedReason({ plies: 1, bothVerified: true })).toBe("too_short");
    expect(findUnratedReason({ plies: 40, bothVerified: false })).toBe("unverified");
    expect(findUnratedReason({ plies: 2, bothVerified: true })).toBeNull();
  });
});
