import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import { getPuzzleById } from "./catalog";
import { validatePuzzleCoachOutput } from "./coach-prompt";
import { classifyPuzzleMove } from "./evaluator";
import { buildPuzzleHint, HINT_COOLDOWN_SECONDS } from "./hints";
import { getWeakThemes, recommendNextPuzzle } from "./recommender";
import { applyPuzzleProgressToState, createEmptyPuzzleState } from "./storage";

describe("Stockfish puzzle move classifier", () => {
  it("recognizes expected moves and immediate checkmate alternatives", () => {
    const expected = classifyPuzzleMove({
      playedUci: "e6e7",
      expectedUci: "e6e7",
      isCheckmate: false,
      expectedAfterScore: { scoreCp: -350 },
      playedAfterScore: { scoreCp: -350 },
    });
    expect(expected.classification).toBe("expected");

    const altMate = classifyPuzzleMove({
      playedUci: "h6g7",
      expectedUci: "e6e7",
      isCheckmate: true,
      expectedAfterScore: { mate: -2 },
      playedAfterScore: { mate: 0 },
    });
    expect(altMate.classification).toBe("valid_alternative");
  });

  it("recognizes equivalent winning alternatives vs missed opportunities vs mistakes", () => {
    // Both force mate for player
    const mateAlt = classifyPuzzleMove({
      playedUci: "d1h5",
      expectedUci: "e6e7",
      isCheckmate: false,
      expectedAfterScore: { mate: -2 },
      playedAfterScore: { mate: -3 },
    });
    expect(mateAlt.classification).toBe("valid_alternative");

    // Playable equal move (~0cp) when expected wins +400cp -> missed_opportunity
    const missed = classifyPuzzleMove({
      playedUci: "a2a3",
      expectedUci: "e6e7",
      isCheckmate: false,
      expectedAfterScore: { scoreCp: -420 },
      playedAfterScore: { scoreCp: -10 },
    });
    expect(missed.classification).toBe("missed_opportunity");

    // Loses material (-300cp for player -> opponent +300cp) -> incorrect
    const blunder = classifyPuzzleMove({
      playedUci: "h6f6",
      expectedUci: "e6e7",
      isCheckmate: false,
      expectedAfterScore: { scoreCp: -420 },
      playedAfterScore: { scoreCp: 320 },
    });
    expect(blunder.classification).toBe("incorrect");
  });
});

describe("3-level progressive hint system", () => {
  it("generates conceptual, positional, and move-level hints with cooldowns", () => {
    expect(HINT_COOLDOWN_SECONDS[1]).toBe(0);
    expect(HINT_COOLDOWN_SECONDS[2]).toBeGreaterThan(0);
    expect(HINT_COOLDOWN_SECONDS[3]).toBeGreaterThan(0);

    const puzzle = getPuzzleById("00008")!;
    const game = new Chess(puzzle.fen);
    game.move({
      from: puzzle.setupMove.slice(0, 2),
      to: puzzle.setupMove.slice(2, 4),
      promotion: puzzle.setupMove.slice(4, 5) || undefined,
    });
    const currentFen = game.fen();
    const nextMove = puzzle.solutionMoves[0];

    const h1 = buildPuzzleHint(1, puzzle, currentFen, nextMove);
    const h2 = buildPuzzleHint(2, puzzle, currentFen, nextMove);
    const h3 = buildPuzzleHint(3, puzzle, currentFen, nextMove);

    expect(h1.level).toBe(1);
    expect(h1.highlightSquare).toBeUndefined();
    expect(h2.level).toBe(2);
    expect(h2.highlightSquare).toBe(nextMove.slice(0, 2));
    expect(h3.level).toBe(3);
    expect(h3.text).toContain(nextMove.slice(0, 2).toUpperCase());
    expect(h3.text).toContain(nextMove.slice(2, 4).toUpperCase());
  });
});

describe("LLM coach output validator", () => {
  it("accepts grounded explanations and rejects invented SAN moves", () => {
    const valid = validatePuzzleCoachOutput(
      JSON.stringify({
        explanation: "Playing Rxe7 wins material, whereas Qf6+ allows a defense.",
        practiceFocus: "Back Rank",
      }),
      ["Rxe7", "Qf6+"],
      ["e7", "f6"],
    );
    expect(valid.ok).toBe(true);

    const hallucinated = validatePuzzleCoachOutput(
      JSON.stringify({
        explanation: "Try playing Nxd5+ instead.",
      }),
      ["Rxe7", "Qf6+"],
      ["e7", "f6"],
    );
    expect(hallucinated.ok).toBe(false);
  });
});

describe("mode separation and theme-weakness personalization", () => {
  it("keeps Independent and Coach ratings separate while tracking theme mastery", () => {
    let state = createEmptyPuzzleState(1200);
    state = applyPuzzleProgressToState(state, {
      puzzleId: "00008",
      themes: ["fork", "discoveredAttack"],
      mode: "coach",
      status: "solved",
      nextRating: 1230,
      cleanSolve: true,
      hintsUsed: 0,
      timeTakenMs: 5000,
    });

    expect(state.coachRating).toBe(1230);
    expect(state.coachSolvedCount).toBe(1);
    expect(state.independentRating).toBe(1200);
    expect(state.independentSolvedCount).toBe(0);

    // Record 2 failed attempts on discoveredAttack so it becomes a weak theme
    state = applyPuzzleProgressToState(state, {
      puzzleId: "00008",
      themes: ["discoveredAttack"],
      mode: "independent",
      status: "failed",
      nextRating: 1175,
      cleanSolve: false,
      hintsUsed: 0,
      timeTakenMs: 8000,
    });
    state = applyPuzzleProgressToState(state, {
      puzzleId: "00008",
      themes: ["discoveredAttack"],
      mode: "independent",
      status: "failed",
      nextRating: 1150,
      cleanSolve: false,
      hintsUsed: 0,
      timeTakenMs: 9000,
    });

    const weak = getWeakThemes(state.themeStats);
    expect(weak.has("discoveredAttack")).toBe(true);

    const rec = recommendNextPuzzle({
      preferredDifficulty: "intermediate",
      userPuzzleRating: state.independentRating,
      streak: state.independentStreak,
      solvedIds: new Set(),
      themeStats: state.themeStats,
    });
    expect(rec).not.toBeNull();
  });
});
