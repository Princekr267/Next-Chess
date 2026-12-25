import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CoachPanel } from "./CoachPanel";
import type { GameAnalysisResult } from "@/lib/analysis/types";

const MOCK_ANALYSIS: GameAnalysisResult = {
  version: 1,
  speed: "standard",
  createdAt: "2026-12-06T15:00:00.000Z",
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
  ],
  summary: {
    white: {
      accuracy: 52.9,
      counts: { best: 0, good: 0, inaccuracy: 0, mistake: 1, blunder: 0 },
      phaseAccuracy: { opening: 52.9, middlegame: null, endgame: null },
    },
    black: {
      accuracy: null,
      counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
      phaseAccuracy: { opening: null, middlegame: null, endgame: null },
    },
    criticalMoments: [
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

describe("CoachPanel", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("shows sign-in message for guests without fetching /api/coach/status", () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    render(
      <CoachPanel
        pgn="1. f3"
        analysis={MOCK_ANALYSIS}
        playerColor="white"
        matchId={null}
        isSignedIn={false}
        onJumpToPly={vi.fn()}
      />,
    );

    expect(screen.getByText(/sign in to use the coach/i)).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("never asks a signed-in player to sign in when the game is not saved yet", () => {
    render(
      <CoachPanel
        pgn="1. f3"
        analysis={MOCK_ANALYSIS}
        playerColor="white"
        matchId={null}
        isSignedIn
        onJumpToPly={vi.fn()}
      />,
    );

    expect(screen.queryByText(/sign in/i)).not.toBeInTheDocument();
    expect(screen.getByText(/not in your history yet/i)).toBeInTheDocument();
  });

  it("fetches /api/coach/status when opened, handles Explain click, updates quota, and jumps to moment ply", async () => {
    const user = userEvent.setup();
    const onJump = vi.fn();

    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url === "/api/coach/status") {
        return new Response(
          JSON.stringify({
            enabled: true,
            providerLabel: "Groq",
            remainingToday: 7,
            dailyCap: 10,
          }),
          { status: 200 },
        );
      }
      if (url === "/api/coach") {
        return new Response(
          JSON.stringify({
            report: {
              source: "ai",
              level: "intermediate",
              cacheKey: "intermediate::pv1::av1::m",
              promptVersion: 1,
              analysisVersion: 1,
              model: "m",
              generatedAt: "2026-12-06T17:00:00.000Z",
              summary: "White weakened f3 immediately.",
              strengths: ["Quick game."],
              focusArea: "Develop toward e4 instead.",
              moments: [{ ply: 1, explanation: "f3 drops win% — engine prefers e4." }],
            },
            remainingToday: 6,
            dailyCap: 10,
            cached: false,
          }),
          { status: 200 },
        );
      }
      return new Response("{}", { status: 404 });
    });

    render(
      <CoachPanel
        pgn="1. f3"
        analysis={MOCK_ANALYSIS}
        playerColor="white"
        matchId={12}
        isSignedIn={true}
        onJumpToPly={onJump}
      />,
    );

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /explain my game \(7 left today\)/i })).toBeInTheDocument();
    });
    expect(screen.getByText(/Groq\. No names or emails/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /explain my game/i }));
    await waitFor(() => {
      expect(screen.getByText("White weakened f3 immediately.")).toBeInTheDocument();
    });
    expect(screen.getByText(/6 left today/i)).toBeInTheDocument();
    // Ensure status was NOT fetched a second time after POST updated remainingToday
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("button", { name: /f3 drops win%/i }));
    expect(onJump).toHaveBeenCalledWith(1);
  });
});
