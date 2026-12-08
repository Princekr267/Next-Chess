import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mockGetSession = vi.fn();
const mockAuthorizeChannel = vi.fn();
const mockSelectLimit = vi.fn();

vi.mock("@/lib/auth", () => ({
  auth: {
    api: {
      getSession: (...args: unknown[]) => mockGetSession(...args),
    },
  },
}));

vi.mock("@/lib/pusher-server", () => ({
  getPusherServer: () => ({
    authorizeChannel: (...args: unknown[]) => mockAuthorizeChannel(...args),
  }),
}));

vi.mock("@/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => mockSelectLimit(),
        }),
      }),
    }),
  },
}));

import { POST as pusherAuthPost } from "./route";

function formReq(socketId: string, channelName: string) {
  return new NextRequest("http://localhost/api/pusher/auth", {
    method: "POST",
    body: new URLSearchParams({ socket_id: socketId, channel_name: channelName }).toString(),
  });
}

describe("POST /api/pusher/auth", () => {
  beforeEach(() => {
    mockGetSession.mockReset();
    mockAuthorizeChannel.mockReset();
    mockSelectLimit.mockReset();
  });

  it("authorizes private-user-<ownId>, rejects another user's private channel with 403, and rejects unauthenticated", async () => {
    mockGetSession.mockResolvedValueOnce(null);
    expect((await pusherAuthPost(formReq("1.2", "private-user-u1"))).status).toBe(403);

    mockGetSession.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
    expect((await pusherAuthPost(formReq("1.2", "private-user-"))).status).toBe(400);
    expect((await pusherAuthPost(formReq("1.2", "private-user-u2"))).status).toBe(403);

    mockAuthorizeChannel.mockReturnValueOnce({ auth: "signed_token" });
    const okRes = await pusherAuthPost(formReq("1.2", "private-user-u1"));
    expect(okRes.status).toBe(200);
    expect(mockAuthorizeChannel).toHaveBeenCalledWith("1.2", "private-user-u1");
    await expect(okRes.json()).resolves.toEqual({ auth: "signed_token" });
  });

  it("keeps existing presence-room authorization checks intact", async () => {
    mockGetSession.mockResolvedValue({ user: { id: "u1", name: "Alice" } });
    mockSelectLimit.mockResolvedValueOnce([
      { status: "in_progress", hostUserId: "u1", guestUserId: "u2" },
    ]);
    mockAuthorizeChannel.mockReturnValueOnce({ auth: "room_token" });

    const res = await pusherAuthPost(formReq("1.2", "presence-room-ABC123"));
    expect(res.status).toBe(200);
    expect(mockAuthorizeChannel).toHaveBeenCalledWith(
      "1.2",
      "presence-room-ABC123",
      { user_id: "u1", user_info: { name: "Alice" } },
    );
  });
});
