import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockTrigger = vi.fn();
const mockSendEmail = vi.fn();

const mockState = {
  selectQueue: [] as unknown[],
  updateQueue: [] as unknown[],
  insertQueue: [] as unknown[],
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
  }),
}));

vi.mock("@/lib/email", () => ({
  isValidEmail: (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim()),
  buildFriendInviteEmailHtml: () => "<p>Invite</p>",
  sendEmail: (...args: unknown[]) => mockSendEmail(...args),
}));

function makeSelectChain() {
  const chain = {
    from: () => chain,
    where: () => chain,
    orderBy: () => Promise.resolve((mockState.selectQueue.shift() as unknown[]) ?? []),
    limit: () => Promise.resolve((mockState.selectQueue.shift() as unknown[]) ?? []),
    then: (resolve: (val: unknown) => void) =>
      Promise.resolve((mockState.selectQueue.shift() as unknown[]) ?? []).then(resolve),
  };
  return chain;
}

function makeUpdateChain() {
  const chain = {
    set: () => chain,
    where: () => chain,
    returning: () => Promise.resolve((mockState.updateQueue.shift() as unknown[]) ?? []),
    then: (resolve: (val: unknown) => void) =>
      Promise.resolve((mockState.updateQueue.shift() as unknown[]) ?? []).then(resolve),
  };
  return chain;
}

function makeInsertChain() {
  return {
    values: (row: unknown) => ({
      returning: () => Promise.resolve((mockState.insertQueue.shift() as unknown[]) ?? [{ id: 1, ...((row as object) ?? {}), createdAt: new Date() }]),
      then: (resolve: (val: unknown) => void) => Promise.resolve().then(resolve),
    }),
  };
}

vi.mock("@/db", () => ({
  db: {
    select: () => makeSelectChain(),
    update: () => makeUpdateChain(),
    insert: () => makeInsertChain(),
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        select: () => makeSelectChain(),
        update: () => makeUpdateChain(),
        insert: () => makeInsertChain(),
      };
      return fn(tx);
    },
  },
}));

import { GET as roomGet } from "./rooms/[code]/route";
import { POST as movePost } from "./rooms/[code]/move/route";
import { POST as eventPost } from "./rooms/[code]/event/route";
import { POST as finishPost } from "./rooms/[code]/finish/route";
import { POST as abandonPost } from "./rooms/[code]/abandon/route";
import { POST as assistPost } from "./rooms/[code]/assist/route";
import { POST as takebackPost } from "./rooms/[code]/takeback/route";
import { POST as invitePost } from "./rooms/[code]/invite/route";
import { POST as joinPost } from "./rooms/[code]/join/route";
import { POST as roomsPost } from "./rooms/route";
import { POST as matchesPost } from "./matches/route";
import { PATCH as profilePatch } from "./user/profile/route";
import { GET as matchGet } from "./matches/[id]/route";
import { resetLimitsForTests } from "@/lib/limits";

const FEN_START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

function makeRoom(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    code: "ABC234",
    hostUserId: "host-1",
    hostName: "Alice",
    guestUserId: "guest-1",
    guestName: "Bob",
    hostColor: "white",
    timeControl: 0,
    increment: 0,
    currentFen: FEN_START,
    pgn: "",
    whiteTimeMs: null,
    blackTimeMs: null,
    status: "in_progress",
    result: null,
    resultReason: null,
    lastMoveAt: new Date(Date.now() - 5 * 60_000),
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
    takebackRequestBy: null,
    takebackExpiresAt: null,
    takebackCooldownUntil: null,
    drawOfferBy: null,
    drawOfferAcceptedBy: null,
    createdAt: new Date(),
    ...overrides,
  };
}

