import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type {
  ChallengeEventPayload,
  UserChannelHandlers,
} from "./useUserChannel";

const mockPush = vi.fn();
let capturedHandlers: UserChannelHandlers = {};

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock("./useUserChannel", () => ({
  dispatchFriendsSyncEvent: vi.fn(),
  useUserChannel: (_userId: string, handlers: UserChannelHandlers) => {
    capturedHandlers = handlers;
    return { isRealtimeConnected: true };
  },
}));

import { UserChallengeListenerInner } from "./UserChallengeListenerInner";

describe("UserChallengeListenerInner", () => {
  beforeEach(() => {
    mockPush.mockReset();
    capturedHandlers = {};
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it("renders incoming challenge toast, navigates on Accept, and dismisses on Decline", async () => {
    const user = userEvent.setup();
    render(<UserChallengeListenerInner userId="u1" />);

    const validChallenge: ChallengeEventPayload = {
      fromUserId: "u2",
      fromName: "Bob",
      roomCode: "ABC123",
      timeLabel: "5 min + 0s",
      isUnrated: false,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };

    act(() => {
      capturedHandlers.onChallenge?.(validChallenge);
    });

    expect(screen.getByText(/Bob challenges you!/i)).toBeInTheDocument();
    expect(screen.getByText(/Room ABC123 · 5 min \+ 0s/i)).toBeInTheDocument();
    expect(screen.getByText("Rated")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /accept/i }));
    expect(mockPush).toHaveBeenCalledWith("/play?mode=friend&room=ABC123");
    expect(screen.queryByText(/Bob challenges you!/i)).not.toBeInTheDocument();

    // Decline dismisses cleanly without navigating
    act(() => {
      capturedHandlers.onChallenge?.({
        ...validChallenge,
        roomCode: "XYZ789",
        isUnrated: true,
      });
    });
    expect(screen.getByText("Unrated")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /decline/i }));
    expect(screen.queryByText(/Room XYZ789/i)).not.toBeInTheDocument();
  });

  it("ignores already-expired incoming challenges", () => {
    render(<UserChallengeListenerInner userId="u1" />);

    act(() => {
      capturedHandlers.onChallenge?.({
        fromUserId: "u2",
        fromName: "Bob",
        roomCode: "OLD123",
        timeLabel: "3 min + 2s",
        isUnrated: false,
        expiresAt: new Date(Date.now() - 10_000).toISOString(),
      });
    });

    expect(screen.queryByText(/Bob challenges you!/i)).not.toBeInTheDocument();
  });
});
