import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { GameAnalysisResult } from "@/lib/analysis/types";
import { buildCoachCacheKey } from "@/lib/coach/validator";

const mockGetSession = vi.fn();
const mockRequestGroq = vi.fn();

const mockState = {
  selectQueue: [] as unknown[],
  executeQueue: [] as unknown[],
  updatedMatches: [] as Array<Record<string, unknown>>,
};

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock("@/lib/llm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/llm")>();
  return {
    ...actual,
    requestGroqCoachReport: (...args: unknown[]) => mockRequestGroq(...args),
  };
});

vi.mock("@/db", () => ({
  db: {
    select: () => {
      const chain = {
        from: () => chain,
        where: () => Promise.resolve(mockState.selectQueue.shift() ?? []),
      };
      return chain;
    },
    execute: () => Promise.resolve(mockState.executeQueue.shift() ?? { rows: [] }),
    update: () => ({
      set: (values: Record<string, unknown>) => {
        mockState.updatedMatches.push(values);
        return { where: () => Promise.resolve([]) };
      },
    }),
  },
}));

import { POST, clearCoachRouteStateForTest } from "./route";

const FOOLS_MATE_ANALYSIS: GameAnalysisResult = {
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
  moves: [],
  summary: {
    white: {
      accuracy: 0,
      counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
      phaseAccuracy: { opening: null, middlegame: null, endgame: null },
    },
    black: {
      accuracy: 0,
      counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
      phaseAccuracy: { opening: null, middlegame: null, endgame: null },
    },
    criticalMoments: [],
  },
};

function makeMatchRow(overrides: Record<string, unknown> = {}) {
  return {
    id: 9,
    userId: "user-1",
    opponentType: "bot",
    botDifficulty: "medium",
    playerColor: "white",
    result: "loss",
    resultReason: "checkmate",
    openingEco: "A00",
    openingName: "Barnes Opening",
    pgn: "1. f3 e5 2. g4 Qh4#",
    analysis: FOOLS_MATE_ANALYSIS,
    coachReports: null,
    ...overrides,
  };
}

describe("POST /api/coach", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    clearCoachRouteStateForTest();
    mockState.selectQueue = [];
    mockState.executeQueue = [];
    mockState.updatedMatches = [];
    process.env = {
      ...origEnv,
      AI_COACH_ENABLED: "true",
      GROQ_API_KEY: "gsk_test",
      GROQ_MODEL: "llama-3.3-70b-versatile",
      AI_COACH_DAILY_CAP: "10",
    };
  });

  it("enforces auth (401), disabled flag (503), and owner-only 404", async () => {
    mockGetSession.mockResolvedValue(null);
    const res401 = await POST(
      new NextRequest("http://localhost/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ matchId: 9, level: "beginner" }),
      }),
    );
    expect(res401.status).toBe(401);

    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    process.env.AI_COACH_ENABLED = "false";
    const res503 = await POST(
      new NextRequest("http://localhost/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ matchId: 9, level: "beginner" }),
      }),
    );
    expect(res503.status).toBe(503);

    process.env.AI_COACH_ENABLED = "true";
    mockState.selectQueue.push([]); // Non-owner / missing row
    const res404 = await POST(
      new NextRequest("http://localhost/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ matchId: 9, level: "beginner" }),
      }),
    );
    expect(res404.status).toBe(404);
  });

  it("returns cached report without consuming usage or calling Groq", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    const cacheKey = buildCoachCacheKey({
      level: "beginner",
      analysisVersion: 1,
      model: "llama-3.3-70b-versatile",
    });
    mockState.selectQueue.push([
      makeMatchRow({
        coachReports: {
          [cacheKey]: {
            source: "ai",
            level: "beginner",
            cacheKey,
            promptVersion: 1,
            analysisVersion: 1,
            model: "llama-3.3-70b-versatile",
            generatedAt: "2026-12-06T16:00:00.000Z",
            summary: "Cached explanation.",
            strengths: ["Kept it brief."],
            focusArea: "Play e4.",
            moments: [],
          },
        },
      }),
    ]);
    mockState.selectQueue.push([{ count: 3 }]);

    const res = await POST(
      new NextRequest("http://localhost/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ matchId: 9, level: "beginner" }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({ cached: true, remainingToday: 7, dailyCap: 10 });
    expect(mockRequestGroq).not.toHaveBeenCalled();
  });

  it("returns 429 when daily cap is reached without calling Groq", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    mockState.selectQueue.push([makeMatchRow()]);
    mockState.selectQueue.push([{ count: 10 }]);

    const res = await POST(
      new NextRequest("http://localhost/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ matchId: 9, level: "beginner" }),
      }),
    );
    expect(res.status).toBe(429);
    const data = await res.json();
    expect(data).toMatchObject({ remainingToday: 0, dailyCap: 10 });
    expect(mockRequestGroq).not.toHaveBeenCalled();
  });

  it("falls back to template without consuming usage when Groq fails", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    mockState.selectQueue.push([makeMatchRow()]);
    mockState.selectQueue.push([{ count: 2 }]);
    mockRequestGroq.mockResolvedValue({
      ok: false,
      kind: "rate_limited",
      friendlyNote: "Coach is busy, try again soon.",
    });

    const res = await POST(
      new NextRequest("http://localhost/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ matchId: 9, level: "beginner" }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.report.source).toBe("template");
    expect(data.report.note).toMatch(/busy/i);
    expect(data.remainingToday).toBe(8);
    expect(mockState.updatedMatches).toHaveLength(0);
  });

  it("persists validated AI report, consumes 1 daily use, and returns updated remainingToday", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    mockState.selectQueue.push([makeMatchRow()]);
    mockState.selectQueue.push([{ count: 2 }]);
    mockState.executeQueue.push({ rows: [{ count: 3 }] });
    mockRequestGroq.mockResolvedValue({
      ok: true,
      model: "llama-3.3-70b-versatile",
      report: {
        summary: "White opened with f3 and g4 and walked into Qh4#.",
        strengths: ["Reviewed quickly."],
        focusArea: "Open with e4 instead.",
        moments: [{ ply: 3, explanation: "g4 opened the king; engine prefers g3." }],
      },
    });

    const res = await POST(
      new NextRequest("http://localhost/api/coach", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost" },
        body: JSON.stringify({ matchId: 9, level: "beginner" }),
      }),
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({
      cached: false,
      remainingToday: 7,
      dailyCap: 10,
      report: { source: "ai" },
    });
    expect(mockState.updatedMatches).toHaveLength(1);
  });
});
