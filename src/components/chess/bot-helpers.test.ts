import { describe, it, expect } from "vitest";
import { Chess } from "chess.js";
import {
  toWhitePerspectiveScore,
  formatEvalLabel,
  getBotGameOutcome,
  getUndoPlyCount,
} from "./bot-helpers";

describe("toWhitePerspectiveScore", () => {
  it("keeps score sign unchanged when White is to move", () => {
    expect(toWhitePerspectiveScore({ scoreCp: 85 }, "w")).toEqual({ cp: 85 });
    expect(toWhitePerspectiveScore({ mate: -2 }, "w")).toEqual({ mate: -2 });
  });

  it("flips score sign when Black is to move", () => {
    expect(toWhitePerspectiveScore({ scoreCp: 120 }, "b")).toEqual({ cp: -120 });
    expect(toWhitePerspectiveScore({ scoreCp: -50 }, "b")).toEqual({ cp: 50 });
    expect(toWhitePerspectiveScore({ mate: 3 }, "b")).toEqual({ mate: -3 });
  });

  it("returns null when no score is present", () => {
    expect(toWhitePerspectiveScore({}, "w")).toBeNull();
  });
});

describe("formatEvalLabel", () => {
  it("formats centipawns and mate scores cleanly", () => {
    expect(formatEvalLabel(null)).toBe("—");
    expect(formatEvalLabel({ cp: 0 })).toBe("0.0");
    expect(formatEvalLabel({ cp: 145 })).toBe("+1.4");
    expect(formatEvalLabel({ cp: -230 })).toBe("-2.3");
    expect(formatEvalLabel({ mate: 2 })).toBe("+M2");
    expect(formatEvalLabel({ mate: -1 })).toBe("-M1");
  });
});

describe("getBotGameOutcome", () => {
  it("detects resignation as a loss", () => {
    const game = new Chess();
    expect(getBotGameOutcome(game, "white", true)).toEqual({
      result: "loss",
      reason: "You resigned.",
    });
  });

  it("returns null while the game is still active", () => {
    const game = new Chess();
    expect(getBotGameOutcome(game, "white", false)).toBeNull();
  });

  it("detects checkmate win and loss from the player's color", () => {
    // Fool's mate: White is checkmated on Black's 2nd move
    const game = new Chess();
    game.move("f3");
    game.move("e5");
    game.move("g4");
    game.move("Qh4#");

    expect(getBotGameOutcome(game, "white", false)?.result).toBe("loss");
    expect(getBotGameOutcome(game, "black", false)?.result).toBe("win");
  });

  it("detects stalemate as a draw", () => {
    // Classic stalemate position (Black king on h8, White queen on g6, White king on f7)
    const game = new Chess("7k/5K2/6Q1/8/8/8/8/8 b - - 0 1");
    expect(getBotGameOutcome(game, "white", false)).toEqual({
      result: "draw",
      reason: "Draw by stalemate.",
    });
  });
});

describe("getUndoPlyCount", () => {
  it("undoes 2 plies when it is the player's turn and both sides have moved", () => {
    expect(getUndoPlyCount(0, "white", true)).toBe(0);
    expect(getUndoPlyCount(2, "white", true)).toBe(2);
    // Playing Black: move 1 is bot's opening move, so minimum to undo is 3 plies
    expect(getUndoPlyCount(1, "black", true)).toBe(0);
    expect(getUndoPlyCount(3, "black", true)).toBe(2);
  });

  it("undoes 1 ply when it is not the player's turn", () => {
    expect(getUndoPlyCount(1, "white", false)).toBe(1);
    expect(getUndoPlyCount(0, "white", false)).toBe(0);
  });
});
