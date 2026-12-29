import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetLimitsForTests } from "@/lib/limits";

const { insert } = vi.hoisted(() => ({ insert: vi.fn() }));
vi.mock("@/db", () => ({ db: { insert, delete: () => ({ where: async () => {} }) } }));

import { checkSharedRateLimit } from "./shared-rate-limit";

const RULE = { id: "test", limit: 2, windowMs: 60_000 };
const NOW = 1_000_000;
const stored: Array<{ key: string }> = [];

function answerWith(rows: () => Promise<unknown[]>) {
  insert.mockReturnValue({
    values: (row: { key: string }) => {
      stored.push(row);
      return { onConflictDoUpdate: () => ({ returning: rows }) };
    },
  });
}

describe("checkSharedRateLimit", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLimitsForTests();
    stored.length = 0;
    vi.stubEnv("DATABASE_URL", "postgres://test");
    vi.stubEnv("BETTER_AUTH_SECRET", "secret");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("blocks on the count other servers have reached, and stores no address", async () => {
    answerWith(async () => [{ count: 3, resetAt: NOW + 30_000 }]);
    expect(await checkSharedRateLimit("me@example.com", RULE, NOW)).toEqual({
      allowed: false,
      retryAfterSec: 30,
    });
    expect(stored[0].key).toMatch(/^test:[0-9a-f]{40}$/);
  });

  it("falls back to this server's own count when the table cannot be reached", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    answerWith(async () => {
      throw new Error('relation "rate_limits" does not exist');
    });
    const tries = [1, 2, 3].map(() => checkSharedRateLimit("x", RULE, NOW));
    expect((await Promise.all(tries)).map((r) => r.allowed)).toEqual([true, true, false]);
    log.mockRestore();
  });
});
