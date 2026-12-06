import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import openingsBook from "@/data/openings.json";
import {
  deriveClientReasonCode,
  deriveDrawReasonCode,
  deriveRoomFinishMatchData,
  formatSanMovetext,
  MAX_CLIENT_PGN_LENGTH,
  MAX_REPLAY_PLIES,
  normalizeReasonCode,
  RESULT_REASON_CODES,
  validateAndNormalizePgn,
} from "./match-records";
import { resolveOpeningFromMoves, type OpeningsMap } from "./openings";

const TEST_BOOK = openingsBook as OpeningsMap;

function buildFiftyMoveRulePgn(): string {
  const f = new Chess();
  for (const m of ["e4", "e5", "Nf3", "Nc6", "Nc3", "Nf6", "Bd3", "Bd6", "Qe2", "Qe7", "Kd1", "Kd8"]) {
    f.move(m);
  }
  const seen = new Map<string, number>();
  let steps = 0;
  while (!f.isDrawByFiftyMoves() && steps < 130) {
    const moves = f
      .moves({ verbose: true })
      .filter((m) => !m.captured && m.piece !== "p" && !m.san.includes("#"));
    let chosen: (typeof moves)[number] | undefined;
    for (let i = 0; i < moves.length; i += 1) {
      const cand = moves[(steps * 7 + i) % moves.length];
      const tmp = new Chess(f.fen());
      tmp.move(cand.san);
      const key = tmp.fen().split(" ").slice(0, 4).join(" ");
      if (!seen.has(key) && !tmp.isStalemate()) {
        chosen = cand;
        break;
      }
    }
    if (!chosen) break;
    f.move(chosen.san);
    const key = f.fen().split(" ").slice(0, 4).join(" ");
    seen.set(key, (seen.get(key) ?? 0) + 1);
    steps += 1;
  }
  return formatSanMovetext(f.history());
}

describe("validateAndNormalizePgn", () => {
  it("accepts valid PGN movetext, strips headers/comments, and counts plies accurately", () => {
    const raw = `[Event "Injected"]\n[White "ArbitraryName"]\n\n1. e4 {comment} e5 2. Nf3 Nc6 3. Bb5 1-0`;
    const res = validateAndNormalizePgn(raw);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.pgn).toBe("1. e4 e5 2. Nf3 Nc6 3. Bb5");
      expect(res.moveCount).toBe(5);
      expect(res.moves).toEqual(["e4", "e5", "Nf3", "Nc6", "Bb5"]);
    }
  });

  it("rejects strings exceeding 20,000 characters", () => {
    const longPgn = "1. e4 e5 " + " ".repeat(MAX_CLIENT_PGN_LENGTH);
    const res = validateAndNormalizePgn(longPgn);
    expect(res).toEqual({ ok: false, reason: "too_long" });
  });

  it("rejects illegal moves cleanly", () => {
    const res = validateAndNormalizePgn("1. e4 e5 2. Qh5 Ke7 3. Qh5e1");
    expect(res).toEqual({ ok: false, reason: "invalid_pgn" });
  });

  it("rejects custom FEN tag injection", () => {
    const raw = `[SetUp "1"]\n[FEN "4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1"]\n\n1. Qe7#`;
    const res = validateAndNormalizePgn(raw);
    expect(res).toEqual({ ok: false, reason: "custom_fen_disallowed" });
  });

  it("rejects games exceeding 600 plies", () => {
    // Generate > 600 alternating legal knight plies in a single string
    const pairs = Array.from({ length: 151 }, (_, idx) => {
      const b1 = idx * 4 + 1;
      const b2 = idx * 4 + 2;
      return `${b1}. Nf3 Nf6 ${b2}. Ng1 Ng8`;
    });
    const over600Pgn = pairs.join(" "); // 604 plies, length < 4,000 chars
    expect(over600Pgn.length).toBeLessThanOrEqual(MAX_CLIENT_PGN_LENGTH);
    const res = validateAndNormalizePgn(over600Pgn);
    expect(res).toEqual({ ok: false, reason: "too_many_plies" });
    expect(MAX_REPLAY_PLIES).toBe(600);
  });
});

