import { describe, expect, it } from "vitest";
import {
  buildExportPgn,
  buildReplayPositions,
  formatResultReasonLabel,
  sanitizePgnHeaderValue,
} from "./match-replay";

describe("buildReplayPositions", () => {
  it("handles starting position and empty PGN cleanly", () => {
    const empty = buildReplayPositions(null);
    expect(empty).toHaveLength(1);
    expect(empty[0]).toEqual({
      ply: 0,
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      san: null,
      from: null,
      to: null,
    });
  });

  it("builds positions for promotion, castling, and en passant once in order", () => {
    // 1. e4 b5 2. Bxb5 Nc6 3. Nf3 a6 4. O-O Rb8 5. Ba4 h5 6. e5 d5 7. exd6 (en passant)
    const pgnCastlesEp = "1. e4 b5 2. Bxb5 Nc6 3. Nf3 a6 4. O-O Rb8 5. Ba4 h5 6. e5 d5 7. exd6";
    const epPositions = buildReplayPositions(pgnCastlesEp);
    expect(epPositions).toHaveLength(14); // ply 0 + 13 half-moves
    // Ply 7 is O-O (index 7)
    expect(epPositions[7]).toMatchObject({ ply: 7, san: "O-O", from: "e1", to: "g1" });
    // Ply 13 is exd6 en passant (pawn disappears from d5)
    expect(epPositions[13]).toMatchObject({ ply: 13, san: "exd6", from: "e5", to: "d6" });
    expect(epPositions[13].fen.split(" ")[0]).toContain("p1nP4/7p");

    const pgnPromo = "1. a4 b6 2. a5 Bb7 3. axb6 Nc6 4. bxc7 Nf6 5. c8=Q";
    const promoPositions = buildReplayPositions(pgnPromo);
    expect(promoPositions).toHaveLength(10); // ply 0 + 9 half-moves
    expect(promoPositions[9]).toMatchObject({ ply: 9, san: "c8=Q", from: "c7", to: "c8" });
    expect(promoPositions[9].fen.split(" ")[0].split("/")[0]).toBe("r1Qqkb1r");
  });
});

describe("buildExportPgn and sanitizePgnHeaderValue", () => {
  it("sanitizes quotes, brackets, control characters, and caps length at 50 chars", () => {
    const dirty = 'Alice\n[White "Evil"]\r\t\\Bob_' + "X".repeat(80);
    const clean = sanitizePgnHeaderValue(dirty);
    expect(clean.length).toBeLessThanOrEqual(50);
    expect(clean).not.toMatch(/["\\\[\]\n\r\t]/);
  });

  it("constructs safe client export PGN with sanitized headers", () => {
    const exported = buildExportPgn({
      pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5",
      result: "win",
      playerColor: "white",
      opponentType: "friend",
      playerName: 'Me "The]King',
      player2Name: "Rival\u0007Friend",
      createdAt: "2026-12-06T10:00:00.000Z",
    });

    expect(exported).toContain('[Event "Next-Chess"]');
    expect(exported).toContain('[Date "2026.12.06"]');
    expect(exported).toContain('[White "Me TheKing"]');
    expect(exported).toContain('[Black "RivalFriend"]');
    expect(exported).toContain('[Result "1-0"]');
    expect(exported.endsWith("1. e4 e5 2. Nf3 Nc6 3. Bb5 1-0")).toBe(true);
  });

  it("formats readable labels for reason codes", () => {
    expect(formatResultReasonLabel("threefold_repetition")).toBe("Threefold repetition");
    expect(formatResultReasonLabel("unknown")).toBeNull();
  });
});
