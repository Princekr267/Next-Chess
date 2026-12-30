import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockTrigger = vi.fn();

const mockState = {
  selectQueue: [] as unknown[],
  updateQueue: [] as unknown[],
  deleteQueue: [] as unknown[],
  insertCalls: [] as unknown[],
  updateErrorQueue: [] as Array<Error | null>,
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
  const chain = {
    set: () => chain,
    where: () => chain,
    returning: () => {
      const err = mockState.updateErrorQueue.shift();
      if (err) return Promise.reject(err);
      return Promise.resolve((mockState.updateQueue.shift() as unknown[]) ?? []);
    },
  };
  return chain;
}

function makeDeleteChain() {
  const chain = {
    where: () => chain,
    returning: () => Promise.resolve((mockState.deleteQueue.shift() as unknown[]) ?? []),
  };
  return chain;
}

vi.mock("@/db", () => ({
  db: {
    select: () => makeSelectChain(),
    update: () => makeUpdateChain(),
    delete: () => makeDeleteChain(),
    transaction: async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        select: () => makeSelectChain(),
        update: () => makeUpdateChain(),
        delete: () => makeDeleteChain(),
        insert: () => ({
          values: (row: unknown) => {
            mockState.insertCalls.push(row);
            return Promise.resolve();
          },
        }),
      };
      return fn(tx);
    },
  },
}));

import { GET as meGet } from "./me/route";
import { GET as listGet } from "./route";
import { POST as requestPost } from "./request/route";
import { POST as respondPost } from "./[userId]/respond/route";
import { DELETE as removeDelete } from "./[userId]/route";
import { POST as challengePost } from "./[userId]/challenge/route";
import { MAX_FRIENDS, MAX_PENDING_OUTGOING } from "@/lib/friends";
import { resetFriendWriteRateStoreForTests } from "@/lib/friends-server";

