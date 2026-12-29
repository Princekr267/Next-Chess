import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { resetLimitsForTests } from "@/lib/limits";

const { afterTasks, requestReset } = vi.hoisted(() => ({
  afterTasks: [] as Array<() => Promise<void>>,
  requestReset: vi.fn(),
}));

vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: (task: () => Promise<void>) => afterTasks.push(task),
}));
vi.mock("@/lib/auth", () => ({ auth: { api: { requestPasswordReset: requestReset } } }));

import { POST } from "./route";

function ask(email: string) {
  return POST(
    new NextRequest("http://localhost/api/forgot-password", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify({ email }),
    }),
  );
}

describe("POST /api/forgot-password", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetLimitsForTests();
    afterTasks.length = 0;
  });

  it("answers before looking the address up, so the reply cannot tell who has an account", async () => {
    const res = await ask("Someone@Example.com");
    expect(res.status).toBe(200);
    expect((await res.json()).message).toMatch(/if this email has an account/i);
    expect(requestReset).not.toHaveBeenCalled();

    await afterTasks[0]();
    expect(requestReset.mock.calls[0][0].body).toEqual({
      email: "someone@example.com",
      redirectTo: "/reset-password",
    });
  });

  it("keeps a failed send out of the reply", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    requestReset.mockRejectedValue(new Error("mail service down"));
    expect((await ask("a@example.com")).status).toBe(200);
    await expect(afterTasks[0]()).resolves.toBeUndefined();
  });

  it("allows one email a minute per address", async () => {
    expect((await ask("a@example.com")).status).toBe(200);
    expect((await ask("A@example.com")).status).toBe(429);
    expect((await ask("b@example.com")).status).toBe(200);
  });
});
