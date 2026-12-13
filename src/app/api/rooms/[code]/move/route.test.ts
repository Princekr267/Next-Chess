import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockSelectResult = vi.fn();
const mockUpdate = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => mockSelectResult(),
      }),
    }),
    update: (...args: unknown[]) => {
      mockUpdate(...args);
      return {
        set: () => ({
          where: () => ({
            returning: () => Promise.resolve([{ currentFen: "fen", version: 2 }]),
          }),
        }),
      };
    },
  },
}));

vi.mock("@/lib/pusher-server", () => ({
  getPusherServer: () => ({
    trigger: vi.fn(),
  }),
}));

import { POST as movePost } from "./route";

describe("POST /api/rooms/[code]/move", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects with 409 and makes no DB update when mover's adjusted clock is <= 0 past grace", async () => {
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "White" } });
    mockSelectResult.mockResolvedValueOnce([
      {
        code: "ABC234",
        status: "in_progress",
        hostUserId: "u1",
        guestUserId: "u2",
        hostColor: "white",
        timeControl: 60,
        increment: 5,
        currentFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        pgn: "",
        whiteTimeMs: 1000,
        blackTimeMs: 60000,
        lastMoveAt: new Date(Date.now() - 5000), // 1000 - 5000 = -4000 (past 2500ms grace)
        version: 1,
        takebackRequestBy: null,
        takebackExpiresAt: null,
        takebackCooldownUntil: null,
      },
    ]);

    const req = new NextRequest("http://localhost/api/rooms/ABC234/move", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost",
      },
      body: JSON.stringify({ from: "e2", to: "e4" }),
    });

    const res = await movePost(req, { params: Promise.resolve({ code: "ABC234" }) });
    expect(res.status).toBe(409);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
});