describe("reason-code mapping & validation", () => {
  it("accepts all canonical codes and maps opponent_resignation to resignation", () => {
    for (const code of RESULT_REASON_CODES) {
      expect(normalizeReasonCode(code)).toBe(code);
    }
    expect(normalizeReasonCode("opponent_resignation")).toBe("resignation");
    expect(normalizeReasonCode("  TIMEOUT ")).toBe("timeout");
  });

  it("rejects invalid or unvalidated strings with null", () => {
    expect(normalizeReasonCode("stalemate_or_repetition")).toBeNull();
    expect(normalizeReasonCode("custom_reason")).toBeNull();
    expect(normalizeReasonCode("")).toBeNull();
    expect(normalizeReasonCode(123)).toBeNull();
  });

  it("derives checkmate / resignation / draw_agreement client reason codes accurately", () => {
    const foolMate = new Chess();
    for (const m of ["f3", "e5", "g4", "Qh4#"]) foolMate.move(m);
    expect(deriveClientReasonCode(foolMate)).toBe("checkmate");
    expect(deriveClientReasonCode(new Chess(), { resigned: true })).toBe("resignation");
    expect(deriveClientReasonCode(new Chess(), { agreedDraw: true })).toBe("draw_agreement");
  });
});

describe("server-side opening derivation and finish draw resolution", () => {
  it("derives Ruy Lopez (C60) on the server from 1.e4 e5 2.Nf3 Nc6 3.Bb5", () => {
    const validated = validateAndNormalizePgn("1. e4 e5 2. Nf3 Nc6 3. Bb5");
    expect(validated.ok).toBe(true);
    if (validated.ok) {
      const opening = resolveOpeningFromMoves(validated.moves, TEST_BOOK);
      expect(opening).toEqual({ eco: "C60", name: "Ruy Lopez" });
    }
  });

  it("copies room PGN into finish matches and resolves all 4 draw codes from real positions", () => {
    // 1) Real stalemate position (Sam Loyd 10-move stalemate)
    const stalematePgn =
      "1. e3 a5 2. Qh5 Ra6 3. Qxa5 h5 4. Qxc7 Rah6 5. h4 f6 6. Qxd7+ Kf7 7. Qxb7 Qd3 8. Qxb8 Qh7 9. Qxc8 Kg6 10. Qe6";
    const stalemateDerived = deriveRoomFinishMatchData({
      roomPgn: `[Event "?"]\n\n${stalematePgn}`,
      rawReason: "stalemate_or_repetition",
      openingsBook: TEST_BOOK,
    });
    expect(stalemateDerived.resultReason).toBe("stalemate");
    expect(stalemateDerived.pgn).toBe(stalematePgn);
    expect(stalemateDerived.moveCount).toBe(19);
    expect(stalemateDerived.openingName).toBeTruthy();

    // 2) Real insufficient material position (K+B vs K)
    const insufBoard = new Chess("4k3/8/8/8/8/8/5B2/4K3 w - - 0 40");
    expect(deriveDrawReasonCode(insufBoard)).toBe("insufficient_material");

    // 3) Real threefold repetition position via room finish helper
    const repetitionPgn = "1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8";
    const repetitionDerived = deriveRoomFinishMatchData({
      roomPgn: repetitionPgn,
      rawReason: "stalemate_or_repetition",
      openingsBook: TEST_BOOK,
    });
    expect(repetitionDerived.resultReason).toBe("threefold_repetition");
    expect(repetitionDerived.moveCount).toBe(8);

    // 4) Real 50-move rule position without threefold repetition
    const fiftyMovePgn = buildFiftyMoveRulePgn();
    const fiftyDerived = deriveRoomFinishMatchData({
      roomPgn: fiftyMovePgn,
      rawReason: "stalemate_or_repetition",
      openingsBook: TEST_BOOK,
    });
    expect(fiftyDerived.resultReason).toBe("fifty_move");
    expect(fiftyDerived.moveCount).toBe(102);

    // Unknown/unverified draw position stores null instead of unvalidated string
    const nonDrawDerived = deriveRoomFinishMatchData({
      roomPgn: "1. e4 e5",
      rawReason: "stalemate_or_repetition",
      openingsBook: TEST_BOOK,
    });
    expect(nonDrawDerived.resultReason).toBeNull();
  });
});
