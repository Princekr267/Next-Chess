import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import React from "react";

let mockChessboardRenderCount = 0;

vi.mock("react-chessboard", () => ({
  Chessboard: () => {
    mockChessboardRenderCount += 1;
    return <div data-testid="mock-react-chessboard" />;
  },
}));

vi.mock("@/components/chess/pieces", () => ({
  customPieces: {},
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/play",
}));

import { MemoizedChessboard } from "@/components/chess/MemoizedChessboard";
import { GameResultCard } from "@/components/chess/GameResultCard";
import { writeFestivePreference } from "@/lib/festive";

describe("FROST-4 W5(a) CheckCrackOverlay & W5(c) GameResultCard Crystal", () => {
  beforeEach(() => {
    mockChessboardRenderCount = 0;
    window.localStorage.clear();
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0)); // Dec 24 in season
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders check crack overlay on checked king square without re-rendering Chessboard", async () => {
    const noopDrop = () => true;
    const noopClick = () => {};
    const squareStyles = {};

    const { rerender } = render(
      <MemoizedChessboard
        boardId="test-board"
        position="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        orientation="white"
        squareStyles={squareStyles}
        checkedKingSquare={null}
        checkTriggerKey="init"
        onPieceDrop={noopDrop}
        onSquareClick={noopClick}
      />,
    );

    expect(mockChessboardRenderCount).toBe(1);
    expect(screen.queryByTestId("check-crack-overlay")).toBeNull();

    // Update checkedKingSquare only (same FEN/options) -> Chessboard must NOT re-render
    rerender(
      <MemoizedChessboard
        boardId="test-board"
        position="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
        orientation="white"
        squareStyles={squareStyles}
        checkedKingSquare="e8"
        checkTriggerKey="check-1"
        onPieceDrop={noopDrop}
        onSquareClick={noopClick}
      />,
    );

    await waitFor(() => {
      const overlay = screen.getByTestId("check-crack-overlay");
      expect(overlay).toHaveAttribute("data-king-square", "e8");
      expect(overlay.getAttribute("class") ?? "").toContain("pointer-events-none");
    });

    expect(mockChessboardRenderCount).toBe(1);
  });

  it("draws one Crystal on GameResultCard during winter season and removes it when opted out", async () => {
    const { container, rerender } = render(
      <GameResultCard
        result="win"
        reason="Checkmate"
        session={null}
        saveStatus="idle"
        onPlayAgain={() => {}}
      />,
    );

    await waitFor(() => {
      const crystals = container.querySelectorAll(".ice-crystal-draw");
      expect(crystals.length).toBe(1);
    });

    act(() => {
      writeFestivePreference(false);
    });
    rerender(
      <GameResultCard
        result="win"
        reason="Checkmate"
        session={null}
        saveStatus="idle"
        onPlayAgain={() => {}}
      />,
    );

    await waitFor(() => {
      expect(container.querySelectorAll(".ice-crystal-draw").length).toBe(0);
    });
  });
});
