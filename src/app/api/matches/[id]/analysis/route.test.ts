import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { MAX_ANALYSIS_BYTES } from "@/lib/analysis/config";

const mockGetSession = vi.fn();
const mockState = {
  selectQueue: [] as unknown[],
  updatedRows: [] as Array<Record<string, unknown>>,
};

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock("@/db", () => ({
  db: {
    select: () => {
      const chain = {
        from: () => chain,
        where: () => Promise.resolve(mockState.selectQueue.shift() ?? []),
      };
      return chain;
    },
    update: () => ({
      set: (values: Record<string, unknown>) => {
        mockState.updatedRows.push(values);
        return {
          where: () => Promise.resolve([]),
        };
      },
    }),
  },
}));

import { PATCH } from "./route";

function makeValidAnalysisPayload() {
  return {
    version: 1,
    speed: "standard" as const,
    createdAt: "2026-12-06T14:00:00.000Z",
    positions: [
      {
        ply: 0,
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        whiteScore: { cp: 20 },
        whiteWinPct: 51.8,
        bestMoveUci: "e2e4",
        bestFrom: "e2",
        bestTo: "e4",
      },
      {
        ply: 1,
        fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
        whiteScore: { cp: 20 },
        whiteWinPct: 51.8,
        bestMoveUci: "e7e5",
        bestFrom: "e7",
        bestTo: "e5",
      },
    ],
    moves: [
      {
        ply: 1,
        side: "white" as const,
        san: "e4",
        from: "e2",
        to: "e4",
        phase: "opening" as const,
        label: "best" as const,
        mark: "★",
        loss: 0,
        accuracy: 100,
        isEngineBest: true,
        bestMoveUci: "e2e4",
        bestFrom: "e2",
        bestTo: "e4",
        whiteWinPctBefore: 51.8,
        whiteWinPctAfter: 51.8,
        whiteScoreAfter: { cp: 20 },
      },
    ],
    summary: {
      white: {
        accuracy: 100,
        counts: { best: 1, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
        phaseAccuracy: { opening: 100, middlegame: null, endgame: null },
      },
      black: {
        accuracy: null,
        counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
        phaseAccuracy: { opening: null, middlegame: null, endgame: null },
      },
      criticalMoments: [],
    },
  };
}

describe("PATCH /api/matches/[id]/analysis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.selectQueue = [];
    mockState.updatedRows = [];
  });

  it("returns 404 (not 403) when match is owned by another user or missing", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-other" } });
    mockState.selectQueue.push([]);

    const req = new NextRequest("http://localhost/api/matches/10/analysis", {
      method: "PATCH",
      headers: { origin: "http://localhost" },
      body: JSON.stringify(makeValidAnalysisPayload()),
    });
    const res = await PATCH(req, { params: Promise.resolve({ id: "10" }) });
    expect(res.status).toBe(404);
  });

  it("rejects mismatched position count (evals != plies + 1) and out-of-range win%", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "owner-1" } });
    mockState.selectQueue.push([{ id: 10, userId: "owner-1", pgn: "1. e4 e5" }]); // 3 positions expected

    const wrongLenPayload = makeValidAnalysisPayload(); // has only 2 positions
    const resWrongCount = await PATCH(
      new NextRequest("http://localhost/api/matches/10/analysis", {
        method: "PATCH",
        headers: { origin: "http://localhost" },
        body: JSON.stringify(wrongLenPayload),
      }),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(resWrongCount.status).toBe(400);

    mockState.selectQueue.push([{ id: 10, userId: "owner-1", pgn: "1. e4" }]); // 2 positions expected
    const badRange = makeValidAnalysisPayload();
    badRange.positions[0].whiteWinPct = 140; // out of [0, 100]
    const resBadRange = await PATCH(
      new NextRequest("http://localhost/api/matches/10/analysis", {
        method: "PATCH",
        headers: { origin: "http://localhost" },
        body: JSON.stringify(badRange),
      }),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(resBadRange.status).toBe(400);
  });

  it("rejects oversized payloads (> 30 KB) with 413", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "owner-1" } });
    mockState.selectQueue.push([{ id: 10, userId: "owner-1", pgn: "1. e4" }]);

    const bloated = JSON.stringify({
      ...makeValidAnalysisPayload(),
      extra: "x".repeat(MAX_ANALYSIS_BYTES + 200),
    });
    const res = await PATCH(
      new NextRequest("http://localhost/api/matches/10/analysis", {
        method: "PATCH",
        headers: { origin: "http://localhost" },
        body: bloated,
      }),
      { params: Promise.resolve({ id: "10" }) },
    );
    expect(res.status).toBe(413);
  });

  it("persists valid analysis for the owner and returns 200", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "owner-1" } });
    mockState.selectQueue.push([{ id: 10, userId: "owner-1", pgn: "1. e4" }]);

    const payload = makeValidAnalysisPayload();
    const res = await PATCH(
      new NextRequest("http://localhost/api/matches/10/analysis", {
        method: "PATCH",
        headers: { origin: "http://localhost" },
        body: JSON.stringify(payload),
      }),
      { params: Promise.resolve({ id: "10" }) },
    );

    expect(res.status).toBe(200);
    expect(mockState.updatedRows).toHaveLength(1);
    expect(mockState.updatedRows[0].analysis).toMatchObject({ version: 1, speed: "standard" });
  });
});