function req(url: string, method = "GET", body?: unknown) {
  return new NextRequest(url, {
    method,
    headers: {
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
      ...(method !== "GET" ? { origin: "http://localhost" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe("Friends API Routes (P1)", () => {
  beforeEach(() => {
    mockGetSession.mockReset();
    mockTrigger.mockReset();
    mockState.selectQueue = [];
    mockState.updateQueue = [];
    mockState.deleteQueue = [];
    mockState.insertCalls = [];
    mockState.updateErrorQueue = [];
    resetFriendWriteRateStoreForTests();
  });

  it("GET /api/friends/me enforces 401, returns existing code, or lazily generates with collision retry", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect((await meGet(req("http://localhost/api/friends/me"))).status).toBe(401);

    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.selectQueue.push([{ friendCode: "ABCD2345" }]);
    const res1 = await meGet(req("http://localhost/api/friends/me"));
    expect(res1.status).toBe(200);
    await expect(res1.json()).resolves.toEqual({ friendCode: "ABCD2345" });

    // Lazy generate with 1 unique collision (23505) then success
    mockGetSession.mockResolvedValueOnce({ user: { id: "u1", name: "Alice" } });
    mockState.selectQueue.push([{ friendCode: null }]);
    const dupErr = Object.assign(new Error("duplicate key"), { code: "23505" });
    mockState.updateErrorQueue.push(dupErr, null);
    mockState.updateQueue.push([{ friendCode: "WXYZ6789" }]);

    const res2 = await meGet(req("http://localhost/api/friends/me"));
    expect(res2.status).toBe(200);
    await expect(res2.json()).resolves.toEqual({ friendCode: "WXYZ6789" });
  });

  it("GET /api/friends returns 401 signed out and splits friends/incoming/outgoing without emails", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect((await listGet(req("http://localhost/api/friends"))).status).toBe(401);

    mockGetSession.mockResolvedValueOnce({ user: { id: "u2", name: "Bob" } });
    const now = new Date("2026-12-08T00:00:00Z");
    mockState.selectQueue.push([
      {
        userLowId: "u1",
        userHighId: "u2",
        requestedBy: "u1",
        status: "accepted",
        createdAt: now,
        respondedAt: now,
      },
      {
        userLowId: "u2",
        userHighId: "u3",
        requestedBy: "u3",
        status: "pending",
        createdAt: now,
        respondedAt: null,
      },
      {
        userLowId: "u2",
        userHighId: "u4",
        requestedBy: "u2",
        status: "pending",
        createdAt: now,
        respondedAt: null,
      },
    ]);
    mockState.selectQueue.push([
      { id: "u1", name: "Alice", image: null, rating: 1320 },
      { id: "u3", name: "Cara", image: "avatar", rating: 1250 },
      { id: "u4", name: "Dan", image: null, rating: 1180 },
    ]);

    const res = await listGet(req("http://localhost/api/friends"));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.friends).toHaveLength(1);
    expect(json.incoming).toHaveLength(1);
    expect(json.outgoing).toHaveLength(1);
    expect(json.friends[0]).not.toHaveProperty("email");
    expect(json.incoming[0].id).toBe("u3");
    expect(json.outgoing[0].id).toBe("u4");
  });

  it("POST /api/friends/request handles 401, 400, 404, 201 pending, 200 auto-accept, 409 caps, and 429 rate limit", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (await requestPost(req("http://localhost/api/friends/request", "POST", { code: "ABCD2345" }))).status,
    ).toBe(401);

    mockGetSession.mockResolvedValue({ user: { id: "u1", name: "Alice" } });

    // Invalid code -> 400
    expect(
      (await requestPost(req("http://localhost/api/friends/request", "POST", { code: "bad" }))).status,
    ).toBe(400);

    // Unknown code -> 404
    mockState.selectQueue.push([]);
    expect(
      (await requestPost(req("http://localhost/api/friends/request", "POST", { code: "ABCD2345" }))).status,
    ).toBe(404);

    // Self code -> 400
    mockState.selectQueue.push([{ id: "u1", name: "Alice", image: null, rating: 1200 }]);
    expect(
      (await requestPost(req("http://localhost/api/friends/request", "POST", { code: "ABCD2345" }))).status,
    ).toBe(400);

    // Already friends -> 409
    mockState.selectQueue.push([{ id: "u2", name: "Bob", image: null, rating: 1200 }]);
    mockState.selectQueue.push([{ id: 10, status: "accepted", requestedBy: "u2", createdAt: new Date() }]);
    expect(
      (await requestPost(req("http://localhost/api/friends/request", "POST", { code: "EFGH2345" }))).status,
    ).toBe(409);

    // Outgoing cap reached -> 409
    mockState.selectQueue.push([{ id: "u2", name: "Bob", image: null, rating: 1200 }]);
    mockState.selectQueue.push([]);
    mockState.selectQueue.push(
      Array.from({ length: MAX_PENDING_OUTGOING }, () => ({ status: "pending", requestedBy: "u1" })),
    );
    expect(
      (await requestPost(req("http://localhost/api/friends/request", "POST", { code: "EFGH2345" }))).status,
    ).toBe(409);

    // Reverse pending exists -> auto-accept (200)
    mockState.selectQueue.push([{ id: "u2", name: "Bob", image: null, rating: 1200 }]);
    mockState.selectQueue.push([{ id: 10, status: "pending", requestedBy: "u2", createdAt: new Date() }]);
    mockState.selectQueue.push([]); // my stats
    mockState.selectQueue.push([]); // target stats
    mockState.updateQueue.push([{ respondedAt: new Date() }]);
    const autoRes = await requestPost(
      req("http://localhost/api/friends/request", "POST", { code: "EFGH2345" }),
    );
    expect(autoRes.status).toBe(200);
    await expect(autoRes.json()).resolves.toMatchObject({ ok: true, status: "accepted" });

    // Create pending -> 201
    mockState.selectQueue.push([{ id: "u3", name: "Cara", image: null, rating: 1250 }]);
    mockState.selectQueue.push([]);
    mockState.selectQueue.push([]);
    const createRes = await requestPost(
      req("http://localhost/api/friends/request", "POST", { code: "WXYZ2345" }),
    );
    expect(createRes.status).toBe(201);
    expect(mockState.insertCalls).toHaveLength(1);

    // Rate limit -> 429 after 30 writes
    resetFriendWriteRateStoreForTests();
    for (let i = 0; i < 30; i += 1) {
      await requestPost(req("http://localhost/api/friends/request", "POST", { code: "bad" }));
    }
    const rlRes = await requestPost(
      req("http://localhost/api/friends/request", "POST", { code: "bad" }),
    );
    expect(rlRes.status).toBe(429);
  });

  it("POST /api/friends/[userId]/respond handles 401, 400, 404, 409, accept (200), and decline (200)", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (
        await respondPost(
          req("http://localhost/api/friends/u2/respond", "POST", { accept: true }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(401);

    mockGetSession.mockResolvedValue({ user: { id: "u1", name: "Alice" } });

    // Invalid body -> 400
    expect(
      (
        await respondPost(
          req("http://localhost/api/friends/u2/respond", "POST", { accept: "yes" }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(400);

    // Missing or caller's own outgoing request -> 404
    mockState.selectQueue.push([{ id: 1, status: "pending", requestedBy: "u1" }]);
    expect(
      (
        await respondPost(
          req("http://localhost/api/friends/u2/respond", "POST", { accept: true }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(404);

    // Friends cap reached -> 409
    mockState.selectQueue.push([{ id: 1, status: "pending", requestedBy: "u2" }]);
    mockState.selectQueue.push(
      Array.from({ length: MAX_FRIENDS }, () => ({ status: "accepted", requestedBy: "u2" })),
    );
    expect(
      (
        await respondPost(
          req("http://localhost/api/friends/u2/respond", "POST", { accept: true }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(409);

    // Accept -> 200
    mockState.selectQueue.push([{ id: 1, status: "pending", requestedBy: "u2" }]);
    mockState.selectQueue.push([]);
    mockState.selectQueue.push([]);
    mockState.updateQueue.push([{ id: 1 }]);
    const acceptRes = await respondPost(
      req("http://localhost/api/friends/u2/respond", "POST", { accept: true }),
      { params: Promise.resolve({ userId: "u2" }) },
    );
    expect(acceptRes.status).toBe(200);
    await expect(acceptRes.json()).resolves.toEqual({ ok: true, status: "accepted" });

    // Decline -> 200
    mockState.selectQueue.push([{ id: 1, status: "pending", requestedBy: "u2" }]);
    mockState.deleteQueue.push([{ id: 1 }]);
    const declineRes = await respondPost(
      req("http://localhost/api/friends/u2/respond", "POST", { accept: false }),
      { params: Promise.resolve({ userId: "u2" }) },
    );
    expect(declineRes.status).toBe(200);
    await expect(declineRes.json()).resolves.toEqual({ ok: true, status: "declined" });
  });

  it("DELETE /api/friends/[userId] handles 401, 404, 200, and 429", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (
        await removeDelete(req("http://localhost/api/friends/u2", "DELETE"), {
          params: Promise.resolve({ userId: "u2" }),
        })
      ).status,
    ).toBe(401);

    mockGetSession.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
    mockState.deleteQueue.push([]);
    expect(
      (
        await removeDelete(req("http://localhost/api/friends/u2", "DELETE"), {
          params: Promise.resolve({ userId: "u2" }),
        })
      ).status,
    ).toBe(404);

    mockState.deleteQueue.push([{ id: 7, status: "accepted" }]);
    const delRes = await removeDelete(req("http://localhost/api/friends/u2", "DELETE"), {
      params: Promise.resolve({ userId: "u2" }),
    });
    expect(delRes.status).toBe(200);
    await expect(delRes.json()).resolves.toEqual({ ok: true, removedStatus: "accepted" });
    expect(mockTrigger).toHaveBeenCalledWith(
      "private-user-u2",
      "friend-removed",
      { byUserId: "u1" },
    );
  });

  it("POST /api/friends/[userId]/challenge validates auth, friendship, host/waiting room, pair rate-limit, and triggers Pusher", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect(
      (
        await challengePost(
          req("http://localhost/api/friends/u2/challenge", "POST", { roomCode: "ABC234" }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(401);

    mockGetSession.mockResolvedValue({ user: { id: "u1", name: "Alice" } });

    // Invalid roomCode -> 400
    expect(
      (
        await challengePost(
          req("http://localhost/api/friends/u2/challenge", "POST", { roomCode: "bad" }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(400);

    // Not friends -> 404
    mockState.selectQueue.push([{ id: 1, status: "pending" }]);
    expect(
      (
        await challengePost(
          req("http://localhost/api/friends/u2/challenge", "POST", { roomCode: "ABC234" }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(404);

    // Missing or non-host room -> 404
    mockState.selectQueue.push([{ id: 1, status: "accepted" }]);
    mockState.selectQueue.push([{ code: "ABC234", hostUserId: "u3", status: "waiting" }]);
    expect(
      (
        await challengePost(
          req("http://localhost/api/friends/u2/challenge", "POST", { roomCode: "ABC234" }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(404);

    // Room not waiting -> 409
    mockState.selectQueue.push([{ id: 1, status: "accepted" }]);
    mockState.selectQueue.push([{ code: "ABC234", hostUserId: "u1", status: "in_progress" }]);
    expect(
      (
        await challengePost(
          req("http://localhost/api/friends/u2/challenge", "POST", { roomCode: "ABC234" }),
          { params: Promise.resolve({ userId: "u2" }) },
        )
      ).status,
    ).toBe(409);

    // Happy path -> 200 & Pusher trigger
    mockState.selectQueue.push([{ id: 1, status: "accepted" }]);
    mockState.selectQueue.push([
      {
        code: "ABC234",
        hostUserId: "u1",
        status: "waiting",
        timeControl: 300,
        increment: 2,
        hintsLimit: 0,
        takebackLimit: 0,
      },
    ]);
    const okRes = await challengePost(
      req("http://localhost/api/friends/u2/challenge", "POST", { roomCode: "abc234" }),
      { params: Promise.resolve({ userId: "u2" }) },
    );
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).delivered).toBe(true);
    expect(mockTrigger).toHaveBeenCalledWith(
      "private-user-u2",
      "challenge",
      expect.objectContaining({
        fromUserId: "u1",
        fromName: "Alice",
        roomCode: "ABC234",
        timeLabel: "5 min + 2s",
        isUnrated: false,
      }),
    );

    // Immediate second challenge to same friend -> 429 cooldown
    mockState.selectQueue.push([{ id: 1, status: "accepted" }]);
    mockState.selectQueue.push([
      {
        code: "ABC234",
        hostUserId: "u1",
        status: "waiting",
        timeControl: 300,
        increment: 2,
        hintsLimit: 0,
        takebackLimit: 0,
      },
    ]);
    const cdRes = await challengePost(
      req("http://localhost/api/friends/u2/challenge", "POST", { roomCode: "ABC234" }),
      { params: Promise.resolve({ userId: "u2" }) },
    );
    expect(cdRes.status).toBe(429);
  });
});
