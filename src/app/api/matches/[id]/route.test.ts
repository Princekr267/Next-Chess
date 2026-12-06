import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockSelectResults: unknown[] = [];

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
        where: () => Promise.resolve(mockSelectResults.shift() ?? []),
      };
      return chain;
    },
  },
}));

import { GET } from "./route";

describe("GET /api/matches/[id]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSelectResults.length = 0;
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetSession.mockResolvedValue(null);
    const res = await GET(new NextRequest("http://localhost/api/matches/5"), {
      params: Promise.resolve({ id: "5" }),
    });
    expect(res.status).toBe(401);
  });

  it("returns 404 (not 403) when match belongs to another user or does not exist", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-2" } });
    // Owner filter `and(eq(id, 5), eq(userId, "user-2"))` yields zero rows
    mockSelectResults.push([]);

    const res = await GET(new NextRequest("http://localhost/api/matches/5"), {
      params: Promise.resolve({ id: "5" }),
    });
    expect(res.status).toBe(404);
  });

  it("returns 404 for malformed match ids", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    const res = await GET(new NextRequest("http://localhost/api/matches/abc"), {
      params: Promise.resolve({ id: "abc" }),
    });
    expect(res.status).toBe(404);
  });

  it("returns full match with pgn and analysis for the owner", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    mockSelectResults.push([
      {
        id: 5,
        userId: "user-1",
        opponentType: "bot",
        botDifficulty: "medium",
        playerColor: "white",
        player2Name: "Base Bot",
        result: "win",
        pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5",
        analysis: null,
        openingEco: "C60",
        openingName: "Ruy Lopez",
        resultReason: "checkmate",
        moveCount: 5,
      },
    ]);

    const res = await GET(new NextRequest("http://localhost/api/matches/5"), {
      params: Promise.resolve({ id: "5" }),
    });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.match).toMatchObject({
      id: 5,
      pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5",
      openingEco: "C60",
      openingName: "Ruy Lopez",
      resultReason: "checkmate",
      moveCount: 5,
    });
  });
});
