import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  getOpening,
  loadOpenings,
  OPENING_MAX_LOOKUP_PLY,
  resolveOpeningFromMoves,
} from "./openings";

describe("openings book", () => {
  it("returns null for the starting position", async () => {
    const book = await loadOpenings();
    const game = new Chess();
    expect(getOpening(game.fen(), book)).toBeNull();
    expect(resolveOpeningFromMoves([], book)).toBeNull();
  });

  it("identifies Ruy Lopez (1.e4 e5 2.Nf3 Nc6 3.Bb5) with ECO matching C6*", async () => {
    const book = await loadOpenings();
    const game = new Chess();
    for (const move of ["e4", "e5", "Nf3", "Nc6", "Bb5"]) {
      game.move(move);
    }

    const opening = getOpening(game.fen(), book);
    expect(opening).not.toBeNull();
    expect(opening?.eco).toMatch(/^C6/);
    expect(opening?.name).toMatch(/Ruy Lopez/i);
  });

  it("matches Ruy Lopez by transposition via 1.Nf3 e5 2.e4 Nc6 3.Bb5", async () => {
    const book = await loadOpenings();
    const game = new Chess();
    for (const move of ["Nf3", "e5", "e4", "Nc6", "Bb5"]) {
      game.move(move);
    }

    const opening = getOpening(game.fen(), book);
    expect(opening).not.toBeNull();
    expect(opening?.eco).toMatch(/^C6/);
    expect(opening?.name).toMatch(/Ruy Lopez/i);
  });

  it("keeps the last known opening past theory and restores prior name on undo", async () => {
    const book = await loadOpenings();
    const game = new Chess();
    for (const move of ["e4", "e5", "Nf3", "Nc6", "Bb5", "a6", "Ba4", "h5"]) {
      game.move(move);
    }

    const afterOutOfBook = resolveOpeningFromMoves(game.history(), book);
    expect(afterOutOfBook).not.toBeNull();
    expect(afterOutOfBook?.eco).toMatch(/^C7|^C6/);

    // Undo down to 2...Nc6 (before Bb5 Ruy Lopez)
    while (game.history().length > 4) {
      game.undo();
    }
    const atFourPlies = resolveOpeningFromMoves(game.history(), book);
    expect(atFourPlies).not.toBeNull();
    expect(atFourPlies?.eco).not.toMatch(/^C6|^C7/);

    // Undo back to start -> clears opening completely
    while (game.history().length > 0) {
      game.undo();
    }
    expect(resolveOpeningFromMoves(game.history(), book)).toBeNull();
  });

  it("stops scanning once ply exceeds OPENING_MAX_LOOKUP_PLY", async () => {
    const book = await loadOpenings();
    const game = new Chess();
    for (const move of ["e4", "e5", "Nf3", "Nc6", "Bb5"]) {
      game.move(move);
    }
    const expected = resolveOpeningFromMoves(game.history(), book);
    expect(expected?.eco).toMatch(/^C6/);

    // Play legal shuffling moves well past ply 40
    while (game.history().length < OPENING_MAX_LOOKUP_PLY + 10) {
      const moves = game.moves();
      const nonMating = moves.find((m) => !m.includes("#")) ?? moves[0];
      game.move(nonMating);
    }

    const resolved = resolveOpeningFromMoves(game.history(), book);
    expect(resolved).not.toBeNull();
  });
});
