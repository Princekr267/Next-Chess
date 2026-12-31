import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PuzzleItem } from "@/lib/puzzles/types";
import { PuzzleBoardClient } from "./PuzzleBoardClient";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  usePathname: () => "/puzzles/test-puzzle",
}));

vi.mock("@/components/audio/AudioProvider", () => ({
  useSound: () => ({
    playMoveSound: vi.fn(),
    playSound: vi.fn(),
  }),
}));

const warmUpMock = vi.fn();
const evaluateUnfamiliarMoveMock = vi.fn();
const toggleSaveMock = vi.fn();
const recordOutcomeMock = vi.fn(() => Promise.resolve(null));

vi.mock("./usePuzzleEngine", () => ({
  usePuzzleEngine: () => ({
    warmUp: warmUpMock,
    evaluateUnfamiliarMove: evaluateUnfamiliarMoveMock,
  }),
}));

const saved = vi.hoisted(() => ({
  progressById: {} as Record<string, { status: string }>,
  savedIds: [] as string[],
}));

vi.mock("./usePuzzleState", () => ({
  usePuzzleState: () => ({
    state: {
      progressById: saved.progressById,
      savedIds: saved.savedIds,
      themeStats: {},
      soloRating: 1000,
      coachRating: 1000,
      soloStreak: 0,
      coachStreak: 0,
    },
    preferredDifficulty: "beginner",
    preferredMode: "independent",
    toggleSave: toggleSaveMock,
    recordOutcome: recordOutcomeMock,
  }),
}));

vi.mock("@/components/chess/MemoizedChessboard", () => ({
  MemoizedChessboard: ({
    boardId,
    onPieceDrop,
  }: {
    boardId: string;
    onPieceDrop?: (args: {
      sourceSquare: string;
      targetSquare: string | null;
    }) => boolean;
  }) => (
    <div data-testid={`mock-board-${boardId}`}>
      <button
        type="button"
        onClick={() => onPieceDrop?.({ sourceSquare: "d2", targetSquare: "d4" })}
      >
        Play right move 1
      </button>
      <button
        type="button"
        onClick={() => onPieceDrop?.({ sourceSquare: "f2", targetSquare: "f4" })}
      >
        Play right move 2
      </button>
      <button
        type="button"
        onClick={() => onPieceDrop?.({ sourceSquare: "a2", targetSquare: "a3" })}
      >
        Play wrong move
      </button>
    </div>
  ),
}));

// White plays 1...e5 (setup), then 2.d4 (right move 1), Black 2...exd4 (reply), White 3.e4 (right move 2)
const TEST_PUZZLE: PuzzleItem = {
  id: "test-multi-move",
  title: "Center Fork Tactic",
  gameId: "test-game",
  fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
  setupMove: "e7e5",
  solutionMoves: ["d2d4", "e5d4", "f2f4"],
  difficulty: "beginner",
  rating: 1050,
  ratingDeviation: 75,
  popularity: 90,
  nbPlays: 1000,
  themes: ["advantage", "opening"],
  openingTags: [],
  gameUrl: "https://lichess.org/test-game",
};

