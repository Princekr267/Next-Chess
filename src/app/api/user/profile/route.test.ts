import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { AVATAR_COLOR_PALETTES, CHESS_PIECE_OPTIONS, serializeAvatar } from "@/lib/avatar";

const mockGetSession = vi.fn();
const mockUpdateSet = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock("@/db", () => ({
  db: {
    update: () => ({
      set: (data: Record<string, unknown>) => {
        mockUpdateSet(data);
        return {
          where: () => ({
            returning: () =>
              Promise.resolve([
                {
                  id: "user-1",
                  name: data.name ?? "Existing Name",
                  email: "u@example.com",
                  emailVerified: true,
                  image: data.image ?? null,
                  rating: 1200,
                },
              ]),
          }),
        };
      },
    }),
  },
}));

import { PATCH } from "./route";

describe("PATCH /api/user/profile", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("rejects cross-origin requests with 403", async () => {
    const res = await PATCH(
      new NextRequest("http://localhost/api/user/profile", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "https://evil.example.com",
        },
        body: JSON.stringify({ name: "Alice" }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it("normalizes safeText name and validates AvatarData", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });

    const validAvatar = serializeAvatar({
      piece: CHESS_PIECE_OPTIONS[0].piece,
      label: CHESS_PIECE_OPTIONS[0].label,
      bg: AVATAR_COLOR_PALETTES[0].bg,
      textColor: AVATAR_COLOR_PALETTES[0].textColor,
    });

    const res = await PATCH(
      new NextRequest("http://localhost/api/user/profile", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost",
        },
        body: JSON.stringify({
          name: "  Al\u0000ice\u200B  \u202EBob  ",
          image: validAvatar,
        }),
      }),
    );

    expect(res.status).toBe(200);
    expect(mockUpdateSet).toHaveBeenCalledWith(
      expect.objectContaining({
        name: "Alice Bob",
        image: validAvatar,
      }),
    );
  });

  it("rejects invalid avatar shapes and too-short names after normalization", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "user-1" } });

    const badName = await PATCH(
      new NextRequest("http://localhost/api/user/profile", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost",
        },
        body: JSON.stringify({ name: "a\u200B\u0000" }),
      }),
    );
    expect(badName.status).toBe(400);

    const badAvatar = await PATCH(
      new NextRequest("http://localhost/api/user/profile", {
        method: "PATCH",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost",
        },
        body: JSON.stringify({
          image: JSON.stringify({
            piece: "X",
            label: "Hacker",
            bg: "#000000",
            textColor: "#ffffff",
          }),
        }),
      }),
    );
    expect(badAvatar.status).toBe(400);
  });
});
