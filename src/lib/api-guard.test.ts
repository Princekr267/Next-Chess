import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  getClientIp,
  ipHash,
  jsonError,
  readBodyCapped,
  readJson,
  requireSameOrigin,
  withApiHandler,
} from "./api-guard";

describe("api-guard", () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe("jsonError", () => {
    it("returns consistent error shape with optional extra fields", async () => {
      const res = jsonError(400, "Bad input", {
        issues: [{ path: "name", message: "Required" }],
      });
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: "Bad input",
        issues: [{ path: "name", message: "Required" }],
      });
    });
  });

  describe("readJson", () => {
    const schema = z.strictObject({
      name: z.string().min(2),
      count: z.number().int().positive(),
    });

    it("returns 415 when Content-Type is not application/json", async () => {
      const req = new NextRequest("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: JSON.stringify({ name: "Alice", count: 1 }),
      });

      const result = await readJson(req, schema);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(415);
        expect(await result.response.json()).toEqual({
          error: "Content-Type must be application/json",
        });
      }
    });

    it("returns 413 when Content-Length header exceeds maxBytes", async () => {
      const req = new NextRequest("http://localhost/api/test", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "content-length": "20000",
        },
        body: JSON.stringify({ name: "Alice", count: 1 }),
      });

      const result = await readJson(req, schema, { maxBytes: 1024 });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(413);
      }
    });

    it("returns 413 when actual body exceeds maxBytes even without Content-Length", async () => {
      const largeName = "a".repeat(300);
      const req = new NextRequest("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: largeName, count: 1 }),
      });

      const result = await readJson(req, schema, { maxBytes: 100 });
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(413);
      }
    });

    it("returns 400 for invalid JSON", async () => {
      const req = new NextRequest("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{bad json",
      });

      const result = await readJson(req, schema);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(400);
        expect(await result.response.json()).toEqual({
          error: "Invalid JSON body",
        });
      }
    });

    it("returns 400 for non-object JSON payloads", async () => {
      for (const payload of ["[]", "null", '"hello"', "42"]) {
        const req = new NextRequest("http://localhost/api/test", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: payload,
        });
        const result = await readJson(req, schema);
        expect(result.ok).toBe(false);
        if (!result.ok) {
          expect(result.response.status).toBe(400);
          expect(await result.response.json()).toEqual({
            error: "Request body must be a JSON object",
          });
        }
      }
    });

    it("returns 400 with issues on schema failure and never echoes raw input", async () => {
      const secretInput = "super-secret-raw-input";
      const req = new NextRequest("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json; charset=utf-8" },
        body: JSON.stringify({ name: secretInput, count: -5 }),
      });

      const result = await readJson(req, schema);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.response.status).toBe(400);
        const json = await result.response.json();
        expect(json.error).toBe("Validation failed");
        expect(json.issues).toEqual([
          expect.objectContaining({ path: "count", message: expect.any(String) }),
        ]);
        expect(JSON.stringify(json)).not.toContain(secretInput);
      }
    });

    it("returns ok: true with parsed data on valid JSON", async () => {
      const req = new NextRequest("http://localhost/api/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Magnus", count: 3 }),
      });

      const result = await readJson(req, schema);
      expect(result).toEqual({
        ok: true,
        data: { name: "Magnus", count: 3 },
      });
    });
  });

  describe("requireSameOrigin", () => {
    it("exempts GET and HEAD requests", () => {
      expect(
        requireSameOrigin(new NextRequest("http://localhost/api/test", { method: "GET" })),
      ).toBeNull();
      expect(
        requireSameOrigin(new NextRequest("http://localhost/api/test", { method: "HEAD" })),
      ).toBeNull();
    });

    it("allows mutating requests when Origin host matches request Host (including Vercel previews)", () => {
      const req = new NextRequest("https://chess-git-feat-user.vercel.app/api/test", {
        method: "POST",
        headers: {
          host: "chess-git-feat-user.vercel.app",
          origin: "https://chess-git-feat-user.vercel.app",
        },
      });
      expect(requireSameOrigin(req)).toBeNull();
    });

    it("allows mutating requests when Origin is in ALLOWED_ORIGINS", () => {
      vi.stubEnv("ALLOWED_ORIGINS", "https://custom.example.com");
      const req = new NextRequest("https://app.example.com/api/test", {
        method: "PATCH",
        headers: {
          host: "app.example.com",
          origin: "https://custom.example.com",
        },
      });
      expect(requireSameOrigin(req)).toBeNull();
    });

    it("rejects cross-origin mutating requests with 403", async () => {
      const req = new NextRequest("https://app.example.com/api/test", {
        method: "DELETE",
        headers: {
          host: "app.example.com",
          origin: "https://evil.example.com",
        },
      });
      const res = requireSameOrigin(req);
      expect(res).not.toBeNull();
      expect(res?.status).toBe(403);
    });

    it("falls back to Sec-Fetch-Site === same-origin when Origin is missing", async () => {
      const allowed = new NextRequest("https://app.example.com/api/test", {
        method: "POST",
        headers: { "sec-fetch-site": "same-origin" },
      });
      expect(requireSameOrigin(allowed)).toBeNull();

      const rejected = new NextRequest("https://app.example.com/api/test", {
        method: "POST",
        headers: { "sec-fetch-site": "cross-site" },
      });
      expect(requireSameOrigin(rejected)?.status).toBe(403);

      const missingBoth = new NextRequest("https://app.example.com/api/test", {
        method: "POST",
      });
      expect(requireSameOrigin(missingBoth)?.status).toBe(403);
    });
  });

  describe("withApiHandler", () => {
    it("passes through normal responses", async () => {
      const handler = withApiHandler(async (req: NextRequest) => {
        void req;
        return NextResponse.json({ ok: true }, { status: 201 });
      });
      const res = await handler(new NextRequest("http://localhost/api/test"));
      expect(res.status).toBe(201);
    });

    it("logs unexpected errors with request id and returns generic 500", async () => {
      const errSpy = vi.spyOn(console, "error").mockImplementation(() => { });
      const handler = withApiHandler(async (req: NextRequest) => {
        void req;
        throw new Error("DB connection failed: password invalid");
      });

      const res = await handler(new NextRequest("http://localhost/api/test"));
      expect(res.status).toBe(500);
      const body = await res.json();
      expect(body).toEqual({ error: "Something went wrong" });
      expect(errSpy).toHaveBeenCalledTimes(1);
      expect(errSpy.mock.calls[0]?.[0]).toMatch(/^\[api-error:[a-f0-9-]{8}\]$/);
    });
  });

  describe("getClientIp & ipHash", () => {
    it("reads only x-vercel-forwarded-for", () => {
      const headers = new Headers({
        "x-vercel-forwarded-for": "203.0.113.9, 10.0.0.1",
        "x-forwarded-for": "198.51.100.1",
      });
      expect(getClientIp(headers)).toBe("203.0.113.9");

      const spoofedOnly = new Headers({
        "x-forwarded-for": "198.51.100.1",
        "x-real-ip": "198.51.100.2",
      });
      expect(getClientIp(spoofedOnly)).toBe("unknown");
    });

    it("hashes IP with HMAC-SHA256 using BETTER_AUTH_SECRET", () => {
      vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-123");
      const h1 = ipHash("203.0.113.9");
      const h2 = ipHash("203.0.113.9");
      const h3 = ipHash("203.0.113.10");

      expect(h1).toBe(h2);
      expect(h1).not.toBe(h3);
      expect(h1).not.toContain("203.0.113.9");
      expect(h1).toMatch(/^[a-f0-9]{64}$/);
    });

    it("throws when BETTER_AUTH_SECRET is missing", () => {
      vi.stubEnv("BETTER_AUTH_SECRET", "");
      expect(() => ipHash("203.0.113.9")).toThrow("BETTER_AUTH_SECRET");
    });
  });

  it("stops reading an oversized body that does not declare its length", async () => {
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        sent += 1024;
        controller.enqueue(new Uint8Array(1024));
      },
    });
    const init: RequestInit & { duplex: "half" } = { method: "POST", body: endless, duplex: "half" };
    const result = await readBodyCapped(new Request("http://localhost/api", init), 4096);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.response.status).toBe(413);
    expect(sent).toBeLessThan(16 * 1024);
  });
});
