import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MatchReplayBoard, type ReplayMatchData } from "./MatchReplayBoard";

vi.mock("react-chessboard", () => ({
  Chessboard: ({
    options,
  }: {
    options: {
      position: string;
      boardOrientation: "white" | "black";
      squareStyles?: Record<string, unknown>;
    };
  }) => (
    <div
      data-testid="replay-chessboard"
      data-fen={options.position}
      data-orientation={options.boardOrientation}
      data-highlighted={Object.keys(options.squareStyles ?? {}).sort().join(",")}
    />
  ),
}));

const SAMPLE_MATCH: ReplayMatchData = {
  id: 42,
  opponentType: "bot",
  botDifficulty: "medium",
  playerColor: "black",
  player2Name: "Base Bot (Medium)",
  result: "loss",
  ratingBefore: null,
  ratingAfter: null,
  pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5",
  openingEco: "C60",
  openingName: "Ruy Lopez",
  resultReason: "resignation",
  moveCount: 5,
  createdAt: "2026-12-06T12:00:00.000Z",
};

describe("MatchReplayBoard", () => {
  it("starts at player orientation, steps with controls & keyboard, highlights last move, and flips board", async () => {
    const user = userEvent.setup();
    render(<MatchReplayBoard match={SAMPLE_MATCH} playerName="Kameshwar" />);

    const board = screen.getByTestId("replay-chessboard");
    expect(board).toHaveAttribute("data-orientation", "black");
    expect(screen.getByText("Move 0 of 5")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Next move" }));
    expect(screen.getByText("Move 1 of 5")).toBeInTheDocument();
    expect(board).toHaveAttribute("data-highlighted", "e2,e4");

    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(screen.getByText("Move 2 of 5")).toBeInTheDocument();
    expect(board).toHaveAttribute("data-highlighted", "e5,e7");

    fireEvent.keyDown(window, { key: "End" });
    expect(screen.getByText("Move 5 of 5")).toBeInTheDocument();
    expect(board).toHaveAttribute("data-highlighted", "b5,f1");

    fireEvent.keyDown(window, { key: "Home" });
    expect(screen.getByText("Move 0 of 5")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Bb5" }));
    expect(screen.getByText("Move 5 of 5")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /flip/i }));
    expect(board).toHaveAttribute("data-orientation", "white");
  });
});
