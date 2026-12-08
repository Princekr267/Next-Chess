import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, waitFor } from "@testing-library/react";

const mockBind = vi.fn();
const mockUnbindAll = vi.fn();
const mockSubscribe = vi.fn();
const mockUnsubscribe = vi.fn();
const mockGetPusherClient = vi.fn();

vi.mock("@/lib/pusher-client", () => ({
  getPusherClient: () => mockGetPusherClient(),
}));

import { useUserChannel, type ChallengeEventPayload } from "./useUserChannel";

function Harness({
  userId,
  onChallenge,
}: {
  userId: string | null;
  onChallenge?: (p: ChallengeEventPayload) => void;
}) {
  useUserChannel(userId, { onChallenge });
  return null;
}

describe("useUserChannel", () => {
  beforeEach(() => {
    mockBind.mockReset();
    mockUnbindAll.mockReset();
    mockSubscribe.mockReset();
    mockUnsubscribe.mockReset();
    mockGetPusherClient.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("does not subscribe when signed out (userId null) or when Pusher env is missing", () => {
    mockGetPusherClient.mockReturnValue({
      subscribe: mockSubscribe,
      unsubscribe: mockUnsubscribe,
    });
    render(<Harness userId={null} />);
    expect(mockGetPusherClient).not.toHaveBeenCalled();

    mockGetPusherClient.mockReturnValue(null);
    render(<Harness userId="u1" />);
    expect(mockGetPusherClient).toHaveBeenCalledTimes(1);
    expect(mockSubscribe).not.toHaveBeenCalled();
  });

  it("subscribes to private-user-<id>, handles challenge events, and unsubscribes on sign-out/unmount", async () => {
    const callbacks: Record<string, (data: unknown) => void> = {};
    mockBind.mockImplementation((event: string, cb: (data: unknown) => void) => {
      callbacks[event] = cb;
    });
    mockSubscribe.mockReturnValue({
      bind: mockBind,
      unbind_all: mockUnbindAll,
    });
    mockGetPusherClient.mockReturnValue({
      subscribe: mockSubscribe,
      unsubscribe: mockUnsubscribe,
    });

    const onChallenge = vi.fn();
    const { rerender } = render(<Harness userId="u1" onChallenge={onChallenge} />);

    await waitFor(() => {
      expect(mockSubscribe).toHaveBeenCalledWith("private-user-u1");
    });

    const sampleChallenge: ChallengeEventPayload = {
      fromUserId: "u2",
      fromName: "Bob",
      roomCode: "ABC123",
      timeLabel: "5 min + 0s",
      isUnrated: false,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    callbacks.challenge?.(sampleChallenge);
    expect(onChallenge).toHaveBeenCalledWith(sampleChallenge);

    // Sign out unsubscribes cleanly
    rerender(<Harness userId={null} onChallenge={onChallenge} />);
    await waitFor(() => {
      expect(mockUnbindAll).toHaveBeenCalledTimes(1);
      expect(mockUnsubscribe).toHaveBeenCalledWith("private-user-u1");
    });
  });
});
