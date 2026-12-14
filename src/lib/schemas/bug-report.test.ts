import { describe, expect, it } from "vitest";
import { detectImageTypeFromMagicBytes } from "@/lib/bug-report-files";
import { bugReportPayloadSchema } from "./bug-report";

describe("bug-report schema & magic-byte detection", () => {
  it("normalizes unicode tricks and strips null bytes/bidi chars before validating", () => {
    const parsed = bugReportPayloadSchema.parse({
      category: "bug",
      title: "  \u0000Piece\u200B \u202Edrops\u2066 wrong  ",
      description: "  When I\u0000 move\u200D e2 to e4, the board\u202E flickers.\n\nPlease fix!  ",
      contactEmail: "  player@example.com ",
      context: {
        path: "/play",
        mode: "bot",
        roomCode: "",
        viewport: "1280x720",
      },
    });

    expect(parsed.title).toBe("Piece drops wrong");
    expect(parsed.description).toBe("When I move e2 to e4, the board flickers. Please fix!");
    expect(parsed.contactEmail).toBe("player@example.com");
  });

  it("rejects unknown context keys and titles that become too short after stripping", () => {
    expect(
      bugReportPayloadSchema.safeParse({
        category: "idea",
        title: "ab\u0000\u200B\u202E",
        description: "Valid description here",
      }).success,
    ).toBe(false);

    expect(
      bugReportPayloadSchema.safeParse({
        category: "bug",
        title: "Valid title",
        description: "Valid description here",
        context: { path: "/play", evilKey: "nope" },
      }).success,
    ).toBe(false);
  });

  it("detects valid JPEG, PNG, and WebP magic bytes and rejects SVG/GIF/truncated files", () => {
    expect(
      detectImageTypeFromMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00])),
    ).toEqual({ mime: "image/jpeg", ext: "jpg" });

    expect(
      detectImageTypeFromMagicBytes(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      ),
    ).toEqual({ mime: "image/png", ext: "png" });

    expect(
      detectImageTypeFromMagicBytes(
        new Uint8Array([
          0x52, 0x49, 0x46, 0x46, 0x10, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
        ]),
      ),
    ).toEqual({ mime: "image/webp", ext: "webp" });

    // Spoofed SVG
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(detectImageTypeFromMagicBytes(svg)).toBeNull();

    // GIF89a
    const gif = new TextEncoder().encode("GIF89a\x01\x00");
    expect(detectImageTypeFromMagicBytes(gif)).toBeNull();

    // Truncated JPEG / PNG / WebP headers
    expect(detectImageTypeFromMagicBytes(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
    expect(detectImageTypeFromMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(detectImageTypeFromMagicBytes(new Uint8Array([0x52, 0x49, 0x46, 0x46]))).toBeNull();
  });
});
