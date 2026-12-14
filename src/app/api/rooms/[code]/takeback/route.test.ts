import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockTrigger = vi.fn();
const mockAuthorizeChannel = vi.fn();

const mockState = {
  selectQueue: [] as unknown[],
  updateQueue: [] as unknown[],
  insertedMatches: [] as unknown[],
  updatedUsers: [] as unknown[],
};

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock("@/lib/pusher-server", () => ({
  getPusherServer: () => ({
    trigger: (...args: unknown[]) => mockTrigger(...args),
    authorizeChannel: (...args: unknown[]) => mockAuthorizeChannel(...args),
  }),
}));

function makeSelectChain() {
  const chain = {
    from: () => chain,
    where: () => chain,
    limit: () => Promise.resolve((mockState.selectQueue.shift() as unknown[]) ?? []),
    then: (resolve: (val: unknown) => void) =>
      Promise.resolve((mockState.selectQueue.shift() as unknown[]) ?? []).then(resolve),
  };
  return chain;
}

function makeUpdateChain(onSet?: (values: Record<string, unknown>) => void) {
  const chain = {
    set: (values: Record<string, unknown>) => {
      onSet?.(values);
      return chain;
    },
    where: () => chain,
    returning: () => Promise.resolve((mockState.updateQueue.shift() as unknown[]) ?? []),
    then: (resolve: (val: unknown) => void) =>
      Promise.resolve((mockState.updateQueue.shift() as unknown[]) ?? []).then(resolve),
  };
  return chain;
}

vi.mock("@/db", () => ({
  db: {
    select: () => makeSelectChain(),
    update: () =>
      makeUpdateChain((vals) => {
        if ("rating" in vals) mockState.updatedUsers.push(vals);
      }),
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        select: () => makeSelectChain(),
        update: () =>
          makeUpdateChain((vals) => {
            if ("rating" in vals) mockState.updatedUsers.push(vals);
          }),
        insert: () => ({
          values: (row: unknown) => {
            mockState.insertedMatches.push(row);
            return Promise.resolve();
          },
        }),
      };
      return fn(tx);
    },
  },
}));

import { POST as takebackPost } from "./route";
import { POST as assistPost } from "../assist/route";
import { POST as finishPost } from "../finish/route";
import { GET as previewGet } from "../preview/route";
import { POST as pusherAuthPost } from "@/app/api/pusher/auth/route";

const FEN_START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const FEN_AFTER_E4 = "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1";

const SAMPLE_ROOM = {
  id: 1,
  code: "ABC123",
  hostUserId: "host-1",
  hostName: "Alice",
  guestUserId: "guest-1",
  guestName: "Bob",
  hostColor: "white",
  timeControl: 300,
  increment: 0,
  currentFen: FEN_AFTER_E4,
  pgn: "1. e4",
  whiteTimeMs: 285_000,
  blackTimeMs: 300_000,
  status: "in_progress",
  result: null,
  resultReason: null,
  lastMoveAt: new Date(),
  hintsLimit: 2,
  takebackLimit: 2,
  hintReveal: "move",
  whiteHintsUsed: 0,
  blackHintsUsed: 0,
  whiteTakebacksUsed: 0,
  blackTakebacksUsed: 0,
  version: 1,
  prevFen: FEN_START,
  prevPgn: "",
  takebackRequestBy: null as string | null,
  takebackExpiresAt: null as Date | null,
  takebackCooldownUntil: null as Date | null,
  drawOfferBy: null as string | null,
  drawOfferAcceptedBy: null as string | null,
};

function jsonReq(url: string, body: unknown, method = "POST") {
  return new NextRequest(url, {
    method,
    headers: {
      "content-type": "application/json",
      ...(method !== "GET" ? { origin: "http://localhost" } : {}),
    },
    body: method === "GET" ? undefined : JSON.stringify(body),
  });
}

