import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockState = {
  selectQueue: [] as unknown[],
  insertCalls: 0,
  updateCalls: 0,
  executeCalls: 0,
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
    insert: () => {
      mockState.insertCalls += 1;
      return { values: () => Promise.resolve([]) };
    },
    update: () => {
      mockState.updateCalls += 1;
      return { set: () => ({ where: () => Promise.resolve([]) }) };
    },
    execute: () => {
      mockState.executeCalls += 1;
      return Promise.resolve({ rows: [] });
    },
  },
}));

import { GET } from "./route";

describe("GET /api/coach/status", () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    mockState.selectQueue = [];
    mockState.insertCalls = 0;
    mockState.updateCalls = 0;
    mockState.executeCalls = 0;
    process.env = { ...origEnv };
  });

  it("returns 401 when unauthenticated", async () => {
    mockGetSession.mockResolvedValue(null);
    const res = await GET(new NextRequest("http://localhost/api/coach/status"));
    expect(res.status).toBe(401);
  });

  it("returns disabled state with nulls and Cache-Control: no-store when flag off or key/model missing", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "u1" } });

    process.env.AI_COACH_ENABLED = "false";
    const resOff = await GET(new NextRequest("http://localhost/api/coach/status"));
    expect(resOff.status).toBe(200);
    expect(resOff.headers.get("cache-control")).toBe("no-store");
    expect(await resOff.json()).toEqual({
      enabled: false,
      providerLabel: null,
      remainingToday: null,
      dailyCap: null,
    });

    process.env.AI_COACH_ENABLED = "true";
    delete process.env.GROQ_API_KEY;
    process.env.GROQ_MODEL = "llama-3.3-70b-versatile";
    const resNoKey = await GET(new NextRequest("http://localhost/api/coach/status"));
    expect(await resNoKey.json()).toEqual({
      enabled: false,
      providerLabel: null,
      remainingToday: null,
      dailyCap: null,
    });
  });

  it("returns enabled status, defaults invalid cap to 10, clamps, and never writes to DB", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "u1" } });
    process.env.AI_COACH_ENABLED = "true";
    process.env.GROQ_API_KEY = "gsk_secret";
    process.env.GROQ_MODEL = "llama-3.3-70b-versatile";
    process.env.AI_COACH_DAILY_CAP = "invalid_cap";
    mockState.selectQueue.push([{ count: 3 }]);

    const res = await GET(new NextRequest("http://localhost/api/coach/status"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const json = await res.json();
    expect(json).toEqual({
      enabled: true,
      providerLabel: "Groq",
      remainingToday: 7,
      dailyCap: 10,
    });
    // Ensure model name and key never appear in response
    expect(JSON.stringify(json)).not.toContain("llama");
    expect(JSON.stringify(json)).not.toContain("gsk_");
    // Read-only guarantee: zero writes
    expect(mockState.insertCalls).toBe(0);
    expect(mockState.updateCalls).toBe(0);
    expect(mockState.executeCalls).toBe(0);
  });
});
