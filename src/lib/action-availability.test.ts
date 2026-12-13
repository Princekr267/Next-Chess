import { describe, expect, it } from "vitest";
import { getActionAvailability, type GetActionAvailabilityParams } from "./action-availability";

const BASE_LOCAL: GetActionAvailabilityParams = {
  mode: "local",
  side: "white",
  turn: "white",
  status: "in_progress",
  hintsLeft: 3,
  takebacksLeft: 3,
  moves: 2,
  rules: { hintsAllowed: true, undoAllowed: true },
};

describe("getActionAvailability (local U2 + shared)", () => {
  it.each<{
    name: string;
    patch: Partial<GetActionAvailabilityParams>;
    expected: {
      hintEnabled: boolean;
      hintReason: string | null;
      undoEnabled: boolean;
      undoReason: string | null;
      movesEnabled: boolean;
    };
  }>([
    {
      name: "white turn with 0 moves: hint enabled, undo disabled (Nothing to undo)",
      patch: { side: "white", turn: "white", moves: 0 },
      expected: {
        hintEnabled: true,
        hintReason: null,
        undoEnabled: false,
        undoReason: "Nothing to undo",
        movesEnabled: true,
      },
    },
    {
      name: "black turn with 0 moves (waiting for white): black hint & undo disabled (White's turn)",
      patch: { side: "black", turn: "white", moves: 0 },
      expected: {
        hintEnabled: false,
        hintReason: "White's turn",
        undoEnabled: false,
        undoReason: "White's turn",
        movesEnabled: true,
      },
    },
    {
      name: "black first turn after 1. e4 (moves=1): black hint enabled, black undo disabled (Nothing to undo)",
      patch: { side: "black", turn: "black", moves: 1 },
      expected: {
        hintEnabled: true,
        hintReason: null,
        undoEnabled: false,
        undoReason: "Nothing to undo",
        movesEnabled: true,
      },
    },
    {
      name: "white turn after 1. e4 e5 (moves=2): white hint & undo both enabled",
      patch: { side: "white", turn: "white", moves: 2 },
      expected: {
        hintEnabled: true,
        hintReason: null,
        undoEnabled: true,
        undoReason: null,
        movesEnabled: true,
      },
    },
    {
      name: "black turn after 1. e4 e5 (moves=2)?? actually 2. Nf3 (moves=3): black hint & undo enabled",
      patch: { side: "black", turn: "black", moves: 3 },
      expected: {
        hintEnabled: true,
        hintReason: null,
        undoEnabled: true,
        undoReason: null,
        movesEnabled: true,
      },
    },
    {
      name: "white strip during black turn (moves=3): disabled with Black's turn",
      patch: { side: "white", turn: "black", moves: 3 },
      expected: {
        hintEnabled: false,
        hintReason: "Black's turn",
        undoEnabled: false,
        undoReason: "Black's turn",
        movesEnabled: true,
      },
    },
    {
      name: "white turn with 0 hints and 0 undos left: disabled with quota reasons",
      patch: { side: "white", turn: "white", moves: 4, hintsLeft: 0, takebacksLeft: 0 },
      expected: {
        hintEnabled: false,
        hintReason: "No hints left",
        undoEnabled: false,
        undoReason: "No undos left",
        movesEnabled: true,
      },
    },
    {
      name: "unlimited quotas (null) allow hint & undo",
      patch: { side: "black", turn: "black", moves: 3, hintsLeft: null, takebacksLeft: null },
      expected: {
        hintEnabled: true,
        hintReason: null,
        undoEnabled: true,
        undoReason: null,
        movesEnabled: true,
      },
    },
    {
      name: "rules off disable hint & undo cleanly",
      patch: {
        side: "white",
        turn: "white",
        moves: 4,
        rules: { hintsAllowed: false, undoAllowed: false },
      },
      expected: {
        hintEnabled: false,
        hintReason: "Hints are off in this match",
        undoEnabled: false,
        undoReason: "Undo is off in this match",
        movesEnabled: true,
      },
    },
    {
      name: "completed game disables hint & undo while keeping moves enabled",
      patch: { side: "white", turn: "white", status: "completed", moves: 10 },
      expected: {
        hintEnabled: false,
        hintReason: "Game is over",
        undoEnabled: false,
        undoReason: "Game is over",
        movesEnabled: true,
      },
    },
    {
      name: "hint request in flight disables hint while leaving undo enabled",
      patch: { side: "white", turn: "white", moves: 2, isHintLoading: true },
      expected: {
        hintEnabled: false,
        hintReason: "Thinking…",
        undoEnabled: true,
        undoReason: null,
        movesEnabled: true,
      },
    },
  ])("$name", ({ patch, expected }) => {
    const res = getActionAvailability({ ...BASE_LOCAL, ...patch });
    expect(res.hint.enabled).toBe(expected.hintEnabled);
    expect(res.hint.reason).toBe(expected.hintReason);
    expect(res.undo.enabled).toBe(expected.undoEnabled);
    expect(res.undo.reason).toBe(expected.undoReason);
    expect(res.moves.enabled).toBe(expected.movesEnabled);
  });
});