describe("Phase B Online Rooms & Security Routes", () => {
  beforeEach(() => {
    mockGetSession.mockReset();
    mockTrigger.mockReset();
    mockAuthorizeChannel.mockReset();
    mockState.selectQueue = [];
    mockState.updateQueue = [];
    mockState.insertedMatches = [];
    mockState.updatedUsers = [];
  });

  it("returns 409 conflict if version changed (concurrent move raced takeback accept)", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "guest-1", name: "Bob" } });
    mockState.selectQueue.push([
      {
        ...SAMPLE_ROOM,
        takebackRequestBy: "white",
        takebackExpiresAt: new Date(Date.now() + 10_000),
      },
    ]);
    // Simulate conditional UPDATE WHERE version = 1 matching 0 rows due to concurrent move
    mockState.updateQueue.push([]);

    const res = await takebackPost(
      jsonReq("http://localhost/api/rooms/ABC123/takeback", {
        action: "respond",
        accept: true,
      }),
      { params: Promise.resolve({ code: "ABC123" }) },
    );
    expect(res.status).toBe(409);
  });

  it("decrements hint counters only on active player turn and enforces limit", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "guest-1", name: "Bob" } }); // black to move
    mockState.selectQueue.push([SAMPLE_ROOM]);
    mockState.updateQueue.push([{ ...SAMPLE_ROOM, blackHintsUsed: 1 }]);

    const res = await assistPost(
      jsonReq("http://localhost/api/rooms/ABC123/assist", { type: "hint" }),
      { params: Promise.resolve({ code: "ABC123" }) },
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.used).toBe(1);
    expect(body.remaining).toBe(1);
    expect(mockTrigger).toHaveBeenCalledWith(
      "presence-room-ABC123",
      "assist-update",
      expect.objectContaining({ blackHintsUsed: 1, byColor: "black" }),
    );
  });

  it("skips Elo updates when hints/takebacks enabled while still recording null-rating matches", async () => {
    // Host (white) self-resigns
    mockGetSession.mockResolvedValue({ user: { id: "host-1", name: "Alice" } });
    mockState.selectQueue.push([SAMPLE_ROOM]);
    mockState.updateQueue.push([{ ...SAMPLE_ROOM, status: "completed", result: "black" }]);

    const res = await finishPost(
      jsonReq("http://localhost/api/rooms/ABC123/finish", {
        result: "black",
        reason: "resignation",
      }),
      { params: Promise.resolve({ code: "ABC123" }) },
    );

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.unrated).toBe(true);
    expect(data.whiteRatingBefore).toBeNull();
    expect(data.blackRatingAfter).toBeNull();
    expect(mockState.updatedUsers).toHaveLength(0);
    expect(mockState.insertedMatches).toHaveLength(2);
  });

  it("blocks non-participants from Pusher presence channel even while waiting", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "stranger-99", name: "Eve" } });
    mockState.selectQueue.push([
      { status: "waiting", hostUserId: "host-1", guestUserId: null },
    ]);

    const req = new NextRequest("http://localhost/api/pusher/auth", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "socket_id=123.456&channel_name=presence-room-ABC123",
    });

    const res = await pusherAuthPost(req);
    expect(res.status).toBe(403);
    expect(mockAuthorizeChannel).not.toHaveBeenCalled();
  });

  it("returns only safe preview metadata (no FEN, PGN, userIds, or emails)", async () => {
    mockGetSession.mockResolvedValue(null);
    mockState.selectQueue.push([
      {
        code: "ABC123",
        status: "waiting",
        hostName: "Alice",
        hostUserId: "host-1",
        guestUserId: null,
        hostColor: "white",
        timeControl: 300,
        increment: 2,
        hintsLimit: 2,
        takebackLimit: 1,
        hintReveal: "piece",
      },
    ]);

    const res = await previewGet(
      jsonReq("http://localhost/api/rooms/ABC123/preview", {}, "GET"),
      { params: Promise.resolve({ code: "ABC123" }) },
    );
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.viewerRole).toBe("visitor");
    expect(data.preview.isUnrated).toBe(true);
    expect(data.preview.hostUserId).toBeUndefined();
    expect(data.preview.currentFen).toBeUndefined();
    expect(data.preview.pgn).toBeUndefined();
  });
});