function makeReq(url: string, method: string, body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(method !== "GET" ? { origin: "http://localhost" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

interface RoomMatrixEntry {
  name: string;
  call: () => Promise<Response>;
  wrongStatus: string;
  validRoomOverrides?: Record<string, unknown>;
  setupValid?: () => void;
}

const roomCtx = { params: Promise.resolve({ code: "ABC234" }) };

const ROOM_MATRIX: RoomMatrixEntry[] = [
  {
    name: "GET /api/rooms/[code]",
    call: () => roomGet(makeReq("http://localhost/api/rooms/ABC234", "GET"), roomCtx),
    wrongStatus: "in_progress", // GET allows any participant regardless of status; skip wrongStatus check below
  },
  {
    name: "POST /api/rooms/[code]/move",
    call: () =>
      movePost(
        makeReq("http://localhost/api/rooms/ABC234/move", "POST", { from: "e2", to: "e4" }),
        roomCtx,
      ),
    wrongStatus: "waiting",
    setupValid: () => {
      mockState.updateQueue.push([{ currentFen: FEN_START, version: 2 }]);
    },
  },
  {
    name: "POST /api/rooms/[code]/event",
    call: () =>
      eventPost(
        makeReq("http://localhost/api/rooms/ABC234/event", "POST", { type: "draw-offer" }),
        roomCtx,
      ),
    wrongStatus: "waiting",
    setupValid: () => {
      mockState.updateQueue.push([{ id: 1 }]);
    },
  },
  {
    name: "POST /api/rooms/[code]/finish",
    call: () =>
      finishPost(
        makeReq("http://localhost/api/rooms/ABC234/finish", "POST", {
          result: "black",
          reason: "resignation",
        }),
        roomCtx,
      ),
    wrongStatus: "waiting",
    setupValid: () => {
      mockState.updateQueue.push([makeRoom({ status: "completed", result: "black", hintsLimit: 2 })]);
      mockState.selectQueue.push([
        { id: "host-1", rating: 1200 },
        { id: "guest-1", rating: 1200 },
      ]);
    },
  },
  {
    name: "POST /api/rooms/[code]/abandon",
    call: () => abandonPost(makeReq("http://localhost/api/rooms/ABC234/abandon", "POST"), roomCtx),
    wrongStatus: "waiting",
    validRoomOverrides: {
      // Guest claims abandon when it is White's (host's) turn and > 3 min elapsed
      lastMoveAt: new Date(Date.now() - 4 * 60_000),
    },
    setupValid: () => {
      mockGetSession.mockReset();
      mockGetSession.mockResolvedValueOnce({ user: { id: "guest-1", name: "Bob", email: "b@e.com" } });
      mockState.updateQueue.push([{ id: 1 }]);
    },
  },
  {
    name: "POST /api/rooms/[code]/assist",
    call: () =>
      assistPost(
        makeReq("http://localhost/api/rooms/ABC234/assist", "POST", { type: "hint" }),
        roomCtx,
      ),
    wrongStatus: "waiting",
    setupValid: () => {
      mockState.updateQueue.push([{ whiteHintsUsed: 1, blackHintsUsed: 0, hintsLimit: 2, hintReveal: "move" }]);
    },
  },
  {
    name: "POST /api/rooms/[code]/takeback",
    call: () =>
      takebackPost(
        makeReq("http://localhost/api/rooms/ABC234/takeback", "POST", { action: "request" }),
        roomCtx,
      ),
    wrongStatus: "waiting",
    validRoomOverrides: {
      pgn: "1. e4",
      currentFen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
    },
    setupValid: () => {
      // Host (white) just moved so turn is black -> white can request takeback
      mockState.updateQueue.push([{ id: 1 }]);
    },
  },
  {
    name: "POST /api/rooms/[code]/invite",
    call: () =>
      invitePost(
        makeReq("http://localhost/api/rooms/ABC234/invite", "POST", { email: "friend@example.com" }),
        roomCtx,
      ),
    wrongStatus: "completed",
    validRoomOverrides: { status: "waiting", guestUserId: null },
    setupValid: () => {
      mockSendEmail.mockResolvedValue({ messageId: "msg-1" });
    },
  },
  {
    name: "POST /api/rooms/[code]/join",
    call: () => joinPost(makeReq("http://localhost/api/rooms/ABC234/join", "POST"), roomCtx),
    wrongStatus: "completed",
    validRoomOverrides: { status: "waiting", guestUserId: null },
    setupValid: () => {
      mockGetSession.mockReset();
      mockGetSession.mockResolvedValueOnce({ user: { id: "guest-2", name: "Carol", email: "c@e.com" } });
      mockState.updateQueue.push([makeRoom({ status: "in_progress", guestUserId: "guest-2" })]);
    },
  },
];

describe("Authorization Matrix (H3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLimitsForTests();
    mockState.selectQueue = [];
    mockState.updateQueue = [];
    mockState.insertQueue = [];
  });

  describe.each(ROOM_MATRIX)("$name", (entry) => {
    it("returns 401 when signed out", async () => {
      mockGetSession.mockResolvedValueOnce(null);
      const res = await entry.call();
      expect(res.status).toBe(401);
    });

    it("returns 404 when room does not exist", async () => {
      mockGetSession.mockResolvedValueOnce({
        user: { id: "host-1", name: "Alice", email: "a@e.com" },
      });
      mockState.selectQueue.push([]);
      const res = await entry.call();
      expect(res.status).toBe(404);
    });

    if (entry.name !== "POST /api/rooms/[code]/join") {
      it("returns 403 for signed-in non-participant", async () => {
        mockGetSession.mockResolvedValueOnce({
          user: { id: "outsider-1", name: "Eve", email: "e@e.com" },
        });
        mockState.selectQueue.push([makeRoom(entry.validRoomOverrides)]);
        const res = await entry.call();
        expect(res.status).toBe(403);
      });
    }

    if (entry.name !== "GET /api/rooms/[code]") {
      it(`returns 409 when room status is ${entry.wrongStatus}`, async () => {
        mockGetSession.mockResolvedValueOnce({
          user: { id: entry.name === "POST /api/rooms/[code]/join" ? "outsider-1" : "host-1", name: "Alice", email: "a@e.com" },
        });
        mockState.selectQueue.push([makeRoom({ status: entry.wrongStatus })]);
        const res = await entry.call();
        expect(res.status).toBe(409);
      });
    }

    it("returns 200 for valid authorized request", async () => {
      mockGetSession.mockResolvedValueOnce({
        user: { id: "host-1", name: "Alice", email: "a@e.com" },
      });
      mockState.selectQueue.push([makeRoom(entry.validRoomOverrides)]);
      entry.setupValid?.();
      const res = await entry.call();
      expect(res.status).toBe(200);
    });
  });

  it("enforces 401 and happy-path 200/201 on rooms POST, matches POST, profile PATCH, and matches/[id] GET", async () => {
    // rooms POST
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (await roomsPost(makeReq("http://localhost/api/rooms", "POST", {}))).status,
    ).toBe(401);
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.selectQueue.push([{ count: 0 }], []); // waiting count + unique code check
    expect(
      (await roomsPost(makeReq("http://localhost/api/rooms", "POST", { timeControl: 300, increment: 0, hostColor: "white" }))).status,
    ).toBe(201);

    // matches POST
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (await matchesPost(makeReq("http://localhost/api/matches", "POST", {}))).status,
    ).toBe(401);
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    expect(
      (
        await matchesPost(
          makeReq("http://localhost/api/matches", "POST", {
            opponentType: "local",
            playerColor: "white",
            result: "win",
          }),
        )
      ).status,
    ).toBe(201);

    // profile PATCH
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (await profilePatch(makeReq("http://localhost/api/user/profile", "PATCH", { name: "Alice" }))).status,
    ).toBe(401);
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.updateQueue.push([{ id: "u1", name: "Alice Updated", email: "a@e.com", emailVerified: true, image: null, rating: 1200 }]);
    expect(
      (await profilePatch(makeReq("http://localhost/api/user/profile", "PATCH", { name: "Alice Updated" }))).status,
    ).toBe(200);

    // matches/[id] GET
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (await matchGet(makeReq("http://localhost/api/matches/5", "GET"), { params: Promise.resolve({ id: "5" }) })).status,
    ).toBe(401);
    mockGetSession.mockResolvedValueOnce({ user: { id: "other" } });
    mockState.selectQueue.push([]);
    expect(
      (await matchGet(makeReq("http://localhost/api/matches/5", "GET"), { params: Promise.resolve({ id: "5" }) })).status,
    ).toBe(404);
  });
});
