import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "@/lib/http";
import { dispatchFriendsSyncEvent } from "@/components/friends/useUserChannel";
import FriendsPage from "./page";

const mockUseSession = vi.fn();
const mockPush = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useSearchParams: () => mockSearchParams,
  useRouter: () => ({ push: mockPush }),
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => mockUseSession(),
  },
}));

vi.mock("@/components/ui/toast", () => ({
  useToast: () => ({
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }),
}));

vi.mock("@/lib/http", () => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
    delete: vi.fn(),
  },
}));

describe("/friends page (P1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
  });

  it("shows sign-in gate when signed out", async () => {
    mockUseSession.mockReturnValue({ data: null, isPending: false });
    mockSearchParams = new URLSearchParams("add=K7M9P2QR");

    render(<FriendsPage />);
    expect(screen.getByText(/SIGN IN REQUIRED/i)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /sign in to continue/i })).toHaveAttribute(
      "href",
      "/sign-in?next=%2Ffriends%3Fadd%3DK7M9P2QR",
    );
  });

  it("loads friend code + lists, prefills ?add=CODE, sends request, and accepts incoming", async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue({
      data: { user: { id: "u1", name: "Alice" } },
      isPending: false,
    });
    mockSearchParams = new URLSearchParams("add=ABCD2345");

    const getMock = vi.mocked(http.get);
    getMock
      .mockResolvedValueOnce({ data: { friendCode: "MYCODE23" } })
      .mockResolvedValueOnce({
        data: {
          friends: [
            { id: "u2", name: "Bob", image: null, rating: 1300, since: "2026-12-08T00:00:00Z" },
          ],
          incoming: [
            { id: "u3", name: "Cara", image: null, rating: 1250, since: "2026-12-08T00:00:00Z" },
          ],
          outgoing: [],
        },
      })
      .mockResolvedValueOnce({
        data: {
          friends: [
            { id: "u2", name: "Bob", image: null, rating: 1300, since: "2026-12-08T00:00:00Z" },
          ],
          incoming: [
            { id: "u3", name: "Cara", image: null, rating: 1250, since: "2026-12-08T00:00:00Z" },
          ],
          outgoing: [
            { id: "u4", name: "Dan", image: null, rating: 1200, since: "2026-12-08T00:00:00Z" },
          ],
        },
      })
      .mockResolvedValue({
        data: {
          friends: [
            { id: "u2", name: "Bob", image: null, rating: 1300, since: "2026-12-08T00:00:00Z" },
            { id: "u3", name: "Cara", image: null, rating: 1250, since: "2026-12-08T00:00:00Z" },
          ],
          incoming: [],
          outgoing: [
            { id: "u4", name: "Dan", image: null, rating: 1200, since: "2026-12-08T00:00:00Z" },
          ],
        },
      });

    const postMock = vi.mocked(http.post);
    postMock.mockResolvedValueOnce({
      data: {
        status: "pending",
        friend: { id: "u4", name: "Dan", image: null, rating: 1200, since: "2026-12-08T00:00:00Z" },
      },
    });
    postMock.mockResolvedValueOnce({ data: { ok: true, status: "accepted" } });

    render(<FriendsPage />);

    expect(await screen.findByTestId("my-friend-code")).toHaveTextContent("••••••••");
    await user.click(screen.getByRole("button", { name: /show friend code/i }));
    expect(screen.getByTestId("my-friend-code")).toHaveTextContent("MYCODE23");
    await user.click(screen.getByRole("button", { name: /hide friend code/i }));
    expect(screen.getByTestId("my-friend-code")).toHaveTextContent("••••••••");
    expect(screen.getByText("Bob")).toBeInTheDocument();
    expect(screen.getByText("Cara")).toBeInTheDocument();

    const input = screen.getByLabelText("Friend code");
    expect(input).toHaveValue("ABCD2345");

    await user.click(screen.getByRole("button", { name: /send friend request/i }));
    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/api/friends/request", { code: "ABCD2345" });
    });

    await user.click(screen.getByRole("button", { name: /accept/i }));
    await waitFor(() => {
      expect(postMock).toHaveBeenCalledWith("/api/friends/u3/respond", { accept: true });
    });

    // Opening Challenge modal for Bob
    await user.click(await screen.findByRole("button", { name: /challenge bob/i }));
    expect(await screen.findByRole("dialog", {}, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.getByText(/Challenge Bob/i)).toBeInTheDocument();
  }, 20_000);

  it("keeps focus on Hints radio control when background friends sync re-renders the page", async () => {
    const user = userEvent.setup();
    mockUseSession.mockReturnValue({
      data: { user: { id: "u1", name: "Alice" } },
      isPending: false,
    });

    const makeFriendsPayload = () => ({
      data: {
        friends: [
          { id: "u2", name: "Bob", image: null, rating: 1300, since: "2026-12-08T00:00:00Z" },
        ],
        incoming: [],
        outgoing: [],
      },
    });
    const getMock = vi.mocked(http.get);
    getMock.mockImplementation(async (url: string) => {
      if (url === "/api/friends/me") {
        return { data: { friendCode: "MYCODE23" } };
      }
      return makeFriendsPayload();
    });

    render(<FriendsPage />);

    await user.click(await screen.findByRole("button", { name: /challenge bob/i }));
    await screen.findByRole("dialog", {}, { timeout: 10_000 });

    const hintsGroup = await screen.findByRole(
      "radiogroup",
      { name: "Hints mode" },
      { timeout: 10_000 },
    );
    const limitedBtn = hintsGroup.querySelector<HTMLButtonElement>(
      'button[data-slide-key="limited"]',
    );
    expect(limitedBtn).not.toBeNull();

    await user.click(limitedBtn!);
    expect(document.activeElement).toBe(limitedBtn);

    const callsBeforeSync = getMock.mock.calls.length;

    // Simulate background poll / realtime sync triggering FriendsContent re-render
    act(() => {
      dispatchFriendsSyncEvent();
    });

    await waitFor(() => {
      expect(getMock.mock.calls.length).toBeGreaterThan(callsBeforeSync);
    });

    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });

    // Focus must stay on Hints control and NOT jump back to the top close button
    expect(document.activeElement).toBe(limitedBtn);
  }, 20_000);
});
