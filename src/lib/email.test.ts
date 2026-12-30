import { describe, it, expect, vi } from "vitest";
import {
  buildBugReportEmail,
  buildFriendInviteEmailHtml,
  buildPasswordResetEmailHtml,
  buildVerificationEmailHtml,
  escapeHtml,
  isValidEmail,
  sendEmail,
} from "./email";
import { plainName } from "./plain-name";

describe("email helpers", () => {
  it("validates email addresses", () => {
    expect(isValidEmail("player@example.com")).toBe(true);
    expect(isValidEmail("  user.name+1@sub.domain.co  ")).toBe(true);
    expect(isValidEmail("not-an-email")).toBe(false);
    expect(isValidEmail("")).toBe(false);
  });

  it("escapes HTML special characters in user-controlled strings", () => {
    expect(escapeHtml(`<script>alert("xss")</script>`)).toBe(
      "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;",
    );
  });

  it("escapes hostName in friend invite email HTML", () => {
    const html = buildFriendInviteEmailHtml({
      hostName: `<img src=x onerror=alert(1)>`,
      roomCode: "ABC123",
      inviteUrl: "https://example.com/play?mode=friend&room=ABC123",
      timeLabel: "5m + 0s",
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).toContain("ABC123");
  });

  it("builds verification and password reset HTML containing the action URL", () => {
    const verifyHtml = buildVerificationEmailHtml({
      name: "Prince",
      url: "https://example.com/api/auth/verify-email?token=abc",
    });
    expect(verifyHtml).toContain("Verify Email Address");
    expect(verifyHtml).toContain("token=abc");

    const resetHtml = buildPasswordResetEmailHtml({
      name: "Prince",
      url: "https://example.com/reset-password?token=xyz",
    });
    expect(resetHtml).toContain("Reset Password");
    expect(resetHtml).toContain("token=xyz");
  });
});

describe("sendEmail", () => {
  it("posts the expected payload and headers to Brevo", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "123" }), { status: 201 }),
    );

    const result = await sendEmail(
      {
        to: "friend@example.com",
        subject: "Test Subject",
        html: "<p>Hello</p>",
        replyTo: "host@example.com",
      },
      {
        fetchImpl: mockFetch,
        apiKey: "test-api-key",
        senderEmail: "sender@example.com",
        senderName: "Next-Chess",
      },
    );

    expect(result).toEqual({ messageId: "123" });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(options.method).toBe("POST");
    expect(options.headers).toEqual({
      accept: "application/json",
      "api-key": "test-api-key",
      "content-type": "application/json",
    });
    expect(JSON.parse(options.body as string)).toEqual({
      sender: { name: "Next-Chess", email: "sender@example.com" },
      to: [{ email: "friend@example.com" }],
      subject: "Test Subject",
      htmlContent: "<p>Hello</p>",
      textContent: "Hello",
      replyTo: { email: "host@example.com" },
    });
  });

  it("throws clear errors on missing env vars, invalid recipient, or API failure", async () => {
    await expect(
      sendEmail(
        { to: "a@b.com", subject: "Hi", html: "<p>Hi</p>" },
        { apiKey: "", senderEmail: "sender@example.com" },
      ),
    ).rejects.toThrow(/BREVO_API_KEY/);

    await expect(
      sendEmail(
        { to: "a@b.com", subject: "Hi", html: "<p>Hi</p>" },
        { apiKey: "k", senderEmail: "" },
      ),
    ).rejects.toThrow(/BREVO_SENDER_EMAIL/);

    await expect(
      sendEmail(
        { to: "bad-email", subject: "Hi", html: "<p>Hi</p>" },
        { apiKey: "k", senderEmail: "sender@example.com" },
      ),
    ).rejects.toThrow(/Invalid recipient/);

    const failingFetch = vi.fn().mockResolvedValue(
      new Response("Unauthorized", { status: 401, statusText: "Unauthorized" }),
    );
    await expect(
      sendEmail(
        { to: "a@b.com", subject: "Hi", html: "<p>Hi</p>" },
        {
          fetchImpl: failingFetch,
          apiKey: "bad-key",
          senderEmail: "sender@example.com",
        },
      ),
    ).rejects.toThrow(/401/);

    const missingIdFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({}), { status: 201 }),
    );
    await expect(
      sendEmail(
        { to: "a@b.com", subject: "Hi", html: "<p>Hi</p>" },
        {
          fetchImpl: missingIdFetch,
          apiKey: "k",
          senderEmail: "sender@example.com",
        },
      ),
    ).rejects.toThrow(/messageId/);
  });

  it("says what to change when Brevo refuses the server's IP address, without logging it", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "We have detected you are using an unrecognised IP address 203.0.113.7" }), { status: 401 }),
    );
    const error: Error = await sendEmail(
      { to: "a@b.com", subject: "Hi", html: "<p>Hi</p>" },
      { fetchImpl, apiKey: "k", senderEmail: "sender@example.com" },
    ).then(() => new Error("sent"), (err) => err);
    expect(error.message).toMatch(/Authorized IPs/);
    expect(error.message).not.toContain("203.0.113.7");
  });

  it("includes Brevo attachments and strips CR/LF from subject to block header injection", async () => {
    const mockFetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "att-1" }), { status: 201 }),
    );

    await sendEmail(
      {
        to: "dev@example.com",
        subject: "Bug\r\nBcc: attacker@evil.com",
        html: "<p>Body</p>",
        attachments: [{ name: "screenshot-1.jpg", content: "ZmFrZQ==" }],
      },
      {
        fetchImpl: mockFetch,
        apiKey: "k",
        senderEmail: "sender@example.com",
      },
    );

    const body = JSON.parse((mockFetch.mock.calls[0]?.[1] as RequestInit).body as string);
    expect(body.subject).toBe("Bug Bcc: attacker@evil.com");
    expect(body.attachment).toEqual([{ name: "screenshot-1.jpg", content: "ZmFrZQ==" }]);
  });

  it("buildBugReportEmail escapes HTML, trims User-Agent to 300, and outputs text alternative", () => {
    const built = buildBugReportEmail({
      ref: "NC-A2B3C4",
      category: "bug",
      title: "Title\r\nInject",
      description: "<script>xss()</script>",
      contactEmail: "u@example.com",
      accountId: "user-1",
      context: { path: "/play", mode: "bot", viewport: "390x844" },
      userAgent: "U".repeat(400),
      appVersion: "abc1234",
      screenshotCount: 1,
    });

    expect(built.subject).toBe("[Next-Chess][bug] Title Inject (NC-A2B3C4)");
    expect(built.html).not.toContain("<script>");
    expect(built.html).toContain("&lt;script&gt;");
    expect(built.html).not.toContain("U".repeat(301));
    expect(built.text).toContain("NC-A2B3C4");
  });
});

describe("plainName", () => {
  it("leaves nothing a mail app would turn into a link", () => {
    expect(plainName("Win at free-prize.example.com")).toBe("Win at free-prize example com");
    expect(plainName("https://evil.test/x")).toBe("evil test x");
    expect(plainName("a@b.co\nBcc")).toBe("a b co Bcc");
  });
  it("leaves ordinary names alone", () => {
    for (const name of ["Prince Kumar", "José-María", "Dr. Who", "O'Neil Jr."]) expect(plainName(name)).toBe(name);
  });
});
