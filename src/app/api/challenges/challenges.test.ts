import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockTrigger = vi.fn();
const mockPusherGet = vi.fn();

const mockState = {
  selectQueue: [] as unknown[],
  updateQueue: [] as unknown[],
  insertQueue: [] as unknown[],
  insertCalls: [] as unknown[],
  updateCalls: [] as unknown[],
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
    get: (...args: unknown[]) => mockPusherGet(...args),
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

function makeUpdateChain() {
  let setArg: unknown;
  const chain = {
    set: (arg: unknown) => {
      setArg = arg;
      mockState.updateCalls.push(arg);
      return chain;
    },
    where: () => chain,
    returning: () => Promise.resolve((mockState.updateQueue.shift() as unknown[]) ?? []),
    then: (resolve: (val: unknown) => void) =>
      Promise.resolve((mockState.updateQueue.shift() as unknown[]) ?? []).then(resolve),
  };
  void setArg;
  return chain;
}

function makeInsertChain() {
  return {
    values: (row: unknown) => {
      mockState.insertCalls.push(row);
      return {
        returning: () => Promise.resolve((mockState.insertQueue.shift() as unknown[]) ?? [row]),
      };
    },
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

import { GET as challengesGet, POST as challengesPost } from "./route";
import { POST as respondPost } from "./[id]/respond/route";
import { POST as cancelPost } from "./[id]/cancel/route";
import { POST as expirePost } from "./[id]/expire/route";
import { resetChallengeRateStoreForTests } from "@/lib/challenges-server";
import { resetFriendWriteRateStoreForTests, resetOnlineCacheForTests } from "@/lib/friends-server";

function makeReq(url: string, method = "GET", body?: unknown, origin = "http://localhost") {
  return new NextRequest(url, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(method !== "GET" ? { origin } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Challenges API Routes (P3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("PUSHER_APP_ID", "app-id");
    vi.stubEnv("PUSHER_KEY", "key");
    vi.stubEnv("PUSHER_SECRET", "secret");
    vi.stubEnv("PUSHER_CLUSTER", "ap2");
    mockState.selectQueue = [];
    mockState.updateQueue = [];
    mockState.insertQueue = [];
    mockState.insertCalls = [];
    mockState.updateCalls = [];
    resetChallengeRateStoreForTests();
    resetFriendWriteRateStoreForTests();
    resetOnlineCacheForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("GET /api/challenges enforces 401 and returns pending incoming/outgoing with serverNowMs", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect((await challengesGet(makeReq("http://localhost/api/challenges"))).status).toBe(401);

    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.updateQueue.push([]); // expireStaleChallenges
    const expiresAt = new Date(Date.now() + 60_000);
    const createdAt = new Date();
    mockState.selectQueue.push([
      {
        id: 11,
        fromUserId: "u2",
        toUserId: "u1",
        roomCode: "ABC234",
        roomCreatedByChallenge: true,
        status: "pending",
        createdAt,
        expiresAt,
      },
    ]);
    mockState.selectQueue.push([
      { id: "u1", name: "Alice", image: null, rating: 1200 },
      { id: "u2", name: "Bob", image: null, rating: 1350 },
    ]);
    mockState.selectQueue.push([
      { code: "ABC234", timeControl: 300, increment: 0, hintsLimit: 0, takebackLimit: 0 },
    ]);

    const res = await challengesGet(makeReq("http://localhost/api/challenges"));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(typeof data.serverNowMs).toBe("number");
    expect(data.incoming).toHaveLength(1);
    expect(data.incoming[0]).toMatchObject({
      id: 11,
      fromName: "Bob",
      roomCode: "ABC234",
      timeLabel: "5 min + 0s",
      isUnrated: false,
    });
    expect(data.outgoing).toEqual([]);
  });

  it("POST /api/challenges enforces 401, 403 CSRF, 400 strict zod, 404 non-friend, and 429 rate limit", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (await challengesPost(makeReq("http://localhost/api/challenges", "POST", {}))).status,
    ).toBe(401);

    expect(
      (
        await challengesPost(
          makeReq("http://localhost/api/challenges", "POST", {}, "https://evil.example.com"),
        )
      ).status,
    ).toBe(403);

    mockGetSession.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
    // Extra unknown field rejected by strictObject
    const badBody = await challengesPost(
      makeReq("http://localhost/api/challenges", "POST", {
        toUserId: "u2",
        roomCode: "ABC234",
        extra: true,
      }),
    );
    expect(badBody.status).toBe(400);

    // Non-friend -> 404
    mockState.selectQueue.push([]);
    const nonFriend = await challengesPost(
      makeReq("http://localhost/api/challenges", "POST", {
        toUserId: "u2",
        roomCode: "ABC234",
      }),
    );
    expect(nonFriend.status).toBe(404);

    // Rate limit after 20 requests
    for (let i = 0; i < 19; i++) {
      mockState.selectQueue.push([]);
      await challengesPost(
        makeReq("http://localhost/api/challenges", "POST", {
          toUserId: "u2",
          roomCode: "ABC234",
        }),
      );
    }
    const limited = await challengesPost(
      makeReq("http://localhost/api/challenges", "POST", {
        toUserId: "u2",
        roomCode: "ABC234",
      }),
    );
    expect(limited.status).toBe(429);
  });

  it("POST /api/challenges returns delivery: offline with zero DB writes when friend is offline", async () => {
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.selectQueue.push([{ id: 1, status: "accepted" }]); // friendship
    mockPusherGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ occupied: false }),
    });

    const res = await challengesPost(
      makeReq("http://localhost/api/challenges", "POST", {
        toUserId: "u2",
        timeControl: 300,
        increment: 0,
        hostColor: "white",
      }),
    );

    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toMatchObject({
      challenge: null,
      delivery: "offline",
    });
    expect(mockState.insertCalls).toHaveLength(0);
    expect(mockTrigger).not.toHaveBeenCalled();
  });

  it("POST /api/challenges rejects duplicate pending challenge with 409 and creates room + challenge when online", async () => {
    // Duplicate pending -> 409
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.selectQueue.push([{ id: 1, status: "accepted" }]); // friendship
    mockPusherGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ occupied: true }),
    });
    mockState.updateQueue.push([]); // cleanupStaleWaitingRooms
    mockState.updateQueue.push([]); // expireStaleChallenges
    mockState.selectQueue.push([{ id: 99 }]); // existingPending

    const dupRes = await challengesPost(
      makeReq("http://localhost/api/challenges", "POST", {
        toUserId: "u2",
        timeControl: 300,
        increment: 0,
        hostColor: "white",
      }),
    );
    expect(dupRes.status).toBe(409);

    // Happy path: online friend, new room + challenge
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.selectQueue.push([{ id: 1, status: "accepted" }]); // friendship
    mockPusherGet.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ occupied: true }),
    });
    mockState.updateQueue.push([]); // cleanupStaleWaitingRooms
    mockState.updateQueue.push([]); // expireStaleChallenges
    mockState.selectQueue.push([]); // existingPending (none)
    mockState.selectQueue.push([]); // createRoom code uniqueness check
    const createdRoom = {
      id: 50,
      code: "XYZ789",
      hostUserId: "u1",
      hostName: "Alice",
      hostColor: "white",
      timeControl: 300,
      increment: 0,
      hintsLimit: 0,
      takebackLimit: 0,
      hintReveal: "move",
      status: "waiting",
    };
    const createdChallenge = {
      id: 77,
      fromUserId: "u1",
      toUserId: "u2",
      roomCode: "XYZ789",
      roomCreatedByChallenge: true,
      status: "pending",
      createdAt: new Date(),
      expiresAt: new Date(Date.now() + 120_000),
    };
    mockState.insertQueue.push([createdRoom], [createdChallenge]);

    const okRes = await challengesPost(
      makeReq("http://localhost/api/challenges", "POST", {
        toUserId: "u2",
        timeControl: 300,
        increment: 0,
        hostColor: "white",
      }),
    );

    expect(okRes.status).toBe(201);
    const data = await okRes.json();
    expect(data.delivery).toBe("delivered");
    expect(data.room.code).toBe("XYZ789");
    expect(mockTrigger).toHaveBeenCalledWith(
      "private-user-u2",
      "challenge-received",
      expect.objectContaining({ challengeId: 77, roomCode: "XYZ789" }),
    );
  });

  it("POST /api/challenges/[id]/respond handles accept, double-accept 409, decline closing room, and sender 403", async () => {
    const ctx = { params: Promise.resolve({ id: "77" }) };

    // Sender cannot respond (403)
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.updateQueue.push([]);
    mockState.selectQueue.push([
      { id: 77, fromUserId: "u1", toUserId: "u2", status: "pending", expiresAt: new Date(Date.now() + 60_000) },
    ]);
    const senderRes = await respondPost(
      makeReq("http://localhost/api/challenges/77/respond", "POST", { accept: true }),
      ctx,
    );
    expect(senderRes.status).toBe(403);

    // Recipient accepts (first wins)
    mockGetSession.mockResolvedValueOnce({ user: { id: "u2", name: "Bob" } });
    mockState.updateQueue.push([
      { id: 77, fromUserId: "u1", toUserId: "u2", roomCode: "XYZ789", roomCreatedByChallenge: true, status: "accepted" },
    ]);
    const acceptRes = await respondPost(
      makeReq("http://localhost/api/challenges/77/respond", "POST", { accept: true }),
      ctx,
    );
    expect(acceptRes.status).toBe(200);
    await expect(acceptRes.json()).resolves.toMatchObject({ status: "accepted", roomCode: "XYZ789" });

    // Second simultaneous accept -> 409
    mockGetSession.mockResolvedValueOnce({ user: { id: "u2", name: "Bob" } });
    mockState.updateQueue.push([]);
    mockState.selectQueue.push([
      { id: 77, fromUserId: "u1", toUserId: "u2", status: "accepted", expiresAt: new Date(Date.now() + 60_000) },
    ]);
    const secondAccept = await respondPost(
      makeReq("http://localhost/api/challenges/77/respond", "POST", { accept: true }),
      ctx,
    );
    expect(secondAccept.status).toBe(409);

    // Decline closes room when roomCreatedByChallenge is true
    mockGetSession.mockResolvedValueOnce({ user: { id: "u2", name: "Bob" } });
    mockState.updateQueue.push([
      { id: 78, fromUserId: "u1", toUserId: "u2", roomCode: "DEC123", roomCreatedByChallenge: true, status: "declined" },
    ]);
    mockState.updateQueue.push([]); // closeChallengeRoom
    const declineRes = await respondPost(
      makeReq("http://localhost/api/challenges/78/respond", "POST", { accept: false }),
      { params: Promise.resolve({ id: "78" }) },
    );
    expect(declineRes.status).toBe(200);
    expect(mockState.updateCalls).toContainEqual({
      status: "abandoned",
      resultReason: "challenge_declined",
    });

    // Accept after expiry -> 409
    mockGetSession.mockResolvedValueOnce({ user: { id: "u2", name: "Bob" } });
    mockState.updateQueue.push([]);
    mockState.selectQueue.push([
      {
        id: 79,
        fromUserId: "u1",
        toUserId: "u2",
        roomCode: "EXP123",
        roomCreatedByChallenge: true,
        status: "pending",
        expiresAt: new Date(Date.now() - 5_000),
      },
    ]);
    mockState.updateQueue.push([], []); // lazy expire + closeChallengeRoom
    const expiredAccept = await respondPost(
      makeReq("http://localhost/api/challenges/79/respond", "POST", { accept: true }),
      { params: Promise.resolve({ id: "79" }) },
    );
    expect(expiredAccept.status).toBe(409);
  });

  it("POST /api/challenges/[id]/cancel & /expire enforce roles, close rooms, and are idempotent", async () => {
    const ctx = { params: Promise.resolve({ id: "80" }) };

    // Recipient cannot cancel (403)
    mockGetSession.mockResolvedValueOnce({ user: { id: "u2", name: "Bob" } });
    mockState.updateQueue.push([]);
    mockState.selectQueue.push([
      { id: 80, fromUserId: "u1", toUserId: "u2", status: "pending", expiresAt: new Date(Date.now() + 60_000) },
    ]);
    expect(
      (await cancelPost(makeReq("http://localhost/api/challenges/80/cancel", "POST"), ctx)).status,
    ).toBe(403);

    // Sender cancels -> closes room
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.updateQueue.push([
      { id: 80, fromUserId: "u1", toUserId: "u2", roomCode: "CAN123", roomCreatedByChallenge: true, status: "cancelled" },
    ]);
    mockState.updateQueue.push([]); // closeChallengeRoom
    const cancelRes = await cancelPost(
      makeReq("http://localhost/api/challenges/80/cancel", "POST"),
      ctx,
    );
    expect(cancelRes.status).toBe(200);
    expect(mockState.updateCalls).toContainEqual({
      status: "abandoned",
      resultReason: "challenge_cancelled",
    });

    // Expire before deadline -> 409
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.updateQueue.push([]);
    mockState.selectQueue.push([
      { id: 81, fromUserId: "u1", toUserId: "u2", status: "pending", expiresAt: new Date(Date.now() + 60_000) },
    ]);
    expect(
      (
        await expirePost(makeReq("http://localhost/api/challenges/81/expire", "POST"), {
          params: Promise.resolve({ id: "81" }),
        })
      ).status,
    ).toBe(409);

    // Expire after deadline -> 200 and closes room
    mockGetSession.mockResolvedValueOnce({ user: { id: "u2", name: "Bob" } });
    mockState.updateQueue.push([
      { id: 81, fromUserId: "u1", toUserId: "u2", roomCode: "EXP999", roomCreatedByChallenge: true, status: "expired" },
    ]);
    mockState.updateQueue.push([]); // closeChallengeRoom
    const expireRes = await expirePost(
      makeReq("http://localhost/api/challenges/81/expire", "POST"),
      { params: Promise.resolve({ id: "81" }) },
    );
    expect(expireRes.status).toBe(200);
    expect(mockState.updateCalls).toContainEqual({
      status: "abandoned",
      resultReason: "challenge_expired",
    });
  });
});
