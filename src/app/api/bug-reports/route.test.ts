// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockSendEmail = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock("@/lib/email", async () => {
  const actual = await vi.importActual<typeof import("@/lib/email")>("@/lib/email");
  return {
    ...actual,
    sendEmail: (...args: unknown[]) => mockSendEmail(...args),
  };
});

import { POST } from "./route";
import { resetLimitsForTests } from "@/lib/limits";
import {
  createCooldownCookieValue,
  REPORT_COOLDOWN_COOKIE,
  resetBugReportServerStateForTests,
} from "@/lib/bug-report-server";

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x01]);
const SVG_BYTES = new TextEncoder().encode("<svg><script>alert(1)</script></svg>");

function makeMultipartReq(
  payload: Record<string, unknown>,
  files: Array<{ field?: string; name: string; bytes: Uint8Array; type?: string }> = [],
  headers: Record<string, string> = {},
) {
  const fd = new FormData();
  fd.set("payload", JSON.stringify(payload));
  for (const f of files) {
    fd.append(
      f.field ?? "screenshots",
      new File([Buffer.from(f.bytes)], f.name, { type: f.type ?? "image/png" }),
    );
  }
  return new NextRequest("http://localhost/api/bug-reports", {
    method: "POST",
    headers: {
      origin: "http://localhost",
      "x-vercel-forwarded-for": "203.0.113.5",
      ...headers,
    },
    body: fd,
  });
}

