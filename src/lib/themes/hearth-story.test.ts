import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { OPERA_GAME_FRAMES, OPERA_GAME_PGN } from "./hearth-story";

describe("hearth Opera Game scorebook", () => {
  it("verifies every move in Morphy's Opera Game PGN is legal and matches precomputed FENs", () => {
    const parser = new Chess();
    parser.loadPgn(OPERA_GAME_PGN);
    const history = parser.history();
    expect(history).toHaveLength(33);
    expect(parser.isCheckmate()).toBe(true);

    const replay = new Chess();
    expect(replay.fen()).toBe(OPERA_GAME_FRAMES[0]!.fen);
    history.forEach((san, i) => {
      const moved = replay.move(san);
      expect(moved).not.toBeNull();
      expect(moved!.san).toBe(OPERA_GAME_FRAMES[i + 1]!.move);
      expect(replay.fen()).toBe(OPERA_GAME_FRAMES[i + 1]!.fen);
    });
  });
});
