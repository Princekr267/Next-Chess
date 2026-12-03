import { describe, it, expect } from "vitest";
import {
  parseBestMove,
  parseInfoScore,
  buildPositionCommand,
  buildGoMovetimeCommand,
  buildGoDepthCommand,
  buildGoCommand,
} from "./uci";

describe("parseBestMove", () => {
  it("parses a standard move", () => {
    expect(parseBestMove("bestmove e2e4")).toEqual({
      from: "e2",
      to: "e4",
      uci: "e2e4",
    });
  });

  it("parses a bestmove line that includes a ponder move", () => {
    expect(parseBestMove("bestmove g1f3 ponder e7e5")).toEqual({
      from: "g1",
      to: "f3",
      uci: "g1f3",
    });
  });

  it("parses promotion moves", () => {
    expect(parseBestMove("bestmove e7e8q")).toEqual({
      from: "e7",
      to: "e8",
      promotion: "q",
      uci: "e7e8q",
    });
    expect(parseBestMove("bestmove a2a1n ponder b1c3")).toEqual({
      from: "a2",
      to: "a1",
      promotion: "n",
      uci: "a2a1n",
    });
  });

  it("returns null for (none) when no legal moves exist", () => {
    expect(parseBestMove("bestmove (none)")).toBeNull();
  });

  it("returns null for garbage or non-bestmove lines", () => {
    expect(parseBestMove("")).toBeNull();
    expect(parseBestMove("uciok")).toBeNull();
    expect(parseBestMove("info depth 10 score cp 25 pv e2e4")).toBeNull();
    expect(parseBestMove("bestmove invalid")).toBeNull();
    expect(parseBestMove("bestmove z9z9")).toBeNull();
  });
});

describe("parseInfoScore", () => {
  it("parses positive and negative centipawn scores", () => {
    expect(
      parseInfoScore("info depth 12 seldepth 16 multipv 1 score cp 34 nodes 5000 pv e2e4"),
    ).toEqual({ cp: 34 });

    expect(
      parseInfoScore("info depth 9 score cp -145 lowerbound nodes 2000 pv d7d5"),
    ).toEqual({ cp: -145 });
  });

  it("parses positive and negative mate scores", () => {
    expect(parseInfoScore("info depth 8 score mate 2 pv d1h5 g7g6 h5e5")).toEqual({
      mate: 2,
    });
    expect(parseInfoScore("info depth 14 score mate -3 pv e1f1")).toEqual({
      mate: -3,
    });
  });

  it("returns null for info string or lines without a score", () => {
    expect(parseInfoScore("info string Network replica 1: Local memory.")).toBeNull();
    expect(parseInfoScore("info depth 1 seldepth 1 nodes 20")).toBeNull();
    expect(parseInfoScore("bestmove e2e4")).toBeNull();
    expect(parseInfoScore("not a uci line")).toBeNull();
    expect(parseInfoScore("")).toBeNull();
  });
});

describe("UCI command builders", () => {
  const startFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  it("builds position fen commands", () => {
    expect(buildPositionCommand(startFen)).toBe(`position fen ${startFen}`);
    expect(buildPositionCommand(`  ${startFen}  `)).toBe(`position fen ${startFen}`);
  });

  it("throws when FEN is empty", () => {
    expect(() => buildPositionCommand("")).toThrow();
    expect(() => buildPositionCommand("   ")).toThrow();
  });

  it("builds go movetime and go depth commands", () => {
    expect(buildGoMovetimeCommand(500)).toBe("go movetime 500");
    expect(buildGoDepthCommand(4)).toBe("go depth 4");
    expect(buildGoCommand({ type: "movetime", movetimeMs: 250 })).toBe("go movetime 250");
    expect(buildGoCommand({ type: "depth", depth: 3 })).toBe("go depth 3");
  });

  it("throws on invalid movetime or depth", () => {
    expect(() => buildGoMovetimeCommand(0)).toThrow();
    expect(() => buildGoMovetimeCommand(-10)).toThrow();
    expect(() => buildGoDepthCommand(0)).toThrow();
    expect(() => buildGoDepthCommand(Number.NaN)).toThrow();
  });
});