describe("PuzzleBoardClient fullscreen mode & floating widget", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    pushMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function enterFullscreenAndFinishSetup() {
    render(
      <PuzzleBoardClient
        puzzle={TEST_PUZZLE}
        initialDifficulty="beginner"
        initialMode="independent"
      />,
    );

    // Advance past the 320ms setup move timer
    act(() => {
      vi.advanceTimersByTime(400);
    });

    fireEvent.click(screen.getByRole("button", { name: /enter (fullscreen|focus) mode/i }));

    // Flush queueMicrotask used to reset widget visibility on fullscreen entry
    act(() => {
      vi.advanceTimersByTime(10);
    });
  }

  it("hides the floating widget on fullscreen entry and shows a translucent widget on right/wrong moves with 5s auto-hide", () => {
    enterFullscreenAndFinishSetup();

    expect(screen.getByTestId("mock-board-puzzle-test-multi-move-focus")).toBeInTheDocument();
    expect(screen.queryByTestId("puzzle-floating-widget")).toBeNull();

    // Wrong move -> floating widget appears with translucent classes
    fireEvent.click(screen.getByRole("button", { name: "Play wrong move" }));
    const widget = screen.getByTestId("puzzle-floating-widget");
    expect(widget).toBeInTheDocument();
    expect(widget.className).toContain("lg:left-full");
    expect(widget.className).toContain("lg:ml-4");
    expect(within(widget).getByRole("heading", { name: TEST_PUZZLE.title })).toBeInTheDocument();
    expect(screen.getByText("Not the solution. Try another move.")).toBeInTheDocument();
    const card = widget.querySelector('[data-puzzle-info-variant="floating"]');
    expect(card?.className).toContain("backdrop-blur-md");
    expect(card?.className).toContain("bg-[var(--surface-panel-dark)]/75");

    // Still visible at 4.9s, hidden at 5.0s
    act(() => {
      vi.advanceTimersByTime(4900);
    });
    expect(screen.getByTestId("puzzle-floating-widget")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(150);
    });
    expect(screen.queryByTestId("puzzle-floating-widget")).toBeNull();

    // Right move -> floating widget appears again and auto-hides after 5s
    fireEvent.click(screen.getByRole("button", { name: "Play right move 1" }));
    expect(screen.getByTestId("puzzle-floating-widget")).toBeInTheDocument();
    expect(screen.getByText("Move accepted. Continue the sequence.")).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(screen.queryByTestId("puzzle-floating-widget")).toBeNull();
  });

  it("keeps the floating widget visible on solve until Try again resets it", async () => {
    enterFullscreenAndFinishSetup();

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Play right move 1" }));
    });
    // Advance 300ms for opponent's reply move (e5d4)
    await act(async () => {
      vi.advanceTimersByTime(350);
    });

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Play right move 2" }));
    });
    const widget = screen.getByTestId("puzzle-floating-widget");
    expect(widget).toBeInTheDocument();
    expect(within(widget).getByText(/Puzzle solved/i)).toBeInTheDocument();

    // Remains visible past 5s so Try again is clickable
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    expect(screen.getByTestId("puzzle-floating-widget")).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(within(widget).getByRole("button", { name: "Try again" }));
    });
    expect(screen.queryByTestId("puzzle-floating-widget")).toBeNull();
  });
});

describe("PuzzleBoardClient after a solve", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    saved.progressById = {};
    saved.savedIds = [];
  });
  afterEach(() => {
    vi.useRealTimers();
    saved.progressById = {};
    saved.savedIds = [];
    recordOutcomeMock.mockImplementation(() => Promise.resolve(null));
  });

  const view = (mode: "coach" | "independent" = "independent") => (
    <PuzzleBoardClient puzzle={TEST_PUZZLE} initialDifficulty="beginner" initialMode={mode} />
  );
  const press = (name: string, ms = 0) =>
    act(async () => {
      fireEvent.click(screen.getByRole("button", { name }));
      vi.advanceTimersByTime(ms);
    });
  async function solve() {
    const page = render(view());
    act(() => {
      vi.advanceTimersByTime(400);
    });
    await press("Play right move 1", 350);
    await press("Play right move 2");
    return page;
  }

  it("still shows a puzzle as saved when it is saved after solving it", async () => {
    // The server answers a solve with a copy of the state from before the save.
    recordOutcomeMock.mockImplementation((() =>
      Promise.resolve({ progressById: {}, savedIds: [], themeStats: {} })) as never);
    const page = await solve();
    expect(screen.getByRole("button", { name: "Save" })).toHaveAttribute("aria-pressed", "false");
    saved.savedIds = [TEST_PUZZLE.id];
    page.rerender(view());
    expect(screen.getByRole("button", { name: "Saved" })).toHaveAttribute("aria-pressed", "true");
  });

  it("claims a higher rating only the first time a puzzle is solved", async () => {
    const page = await solve();
    expect(screen.getByText(/your rating increased/i)).toBeInTheDocument();
    page.unmount();

    saved.progressById = { [TEST_PUZZLE.id]: { status: "solved" } };
    await solve();
    expect(screen.queryByText(/your rating increased/i)).toBeNull();
    expect(screen.getByText(/counted towards your rating the first time/i)).toBeInTheDocument();
  });

  it("shows the text of a hint asked for in focus mode, long enough to read it", async () => {
    render(view("coach"));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    await press("Enter focus mode (F)", 10);
    await act(async () => {
      fireEvent.click(screen.getAllByRole("button", { name: /hint 1/i })[0]);
    });
    const widget = screen.getByTestId("puzzle-floating-widget");
    expect(within(widget).getAllByRole("heading").length).toBeGreaterThan(1);
    for (const [ms, shown] of [[9_000, true], [1_100, false]] as const) {
      act(() => {
        vi.advanceTimersByTime(ms);
      });
      expect(screen.queryByTestId("puzzle-floating-widget") !== null).toBe(shown);
    }
  });

  it("gives no hint while the opponent is still replying", async () => {
    render(view("coach"));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    await press("Play right move 1", 100);
    await press("Hint 1 of 3");
    expect(screen.getByRole("button", { name: "Hint 1 of 3" })).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(300);
    });
    await press("Hint 1 of 3");
    expect(screen.queryByRole("button", { name: "Hint 1 of 3" })).toBeNull();
  });
});
