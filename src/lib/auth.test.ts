// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from "vitest";

const store: Record<string, Record<string, unknown>[]> = { user: [], session: [], account: [], verification: [] };

vi.mock("@/db", () => ({ db: {} }));
vi.mock("better-auth/adapters/drizzle", async () => {
  const { memoryAdapter } = await import("better-auth/adapters/memory");
  return { drizzleAdapter: () => memoryAdapter(store) };
});
vi.mock("@/lib/email", async (original) => ({
  ...(await original<typeof import("@/lib/email")>()),
  sendEmail: vi.fn(async () => ({ messageId: "test" })),
}));

let auth: typeof import("./auth").auth;
beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-test-secret-test-secret-123");
  vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
  ({ auth } = await import("./auth"));
});

const post = (path: string, body: object) =>
  auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify(body),
    }),
  );

describe("accounts", () => {
  it("cleans the name at sign-up, and ignores a rating or avatar sent along", async () => {
    const res = await post("/sign-up/email", {
      name: "  Mira\u202E   Rao ",
      email: "mira@example.test",
      password: "a-long-test-password",
      image: "https://tracker.example/pixel.png",
      rating: 3000,
    });
    expect(res.status).toBe(200);
    expect(store.user).toHaveLength(1);
    expect(store.user[0]).toMatchObject({ name: "Mira Rao", image: null });
    expect(store.user[0].rating).not.toBe(3000);
  });

  it("refuses names that are too long to be a name", async () => {
    const res = await post("/sign-up/email", {
      name: "Claim your prize at prize.example ".repeat(4),
      email: "spam@example.test",
      password: "a-long-test-password",
    });
    expect(res.status).toBe(400);
    expect(store.user).toHaveLength(1);
  });

  it("keeps the unvalidated profile route closed", async () => {
    expect((await post("/update-user", { name: "x" })).status).toBe(404);
  });

  it("enables Google OAuth and trusted account linking when credentials are configured", async () => {
    vi.resetModules();
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-test-secret-test-secret-123");
    vi.stubEnv("BETTER_AUTH_URL", "http://localhost:3000");
    vi.stubEnv("GOOGLE_CLIENT_ID", "test-google-client-id");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-google-client-secret");

    const { auth: oauthAuth } = await import("./auth");
    const res = await oauthAuth.handler(
      new Request("http://localhost:3000/api/auth/sign-in/social", {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ provider: "google", callbackURL: "/profile" }),
      }),
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as { url?: string; redirect?: boolean };
    expect(data.redirect).toBe(true);
    expect(data.url).toContain("accounts.google.com");
  });
});
