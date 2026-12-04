import { describe, it, expect } from "vitest";
import { formatInviteJoinError } from "./room-invite-error";

describe("formatInviteJoinError", () => {
  it("explains 404 not found clearly", () => {
    expect(formatInviteJoinError(404, "Room not found", "abc123")).toMatch(
      /Room ABC123 was not found/i,
    );
  });

  it("explains 409 room full or already started", () => {
    expect(formatInviteJoinError(409, "Room is no longer open", "XYZ789")).toMatch(
      /no longer open/i,
    );
    expect(formatInviteJoinError(409, "Room was just joined", "XYZ789")).toMatch(
      /just joined by another player/i,
    );
  });

  it("explains 401 auth required and fallback network errors", () => {
    expect(formatInviteJoinError(401, undefined, "ROOM01")).toMatch(/sign in/i);
    expect(formatInviteJoinError(undefined, undefined, "ROOM01")).toMatch(/connection error/i);
  });
});
