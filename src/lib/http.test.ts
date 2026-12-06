import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HttpError, http } from "./http";

describe("http fetch wrapper", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.useRealTimers();
  });

  it("performs GET and returns parsed JSON data", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ matches: [{ id: 1 }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const result = await http.get<{ matches: Array<{ id: number }> }>("/api/matches");
    expect(result.data).toEqual({ matches: [{ id: 1 }] });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/matches",
      expect.objectContaining({ method: "GET" }),
    );
  });

  it("performs POST with JSON body and Content-Type header", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(JSON.stringify({ room: { code: "ABC123" } }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );
    globalThis.fetch = fetchMock;

    const result = await http.post("/api/rooms", { timeControl: 300, increment: 0 });
    expect(result.data).toEqual({ room: { code: "ABC123" } });
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/rooms",
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeControl: 300, increment: 0 }),
      }),
    );
  });

  it.each([401, 403, 404, 409, 429, 500])(
    "throws HttpError preserving axios-compatible err.response.status & data on HTTP %i",
    async (status) => {
      const errorMsg = `Failure ${status}`;
      globalThis.fetch = vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: errorMsg }), {
          status,
          headers: { "Content-Type": "application/json" },
        }),
      );

      let caught: unknown;
      try {
        await http.get("/api/test");
      } catch (err) {
        caught = err;
      }

      expect(caught).toBeInstanceOf(HttpError);
      const errObj = caught as HttpError;
      expect(errObj.message).toBe(errorMsg);
      expect(errObj.response).toEqual({ status, data: { error: errorMsg } });
    },
  );

  it("handles non-JSON error responses gracefully without losing HTTP status", async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce(
      new Response("Internal Server Error", { status: 500 }),
    );

    await expect(http.post("/api/rooms/ABC123/move", { from: "e2", to: "e4" })).rejects.toMatchObject({
      name: "HttpError",
      response: { status: 500, data: {} },
    });
  });

  it("propagates network failures when fetch rejects", async () => {
    globalThis.fetch = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(http.get("/api/matches")).rejects.toThrow("Failed to fetch");
  });

  it("supports AbortSignal cancellation and timeoutMs aborts", async () => {
    const fetchSpy = vi.fn((_url: string, init?: RequestInit) => {
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(init.signal?.reason ?? new DOMException("Aborted", "AbortError"));
        });
      });
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;

    const controller = new AbortController();
    const externalPromise = http.get("/api/slow", { signal: controller.signal });
    controller.abort(new DOMException("Cancelled by user", "AbortError"));
    await expect(externalPromise).rejects.toThrow("Cancelled by user");

    vi.useFakeTimers();
    const timedPromise = http.get("/api/hang", { timeoutMs: 250 });
    const assertion = expect(timedPromise).rejects.toThrow("Request timed out");
    await vi.advanceTimersByTimeAsync(250);
    await assertion;
  });
});
