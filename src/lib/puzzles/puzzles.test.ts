import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  getAllPuzzles,
  getPlayerColorForPuzzle,
  getPuzzleById,
  getPuzzleCountsByDifficulty,
} from "./catalog";
import {
  computeNextPuzzleRating,
  recommendNextPuzzle,
} from "./recommender";

describe("curated Lichess puzzle catalog (puzzle.json)", () => {
  it("loads all 100 puzzles organized into balanced difficulty tiers", () => {
    const all = getAllPuzzles();
    expect(all.length).toBe(100);

    const counts = getPuzzleCountsByDifficulty();
    expect(counts).toEqual({
      beginner: 36,
      intermediate: 33,
      advanced: 31,
    });
  });

  it("retains FEN, setupMove, solutionMoves, rating, and themes for every puzzle", () => {
    for (const p of getAllPuzzles()) {
      expect(p.id.length).toBeGreaterThan(0);
      expect(p.rating).toBeGreaterThan(0);
      expect(p.themes.length).toBeGreaterThan(0);
      expect(p.solutionMoves.length).toBeGreaterThan(0);

      const game = new Chess(p.fen);
      const setup = game.move({
        from: p.setupMove.slice(0, 2),
        to: p.setupMove.slice(2, 4),
        promotion: p.setupMove.slice(4, 5) || undefined,
      });
      expect(setup).not.toBeNull();

      for (const uci of p.solutionMoves) {
        const move = game.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.slice(4, 5) || undefined,
        });
        expect(move).not.toBeNull();
      }
    }
  });

  it("computes player color as the side opposite the pre-setup FEN turn", () => {
    const first = getPuzzleById("00008");
    expect(first).not.toBeNull();
    // Row 0 FEN has `b` to move before setupMove `f2g3`, so player is White
    expect(getPlayerColorForPuzzle(first!)).toBe("white");
  });
});

describe("adaptive puzzle recommender", () => {
  it("increases rating on clean solve and lowers it on failure", () => {
    const afterClean = computeNextPuzzleRating({
      currentRating: 1000,
      puzzleRating: 1100,
      outcome: "solved_clean",
    });
    expect(afterClean).toBeGreaterThan(1000);

    const afterRetry = computeNextPuzzleRating({
      currentRating: 1000,
      puzzleRating: 1100,
      outcome: "solved_retry",
    });
    expect(afterRetry).toBeGreaterThan(1000);
    expect(afterRetry).toBeLessThan(afterClean);

    const afterFail = computeNextPuzzleRating({
      currentRating: 1000,
      puzzleRating: 1100,
      outcome: "failed",
    });
    expect(afterFail).toBeLessThan(1000);

    // Provisional solvers (<30 solves) move faster than established solvers (>=30 solves)
    const provisionalGain =
      computeNextPuzzleRating({
        currentRating: 1200,
        puzzleRating: 1200,
        outcome: "solved_clean",
        solvedCount: 5,
      }) - 1200;
    const establishedGain =
      computeNextPuzzleRating({
        currentRating: 1200,
        puzzleRating: 1200,
        outcome: "solved_clean",
        solvedCount: 35,
      }) - 1200;
    expect(provisionalGain).toBeGreaterThan(establishedGain);
  });

  it("recommends unsolved puzzles in preferred difficulty and steps up when rating surpasses tier", () => {
    const recBeginner = recommendNextPuzzle({
      preferredDifficulty: "beginner",
      userPuzzleRating: 900,
      streak: 0,
      solvedIds: new Set(),
    });
    expect(recBeginner).not.toBeNull();
    expect(recBeginner!.effectiveDifficulty).toBe("beginner");
    expect(recBeginner!.steppedUpFrom).toBeNull();

    const recStepUp = recommendNextPuzzle({
      preferredDifficulty: "beginner",
      userPuzzleRating: 1280,
      streak: 3,
      solvedIds: new Set(),
    });
    expect(recStepUp).not.toBeNull();
    expect(recStepUp!.effectiveDifficulty).toBe("intermediate");
    expect(recStepUp!.steppedUpFrom).toBe("beginner");
  });
});
