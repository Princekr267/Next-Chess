import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { computeCaptureSummary, formatCaptureAriaLabel } from "./captured";

describe("computeCaptureSummary", () => {
  it("computes plain capture correctly and orders captured pieces by value", () => {
    const game = new Chess();
    // 1. e4 d5 2. exd5 Qxd5 3. Nc3 Qa5
    game.move("e4");
    game.move("d5");
    game.move("exd5");
    game.move("Qxd5");
    game.move("Nc3");
    game.move("Qa5");

    const summary = computeCaptureSummary(game.fen(), game.history({ verbose: true }));
    expect(summary.whiteCaptured).toEqual([{ type: "p", count: 1, pieceCode: "bP" }]);
    expect(summary.blackCaptured).toEqual([{ type: "p", count: 1, pieceCode: "wP" }]);
    expect(summary.materialDiff).toBe(0);
    expect(summary.whiteAdvantage).toBe(0);
    expect(summary.blackAdvantage).toBe(0);
  });

  it("handles en passant capture accurately", () => {
    const game = new Chess();
    // 1. e4 a6 2. e5 d5 3. exd6 (en passant)
    game.move("e4");
    game.move("a6");
    game.move("e5");
    game.move("d5");
    game.move("exd6");

    const summary = computeCaptureSummary(game.fen(), game.history({ verbose: true }));
    expect(summary.whiteCaptured).toEqual([{ type: "p", count: 1, pieceCode: "bP" }]);
    expect(summary.blackCaptured).toEqual([]);
    expect(summary.materialDiff).toBe(1);
    expect(summary.whiteAdvantage).toBe(1);
  });

  it("counts promotions accurately in material difference without showing phantom captured pawns", () => {
    const game = new Chess();
    // 1. a4 b6 2. a5 Bb7 3. axb6 Nc6 4. bxc7 Nf6 5. c8=Q+
    game.move("a4");
    game.move("b6");
    game.move("a5");
    game.move("Bb7");
    game.move("axb6");
    game.move("Nc6");
    game.move("bxc7");
    game.move("Nf6");
    game.move("c8=Q+");

    const summary = computeCaptureSummary(game.fen(), game.history({ verbose: true }));
    expect(summary.whiteCaptured).toEqual([{ type: "p", count: 2, pieceCode: "bP" }]);
    expect(summary.blackCaptured).toEqual([]);
    // White gained +9 - 1 = +8 from promotion, plus captured 2 Black pawns (+2) -> +10 net!
    expect(summary.materialDiff).toBe(10);
    expect(summary.whiteAdvantage).toBe(10);
  });

  it("captures of promoted pieces drop material diff and list the promoted piece type", () => {
    const game = new Chess();
    game.move("a4");
    game.move("b6");
    game.move("a5");
    game.move("Bb7");
    game.move("axb6");
    game.move("Nc6");
    game.move("bxc7");
    game.move("Nf6");
    game.move("c8=Q+");

    const afterPromo = computeCaptureSummary(game.fen(), game.history({ verbose: true }));
    expect(afterPromo.whiteAdvantage).toBe(10);

    // Black Queen captures White's newly promoted Queen on c8!
    game.move("Qxc8");
    const afterCapture = computeCaptureSummary(game.fen(), game.history({ verbose: true }));
    expect(afterCapture.blackCaptured).toEqual([{ type: "q", count: 1, pieceCode: "wQ" }]);
    expect(afterCapture.whiteCaptured).toEqual([{ type: "p", count: 2, pieceCode: "bP" }]);
    // White lost 1 a-pawn (-1), Black lost 2 pawns (-2) -> White +1
    expect(afterCapture.materialDiff).toBe(1);
    expect(afterCapture.whiteAdvantage).toBe(1);
  });

  it("recomputes accurately after undo / takeback", () => {
    const game = new Chess();
    game.move("e4");
    game.move("d5");
    game.move("exd5");
    game.move("Qxd5");
    game.move("Nc3");
    game.move("Qe6+");
    game.move("Qe2");
    game.move("Qxe2+");
    game.move("Bxe2");

    const capturedBoth = computeCaptureSummary(game.fen(), game.history({ verbose: true }));
    expect(capturedBoth.whiteCaptured).toEqual([
      { type: "q", count: 1, pieceCode: "bQ" },
      { type: "p", count: 1, pieceCode: "bP" },
    ]);
    expect(capturedBoth.materialDiff).toBe(0);

    // Undo White's recapture (5. Bxe2) -> White is temporarily down a Queen (-9)!
    game.undo();
    const afterUndoOne = computeCaptureSummary(game.fen(), game.history({ verbose: true }));
    expect(afterUndoOne.whiteCaptured).toEqual([{ type: "p", count: 1, pieceCode: "bP" }]);
    expect(afterUndoOne.blackCaptured).toEqual([
      { type: "q", count: 1, pieceCode: "wQ" },
      { type: "p", count: 1, pieceCode: "wP" },
    ]);
    expect(afterUndoOne.materialDiff).toBe(-9);
    expect(afterUndoOne.blackAdvantage).toBe(9);
  });

  it("falls back safely to FEN piece counts when history is absent (mid-game load)", () => {
    // 2 White queens (f2 pawn promoted to Q placed on d3) vs normal Black army
    const fen = "rnbqkbnr/pppppppp/8/8/8/3Q4/PPPPP1PP/RNBQKBNR w KQ - 0 12";
    const summary = computeCaptureSummary(fen);
    // White: +9 (extra Q) - 1 (promoted pawn) = +8!
    expect(summary.materialDiff).toBe(8);
    expect(summary.whiteAdvantage).toBe(8);
    // Extra White queen explains missing f2 pawn -> Black didn't capture any pieces
    expect(summary.blackCaptured).toEqual([]);
    expect(summary.whiteCaptured).toEqual([]);
  });

  it("formats readable aria-label with capture list and material delta", () => {
    const label = formatCaptureAriaLabel(
      "White",
      [
        { type: "q", count: 1, pieceCode: "bQ" },
        { type: "p", count: 2, pieceCode: "bP" },
      ],
      11,
    );
    expect(label).toBe("White captures: 1 queen, 2 pawns, +11 material");
    expect(formatCaptureAriaLabel("Black", [], 0)).toBe("Black: no captures");
  });
});
