import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { soundForMove, soundForMoveMeta } from "./events";

describe("soundForMove", () => {
  it("classifies normal move", () => {
    const game = new Chess();
    const move = game.move("e4");
    expect(soundForMove(move, game)).toBe("move");
  });

  it("classifies capture", () => {
    const game = new Chess();
    game.move("e4");
    game.move("d5");
    const move = game.move("exd5");
    expect(soundForMove(move, game)).toBe("capture");
  });

  it("classifies en passant as capture", () => {
    const game = new Chess("rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 2");
    const move = game.move({ from: "e5", to: "d6" });
    expect(move.flags).toContain("e");
    expect(soundForMove(move, game)).toBe("capture");
  });

  it("classifies kingside and queenside castle", () => {
    const kGame = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    const kMove = kGame.move("O-O");
    expect(soundForMove(kMove, kGame)).toBe("castle");

    const qGame = new Chess("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1");
    const qMove = qGame.move("O-O-O");
    expect(soundForMove(qMove, qGame)).toBe("castle");
  });

  it("classifies promotion and promotion+capture", () => {
    const pGame = new Chess("8/4P3/7k/8/8/8/8/4K3 w - - 0 1");
    const pMove = pGame.move({ from: "e7", to: "e8", promotion: "q" });
    expect(soundForMove(pMove, pGame)).toBe("promote");

    const pcGame = new Chess("3r4/4P3/7k/8/8/8/8/4K3 w - - 0 1");
    const pcMove = pcGame.move({ from: "e7", to: "d8", promotion: "q" });
    expect(soundForMove(pcMove, pcGame)).toBe("promote");
  });

  it("classifies check", () => {
    const game = new Chess("4k3/8/8/8/8/8/4R3/4K3 w - - 0 1");
    const move = game.move({ from: "e2", to: "e7" });
    expect(game.inCheck()).toBe(true);
    expect(soundForMove(move, game)).toBe("check");
  });

  it("classifies checkmate (Fool's Mate)", () => {
    const game = new Chess();
    game.move("f3");
    game.move("e5");
    game.move("g4");
    const mate = game.move("Qh4#");
    expect(soundForMove(mate, game)).toBe("checkmate");
  });

  it("classifies stalemate", () => {
    const game = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    // Step one move before stalemate:
    const pre = new Chess("7k/5Q2/5K2/8/8/8/8/8 w - - 0 1");
    const staleMove = pre.move({ from: "f6", to: "g6" });
    expect(pre.isStalemate()).toBe(true);
    expect(soundForMove(staleMove, pre)).toBe("stalemate");
    void game;
  });

  it("returns illegal for null move and matches meta helper", () => {
    expect(soundForMove(null, null)).toBe("illegal");
    expect(soundForMoveMeta({ san: "O-O", flags: "k" })).toBe("castle");
    expect(soundForMoveMeta({ san: "e8=Q#", flags: "p", isCheckmate: true })).toBe("checkmate");
  });
});
