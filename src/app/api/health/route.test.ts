import { describe, expect, it } from "vitest";
import { GET, runtime } from "./route";

describe("GET /api/health", () => {
  it("runs on nodejs runtime and returns 200 { ok: true } with Cache-Control: no-store", async () => {
    expect(runtime).toBe("nodejs");

    const res = await GET();
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    await expect(res.json()).resolves.toEqual({ ok: true });
  });
});
