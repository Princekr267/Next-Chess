import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockState = {
  selectProjections: [] as Array<Record<string, unknown> | undefined>,
  selectResults: [] as unknown[],
  insertedRows: [] as Record<string, unknown>[],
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
    select: (projection?: Record<string, unknown>) => {
      mockState.selectProjections.push(projection);
      const chain = {
        from: () => chain,
        where: () => chain,
        orderBy: () => Promise.resolve(mockState.selectResults.shift() ?? []),
        then: (resolve: (v: unknown) => void) =>
          Promise.resolve(mockState.selectResults.shift() ?? []).then(resolve),
      };
      return chain;
    },
    insert: () => ({
      values: (row: Record<string, unknown>) => {
        mockState.insertedRows.push(row);
        return {
          returning: () => Promise.resolve([{ id: 101, ...row, createdAt: new Date("2026-12-06T12:00:00Z") }]),
        };
      },
    }),
  },
}));

import { GET as listMatches, POST as saveMatch } from "./route";
import { GET as getProfile } from "../user/profile/route";

describe("/api/matches & /api/user/profile explicit projection", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.selectProjections = [];
    mockState.selectResults = [];
    mockState.insertedRows = [];
  });

  it("GET /api/matches selects explicit columns excluding pgn and analysis", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    mockState.selectResults.push([
      {
        id: 1,
        opponentType: "bot",
        botDifficulty: "medium",
        playerColor: "white",
        player2Name: "Base Bot",
        result: "win",
        ratingBefore: null,
        ratingAfter: null,
        openingName: "Ruy Lopez",
        moveCount: 5,
        resultReason: "checkmate",
        hasPgn: true,
        createdAt: "2026-12-06T12:00:00.000Z",
      },
    ]);

    const res = await listMatches(new NextRequest("http://localhost/api/matches"));
    expect(res.status).toBe(200);
    const data = await res.json();

    const projection = mockState.selectProjections[0];
    expect(projection).toBeDefined();
    expect(projection).not.toHaveProperty("pgn");
    expect(projection).not.toHaveProperty("analysis");
    expect(projection).toHaveProperty("hasPgn");
    expect(projection).toHaveProperty("openingName");
    expect(projection).toHaveProperty("moveCount");
    expect(projection).toHaveProperty("resultReason");
    expect(data.matches[0]).not.toHaveProperty("pgn");
    expect(data.matches[0]).not.toHaveProperty("analysis");
  });

  it("GET /api/matches?roomCode= rejects a malformed code before reading matches", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    const res = await listMatches(new NextRequest("http://localhost/api/matches?roomCode=%27--"));
    expect(res.status).toBe(400);
    expect(mockState.selectProjections).toHaveLength(0);
  });

  it("GET /api/user/profile selects explicit columns for recentMatches excluding pgn and analysis", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });
    mockState.selectResults.push([
      {
        id: "user-1",
        name: "Kameshwar",
        email: "k@example.com",
        emailVerified: true,
        image: null,
        rating: 1250,
        createdAt: new Date("2026-01-01T00:00:00Z"),
      },
    ]);
    mockState.selectResults.push([
      {
        id: 7,
        opponentType: "friend",
        botDifficulty: null,
        playerColor: "white",
        player2Name: "Friend",
        result: "win",
        ratingBefore: 1230,
        ratingAfter: 1250,
        openingName: "Italian Game",
        moveCount: 24,
        resultReason: "resignation",
        hasPgn: true,
        createdAt: new Date("2026-12-06T12:00:00Z"),
      },
    ]);

    const res = await getProfile(new NextRequest("http://localhost/api/user/profile"));
    expect(res.status).toBe(200);
    const data = await res.json();

    // First select is `user`, second select is `matches`
    const matchesProjection = mockState.selectProjections[1];
    expect(matchesProjection).toBeDefined();
    expect(matchesProjection).not.toHaveProperty("pgn");
    expect(matchesProjection).not.toHaveProperty("analysis");
    expect(matchesProjection).toHaveProperty("hasPgn");
    expect(matchesProjection).toHaveProperty("openingName");
    expect(matchesProjection).toHaveProperty("moveCount");
    expect(matchesProjection).toHaveProperty("resultReason");
    expect(data.recentMatches[0]).toMatchObject({
      hasPgn: true,
      openingName: "Italian Game",
      moveCount: 24,
      resultReason: "resignation",
    });
  });

  it("POST /api/matches validates PGN, strips headers, derives opening on server, and returns pgnSaved:true", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });

    const req = new NextRequest("http://localhost/api/matches", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost",
      },
      body: JSON.stringify({
        opponentType: "bot",
        botDifficulty: "medium",
        playerColor: "white",
        player2Name: "Base Bot",
        result: "win",
        pgn: '[White "Spoofed"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',
        reasonCode: "checkmate",
      }),
    });

    const res = await saveMatch(req);
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.pgnSaved).toBe(true);
    expect(mockState.insertedRows[0]).toMatchObject({
      pgn: "1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#",
      moveCount: 7,
      resultReason: "checkmate",
      ratingBefore: null,
      ratingAfter: null,
    });
  });

  it("POST /api/matches drops checkmate reasonCode when PGN is not a matching checkmate", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });

    const req = new NextRequest("http://localhost/api/matches", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost",
      },
      body: JSON.stringify({
        opponentType: "bot",
        botDifficulty: "medium",
        playerColor: "white",
        player2Name: "Base Bot",
        result: "win",
        pgn: "1. e4 e5 2. Nf3 Nc6 3. Bb5",
        reasonCode: "checkmate",
      }),
    });

    const res = await saveMatch(req);
    expect(res.status).toBe(201);
    expect(mockState.insertedRows[0]).toMatchObject({
      openingEco: "C60",
      openingName: "Ruy Lopez",
      resultReason: null,
    });
  });

  it("POST /api/matches still saves match with null pgn and pgnSaved:false when PGN is invalid or reason unmapped", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });

    const req = new NextRequest("http://localhost/api/matches", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost",
      },
      body: JSON.stringify({
        opponentType: "local",
        playerColor: "black",
        player2Name: "Alex",
        result: "loss",
        pgn: "1. e4 e5 2. illegal99",
        reasonCode: "untrusted_reason",
      }),
    });

    const res = await saveMatch(req);
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.pgnSaved).toBe(false);
    expect(mockState.insertedRows[0]).toMatchObject({
      pgn: null,
      moveCount: null,
      openingEco: null,
      openingName: null,
      resultReason: null,
    });
  });

  it("POST /api/matches rejects cross-origin, botDifficulty on local games, and player2Name > 24", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });

    const crossOrigin = await saveMatch(
      new NextRequest("http://localhost/api/matches", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example.com",
        },
        body: JSON.stringify({
          opponentType: "local",
          playerColor: "white",
          result: "win",
        }),
      }),
    );
    expect(crossOrigin.status).toBe(403);

    const localWithBotDiff = await saveMatch(
      new NextRequest("http://localhost/api/matches", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost",
        },
        body: JSON.stringify({
          opponentType: "local",
          botDifficulty: "hard",
          playerColor: "white",
          result: "win",
        }),
      }),
    );
    expect(localWithBotDiff.status).toBe(400);

    const longName = await saveMatch(
      new NextRequest("http://localhost/api/matches", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost",
        },
        body: JSON.stringify({
          opponentType: "bot",
          botDifficulty: "easy",
          playerColor: "white",
          player2Name: "A".repeat(25),
          result: "win",
        }),
      }),
    );
    expect(longName.status).toBe(400);
  });
});
