import { describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AnalysisView } from "./AnalysisView";
import { setCachedSessionAnalysis } from "@/lib/analysis/analyzer";
import type { GameAnalysisResult } from "@/lib/analysis/types";

vi.mock("next/navigation", () => ({
  usePathname: () => "/history/42",
}));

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
      data-testid="analysis-chessboard"
      data-fen={options.position}
      data-orientation={options.boardOrientation}
      data-highlighted={Object.keys(options.squareStyles ?? {}).sort().join(",")}
    />
  ),
}));

const MOCK_SAVED_ANALYSIS: GameAnalysisResult = {
  version: 1,
  speed: "standard",
  createdAt: "2026-12-06T14:00:00.000Z",
  positions: [
    {
      ply: 0,
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      whiteScore: { cp: 25 },
      whiteWinPct: 52.3,
      bestMoveUci: "e2e4",
      bestFrom: "e2",
      bestTo: "e4",
    },
    {
      ply: 1,
      fen: "rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1",
      whiteScore: { cp: -130 },
      whiteWinPct: 38.3,
      bestMoveUci: "e7e5",
      bestFrom: "e7",
      bestTo: "e5",
    },
    {
      ply: 2,
      fen: "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2",
      whiteScore: { cp: -120 },
      whiteWinPct: 39.1,
      bestMoveUci: "g2g3",
      bestFrom: "g2",
      bestTo: "g3",
    },
    {
      ply: 3,
      fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
      whiteScore: { mate: -1 },
      whiteWinPct: 0,
      bestMoveUci: "d8h4",
      bestFrom: "d8",
      bestTo: "h4",
    },
    {
      ply: 4,
      fen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
      whiteScore: { mate: 0 },
      whiteWinPct: 0,
      bestMoveUci: null,
      bestFrom: null,
      bestTo: null,
      isTerminal: true,
    },
  ],
  moves: [
    {
      ply: 1,
      side: "white",
      san: "f3",
      from: "f2",
      to: "f3",
      phase: "opening",
      label: "mistake",
      mark: "?",
      loss: 14,
      accuracy: 52.9,
      isEngineBest: false,
      bestMoveUci: "e2e4",
      bestFrom: "e2",
      bestTo: "e4",
      whiteWinPctBefore: 52.3,
      whiteWinPctAfter: 38.3,
      whiteScoreAfter: { cp: -130 },
    },
    {
      ply: 2,
      side: "black",
      san: "e5",
      from: "e7",
      to: "e5",
      phase: "opening",
      label: "best",
      mark: "★",
      loss: 0.8,
      accuracy: 96.5,
      isEngineBest: true,
      bestMoveUci: "e7e5",
      bestFrom: "e7",
      bestTo: "e5",
      whiteWinPctBefore: 38.3,
      whiteWinPctAfter: 39.1,
      whiteScoreAfter: { cp: -120 },
    },
    {
      ply: 3,
      side: "white",
      san: "g4",
      from: "g2",
      to: "g4",
      phase: "opening",
      label: "blunder",
      mark: "??",
      loss: 39.1,
      accuracy: 15.6,
      isEngineBest: false,
      bestMoveUci: "g2g3",
      bestFrom: "g2",
      bestTo: "g3",
      whiteWinPctBefore: 39.1,
      whiteWinPctAfter: 0,
      whiteScoreAfter: { mate: -1 },
    },
    {
      ply: 4,
      side: "black",
      san: "Qh4#",
      from: "d8",
      to: "h4",
      phase: "opening",
      label: "best",
      mark: "★",
      loss: 0,
      accuracy: 100,
      isEngineBest: true,
      bestMoveUci: "d8h4",
      bestFrom: "d8",
      bestTo: "h4",
      whiteWinPctBefore: 0,
      whiteWinPctAfter: 0,
      whiteScoreAfter: { mate: 0 },
    },
  ],
  summary: {
    white: {
      accuracy: 34.3,
      counts: { best: 0, good: 0, inaccuracy: 0, mistake: 1, blunder: 1 },
      phaseAccuracy: { opening: 34.3, middlegame: null, endgame: null },
    },
    black: {
      accuracy: 98.3,
      counts: { best: 2, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
      phaseAccuracy: { opening: 98.3, middlegame: null, endgame: null },
    },
    criticalMoments: [
      {
        ply: 3,
        side: "white",
        san: "g4",
        label: "blunder",
        mark: "??",
        loss: 39.1,
        whiteWinPctBefore: 39.1,
        whiteWinPctAfter: 0,
      },
      {
        ply: 1,
        side: "white",
        san: "f3",
        label: "mistake",
        mark: "?",
        loss: 14,
        whiteWinPctBefore: 52.3,
        whiteWinPctAfter: 38.3,
      },
    ],
  },
};

describe("AnalysisView", () => {
  it("shows speed selector & time estimate before running and renders tabs cleanly", () => {
    render(
      <AnalysisView
        pgn="1. f3 e5 2. g4 Qh4#"
        playerColor="white"
        playerName="Kameshwar"
        opponentName="Base Bot"
      />,
    );

    expect(screen.getByText("Computer analysis, for learning")).toBeInTheDocument();
    expect(screen.getByText("about 1 s for this game")).toBeInTheDocument();
    expect(screen.queryByText("120ms")).not.toBeInTheDocument();
    expect(screen.queryByText("250ms")).not.toBeInTheDocument();
    expect(screen.queryByText("600ms")).not.toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /quick.*~1s/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /standard.*~1s/i })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: /deep.*~3s/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /analyze game/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Board" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Graph" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "Moves" })).toBeInTheDocument();
  });

  it("renders saved analysis, non-color marks, critical moments jump, and highlights played + best squares", async () => {
    const user = userEvent.setup();
    render(
      <AnalysisView
        pgn="1. f3 e5 2. g4 Qh4#"
        playerColor="white"
        initialAnalysis={MOCK_SAVED_ANALYSIS}
        matchId={42}
      />,
    );

    expect(screen.getByText("Accuracy (simplified)")).toBeInTheDocument();
    expect(screen.getAllByText("34.3%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText("98.3%").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: /re-analyze/i })).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: "Evaluation graph" })).toBeInTheDocument();

    // Tap critical moment 2. g4 ?? -> highlights played (g2, g4) AND engine best (g2, g3)!
    await user.click(screen.getByRole("button", { name: /2\. g4 \?\?/i }));
    expect(screen.getByText("Move 3/4")).toBeInTheDocument();
    expect(screen.getByTestId("analysis-chessboard")).toHaveAttribute(
      "data-highlighted",
      "g2,g3,g4",
    );
  });

  it("stores an analysis that finished before the match was saved", async () => {
    setCachedSessionAnalysis("1. f3 e5 2. g4 Qh4#", MOCK_SAVED_ANALYSIS.speed, MOCK_SAVED_ANALYSIS);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    const game = { pgn: "1. f3 e5 2. g4 Qh4#", playerColor: "white", canPersist: true } as const;

    const { rerender } = render(<AnalysisView {...game} matchId={null} />);
    expect(await screen.findByText("Accuracy (simplified)")).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();

    rerender(<AnalysisView {...game} matchId={77} />);
    await waitFor(() => expect(fetchSpy).toHaveBeenCalledTimes(1));
    expect(fetchSpy.mock.calls[0][0]).toBe("/api/matches/77/analysis");
    fetchSpy.mockRestore();
  });
});