describe("POST /api/bug-reports (R1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DEVELOPER_EMAIL", "dev@example.com");
    vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-123");
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "abcdef1234567");
    resetLimitsForTests();
    resetBugReportServerStateForTests();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("enforces same-origin (403), multipart Content-Type (415), and early 3.5MB Content-Length cap (413)", async () => {
    const crossOrigin = await POST(
      makeMultipartReq(
        { category: "bug", title: "Valid title", description: "Valid description text" },
        [],
        { origin: "https://evil.example.com" },
      ),
    );
    expect(crossOrigin.status).toBe(403);

    const wrongCt = await POST(
      new NextRequest("http://localhost/api/bug-reports", {
        method: "POST",
        headers: { origin: "http://localhost", "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(wrongCt.status).toBe(415);

    const tooLarge = await POST(
      makeMultipartReq(
        { category: "bug", title: "Valid title", description: "Valid description text" },
        [],
        { "content-length": String(4 * 1024 * 1024) },
      ),
    );
    expect(tooLarge.status).toBe(413);
  });

  it("returns fake 201 and sends nothing when honeypot is filled", async () => {
    const res = await POST(
      makeMultipartReq({
        category: "bug",
        title: "Bot spam title",
        description: "Bot spam description here",
        website: "https://spam.example.com",
      }),
    );
    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.ref).toMatch(/^NC-[A-Z2-9]{6}$/);
    expect(mockSendEmail).not.toHaveBeenCalled();
  });

  it("enforces signed cooldown cookie (429 within 60s) and ignores tampered cookies", async () => {
    mockGetSession.mockResolvedValue(null);
    const validCookie = createCooldownCookieValue(Date.now())!;

    const blocked = await POST(
      makeMultipartReq(
        { category: "bug", title: "Valid title", description: "Valid description text" },
        [],
        { cookie: `${REPORT_COOLDOWN_COOKIE}=${validCookie}` },
      ),
    );
    expect(blocked.status).toBe(429);

    mockSendEmail.mockResolvedValueOnce({ messageId: "m1" });
    const tamperedAllowed = await POST(
      makeMultipartReq(
        { category: "bug", title: "Valid title", description: "Valid description text" },
        [],
        { cookie: `${REPORT_COOLDOWN_COOKIE}=${Date.now()}.${"0".repeat(64)}` },
      ),
    );
    expect(tamperedAllowed.status).toBe(201);
  });

  it("enforces guest screenshot restriction (403) and guest/auth rate limits (429)", async () => {
    // Guest cannot attach screenshots
    mockGetSession.mockResolvedValue(null);
    const guestWithFile = await POST(
      makeMultipartReq(
        { category: "bug", title: "Guest bug", description: "Guest bug description" },
        [{ name: "shot.png", bytes: PNG_BYTES }],
      ),
    );
    expect(guestWithFile.status).toBe(403);

    resetLimitsForTests();
    // Guest rate limit: 3 per hour
    mockSendEmail.mockResolvedValue({ messageId: "m-ok" });
    for (let i = 0; i < 3; i += 1) {
      const ok = await POST(
        makeMultipartReq({
          category: "idea",
          title: `Guest idea ${i}`,
          description: `Unique description number ${i} here`,
        }),
      );
      expect(ok.status).toBe(201);
    }
    const guest4th = await POST(
      makeMultipartReq({
        category: "idea",
        title: "Guest idea 3",
        description: "Unique description number 3 here",
      }),
    );
    expect(guest4th.status).toBe(429);

    // Signed-in user rate limit: 5 per hour
    mockGetSession.mockResolvedValue({ user: { id: "u-auth", email: "private@example.com" } });
    for (let i = 0; i < 5; i += 1) {
      const ok = await POST(
        makeMultipartReq({
          category: "bug",
          title: `Auth bug ${i}`,
          description: `Unique auth description ${i} here`,
        }),
      );
      expect(ok.status).toBe(201);
    }
    const auth6th = await POST(
      makeMultipartReq({
        category: "bug",
        title: "Auth bug 5",
        description: "Unique auth description 5 here",
      }),
    );
    expect(auth6th.status).toBe(429);
  });

  it("rejects duplicate reports (409), spoofed SVG screenshots (400), and oversized files (413)", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "u1" } });
    mockSendEmail.mockResolvedValue({ messageId: "m1" });

    // Spoofed SVG disguised as image/jpeg
    const spoofed = await POST(
      makeMultipartReq(
        { category: "bug", title: "Spoofed image", description: "Testing spoofed SVG upload" },
        [{ name: "fake.jpg", bytes: SVG_BYTES, type: "image/jpeg" }],
      ),
    );
    expect(spoofed.status).toBe(400);

    // File > 1.2 MB
    const oversized = new Uint8Array(Math.floor(1.2 * 1024 * 1024) + 10);
    oversized.set(PNG_BYTES, 0);
    const tooBig = await POST(
      makeMultipartReq(
        { category: "bug", title: "Large image", description: "Testing oversized image upload" },
        [{ name: "big.png", bytes: oversized }],
      ),
    );
    expect(tooBig.status).toBe(413);

    // Duplicate title + description within 10 min
    const first = await POST(
      makeMultipartReq({
        category: "bug",
        title: "Dup title test",
        description: "Exact same description submitted twice",
      }),
    );
    expect(first.status).toBe(201);

    const dup = await POST(
      makeMultipartReq({
        category: "bug",
        title: "Dup title test",
        description: "Exact same description submitted twice",
      }),
    );
    expect(dup.status).toBe(409);
  });

  it("returns 502/503 with retryable:true on email provider failure or missing DEVELOPER_EMAIL", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "u1" } });

    vi.stubEnv("DEVELOPER_EMAIL", "");
    const noEnv = await POST(
      makeMultipartReq({
        category: "bug",
        title: "Env missing",
        description: "Testing missing developer email",
      }),
    );
    expect(noEnv.status).toBe(503);
    await expect(noEnv.json()).resolves.toMatchObject({ retryable: true });

    vi.stubEnv("DEVELOPER_EMAIL", "dev@example.com");
    mockSendEmail.mockRejectedValueOnce(new Error("Brevo 500"));
    const failRes = await POST(
      makeMultipartReq({
        category: "bug",
        title: "Mailer down",
        description: "Testing Brevo failure handling",
      }),
    );
    expect(failRes.status).toBe(502);
    await expect(failRes.json()).resolves.toMatchObject({ retryable: true });
  });

  it("sends one email to each developer, and succeeds if at least one arrives", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "u1" } });
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("DEVELOPER_EMAIL", "one@example.com, two@example.com,not-an-email, one@example.com");
    const send = (title: string) =>
      POST(makeMultipartReq({ category: "bug", title, description: `Testing ${title} delivery` }));

    mockSendEmail.mockResolvedValue({ messageId: "m" });
    expect((await send("Both arrive")).status).toBe(201);
    expect(mockSendEmail.mock.calls.map(([mail]) => mail.to)).toEqual(["one@example.com", "two@example.com"]);

    mockSendEmail.mockReset().mockRejectedValueOnce(new Error("bounced")).mockResolvedValueOnce({ messageId: "m" });
    expect((await send("First fails")).status).toBe(201);
    expect(mockSendEmail).toHaveBeenCalledTimes(2);

    mockSendEmail.mockReset().mockRejectedValue(new Error("down"));
    expect((await send("Both fail")).status).toBe(502);
  });

  it("reads the developer addresses however they were typed", async () => {
    mockSendEmail.mockResolvedValue({ messageId: "m" });
    vi.stubEnv("DEVELOPER_EMAIL", '"one@example.com; Two@example.com"\n three@example.com');
    const res = await POST(
      makeMultipartReq({ category: "bug", title: "Typed oddly", description: "Quotes, semicolons, new lines" }),
    );
    expect(res.status).toBe(201);
    expect(mockSendEmail.mock.calls.map(([mail]) => mail.to)).toEqual([
      "one@example.com",
      "two@example.com",
      "three@example.com",
    ]);
  });

  it("delivers signed-in report with server-named screenshot attachment and sets cooldown cookie", async () => {
    mockGetSession.mockResolvedValue({
      user: { id: "user-42", email: "secret-account@example.com" },
    });
    mockSendEmail.mockResolvedValueOnce({ messageId: "brevo-99" });

    const res = await POST(
      makeMultipartReq({
        category: "bug",
        title: "Board freeze\r\nBcc: evil@attacker.com",
        description: "Castling fails on mobile\nwhen rotated.",
        contactEmail: "reply-me@example.com",
        context: { path: "/play", mode: "friend", roomCode: "ABC234", viewport: "390x844" },
      }, [{ name: "my-personal-filename.png", bytes: PNG_BYTES }]),
    );

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.ref).toMatch(/^NC-[A-Z2-9]{6}$/);
    expect(res.headers.get("set-cookie")).toContain(`${REPORT_COOLDOWN_COOKIE}=`);

    expect(mockSendEmail).toHaveBeenCalledTimes(1);
    const mailArg = mockSendEmail.mock.calls[0][0];
    expect(mailArg.to).toBe("dev@example.com");
    expect(mailArg.replyTo).toBe("reply-me@example.com");
    expect(mailArg.subject).not.toMatch(/[\r\n]/);
    expect(mailArg.html).toContain("user-42");
    expect(mailArg.html).not.toContain("secret-account@example.com");
    expect(mailArg.attachments).toEqual([
      {
        name: "screenshot-1.png",
        content: Buffer.from(PNG_BYTES).toString("base64"),
      },
    ]);
  });
});
