import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "@/lib/http";
import { ONLINE_MAX_HINTS, ONLINE_MAX_UNDOS } from "@/lib/game-settings";
import { FriendLobby } from "./FriendLobby";
import MatchRulesPreview from "./MatchRulesPreview";

vi.mock("@/lib/http", () => ({
  http: {
    post: vi.fn(),
    get: vi.fn(),
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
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

const AUTH_SESSION = {
  user: {
    id: "user_host_1",
    name: "Alice",
    email: "alice@example.com",
    emailVerified: true,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
  session: {
    id: "sess_1",
    userId: "user_host_1",
    expiresAt: new Date("2027-01-01T00:00:00Z"),
    token: "tok_1",
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-01T00:00:00Z"),
  },
} as unknown as Parameters<typeof FriendLobby>[0]["session"];

describe("FriendLobby + MatchRulesSelector (shared rules regression)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders shared online rules without Unlimited and sends default Phase B payload to POST /api/rooms", async () => {
    const user = userEvent.setup();
    const mockedPost = vi.mocked(http.post);
    mockedPost.mockResolvedValueOnce({
      data: {
        room: {
          code: "ABC123",
          status: "waiting",
          hostColor: "white",
          timeControl: 600,
          increment: 0,
          hintsLimit: 0,
          takebackLimit: 0,
          hintReveal: "move",
          isUnrated: false,
        },
      },
    });
    const onRoomReady = vi.fn();

    render(<FriendLobby session={AUTH_SESSION} onRoomReady={onRoomReady} />);

    const rulesRegion = await screen.findByRole("region", { name: "Match rules" });
    expect(within(rulesRegion).getByText("Rated")).toBeInTheDocument();
    expect(within(rulesRegion).queryByRole("button", { name: "Unlimited" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /create private room/i }));

    await waitFor(() => {
      expect(mockedPost).toHaveBeenCalledTimes(1);
    });

    expect(mockedPost).toHaveBeenCalledWith("/api/rooms", {
      timeControl: 300,
      increment: 0,
      hostColor: "white",
      rules: {
        hintsLimit: 0,
        takebackLimit: 0,
        hintReveal: "move",
      },
    });
    expect(onRoomReady).toHaveBeenCalledTimes(1);
  });

  it("enforces ONLINE_MAX caps, toggles Unrated badge live, and posts configured Phase B rules payload", async () => {
    const user = userEvent.setup();
    const mockedPost = vi.mocked(http.post);
    mockedPost.mockResolvedValueOnce({
      data: {
        room: {
          code: "XYZ789",
          status: "waiting",
          hostColor: "black",
          timeControl: 180,
          increment: 2,
          hintsLimit: 2,
          takebackLimit: 1,
          hintReveal: "piece",
          isUnrated: true,
        },
      },
    });
    const onRoomReady = vi.fn();

    render(<FriendLobby session={AUTH_SESSION} onRoomReady={onRoomReady} />);

    const rulesRegion = await screen.findByRole("region", { name: "Match rules" });

    // Switch side to Black and time control to 3+2
    await user.click(screen.getByRole("button", { name: /3 min 3 \| 2 Blitz/i }));
    await user.click(screen.getByRole("button", { name: "Black" }));

    // Enable Limited hints and step from 1 -> max (3), verify cap, then step down to 2
    const hintsGroup = within(rulesRegion).getByRole("group", { name: "Hints mode" });
    await user.click(within(hintsGroup).getByRole("button", { name: "Limited" }));

    expect(within(rulesRegion).getAllByText("Unrated")).toHaveLength(2);
    expect(within(rulesRegion).queryByText("Rated")).not.toBeInTheDocument();

    const incHints = within(rulesRegion).getByRole("button", { name: "Increase Hints limit" });
    for (let i = 1; i < ONLINE_MAX_HINTS; i += 1) {
      await user.click(incHints);
    }
    expect(incHints).toBeDisabled();
    expect(within(rulesRegion).getByLabelText(`Hints limit: ${ONLINE_MAX_HINTS}`)).toBeInTheDocument();

    await user.click(within(rulesRegion).getByRole("button", { name: "Decrease Hints limit" }));
    expect(within(rulesRegion).getByLabelText("Hints limit: 2")).toBeInTheDocument();

    // Switch hint reveal to Piece Only
    const revealGroup = within(rulesRegion).getByRole("group", { name: "Hint reveal detail" });
    await user.click(within(revealGroup).getByRole("button", { name: "Piece Only" }));

    // Enable Limited takeback and confirm max cap equals ONLINE_MAX_UNDOS (keep 1)
    const undoGroup = within(rulesRegion).getByRole("group", { name: "Undo / Takeback mode" });
    await user.click(within(undoGroup).getByRole("button", { name: "Limited" }));
    const incUndo = within(rulesRegion).getByRole("button", {
      name: "Increase Undo / Takeback limit",
    });
    expect(incUndo).not.toBeDisabled();
    expect(
      within(rulesRegion).getAllByText(`Count (1–${ONLINE_MAX_UNDOS})`),
    ).toHaveLength(2);

    // Submit room creation and verify exact payload contract
    await user.click(screen.getByRole("button", { name: /create private room/i }));

    await waitFor(() => {
      expect(mockedPost).toHaveBeenCalledTimes(1);
    });

    expect(mockedPost).toHaveBeenCalledWith("/api/rooms", {
      timeControl: 180,
      increment: 2,
      hostColor: "black",
      rules: {
        hintsLimit: 2,
        takebackLimit: 1,
        hintReveal: "piece",
      },
    });
    expect(onRoomReady).toHaveBeenCalledTimes(1);
  });

  it("opens the Friends List modal in the lobby and creates a room + sends an invite", async () => {
    const user = userEvent.setup();
    const mockedGet = vi.mocked(http.get);
    const mockedPost = vi.mocked(http.post);

    mockedGet.mockResolvedValueOnce({
      data: {
        friends: [
          {
            id: "user_bob",
            name: "Bob",
            image: null,
            rating: 1320,
            since: "2026-01-01T00:00:00Z",
          },
        ],
        incoming: [],
        outgoing: [],
      },
    });

    mockedPost
      .mockResolvedValueOnce({
        data: {
          room: {
            code: "INV420",
            status: "waiting",
            hostColor: "white",
            timeControl: 300,
            increment: 0,
            hintsLimit: 0,
            takebackLimit: 0,
            hintReveal: "move",
            isUnrated: false,
          },
        },
      })
      .mockResolvedValueOnce({ data: { ok: true } });

    const onRoomReady = vi.fn();
    render(<FriendLobby session={AUTH_SESSION} onRoomReady={onRoomReady} />);

    await user.click(screen.getByRole("button", { name: /invite from friends list/i }));

    const dialog = await screen.findByRole("dialog", { name: /invite a friend/i });
    expect(mockedGet).toHaveBeenCalledWith("/api/friends");
    expect(await within(dialog).findByText("Bob")).toBeInTheDocument();
    expect(within(dialog).getByText("Elo 1320")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Invite Bob" }));

    await waitFor(() => {
      expect(mockedPost).toHaveBeenCalledTimes(2);
    });

    expect(mockedPost).toHaveBeenNthCalledWith(1, "/api/rooms", {
      timeControl: 300,
      increment: 0,
      hostColor: "white",
      rules: {
        hintsLimit: 0,
        takebackLimit: 0,
        hintReveal: "move",
      },
    });
    expect(mockedPost).toHaveBeenNthCalledWith(2, "/api/friends/user_bob/challenge", {
      roomCode: "INV420",
    });
    expect(onRoomReady).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog", { name: /invite a friend/i })).not.toBeInTheDocument();
  });
});

describe("MatchRulesPreview (shared read-only guest preview regression)", () => {
  it("renders rules read-only and invokes onJoinWithRules for authenticated guests", async () => {
    const user = userEvent.setup();
    const onJoinWithRules = vi.fn();

    render(
      <MatchRulesPreview
        preview={{
          code: "ROOM42",
          status: "waiting",
          hostName: "Alice",
          hostColor: "white",
          timeControl: 600,
          increment: 0,
          hintsLimit: 2,
          takebackLimit: 1,
          hintReveal: "piece",
          isUnrated: true,
        }}
        authenticated={true}
        onJoinWithRules={onJoinWithRules}
      />,
    );

    expect(screen.getByText("Unrated")).toBeInTheDocument();
    expect(screen.getByText("2 (Piece only)")).toBeInTheDocument();
    expect(screen.getByText("1 max")).toBeInTheDocument();
    expect(screen.getByText("Black")).toBeInTheDocument();

    // Pre-join guest preview must expose no editable toggles or quota buttons
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Hints mode" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /join with these rules/i }));
    expect(onJoinWithRules).toHaveBeenCalledTimes(1);
  });

  it("shows read-only rules plus ?next= redirect auth links for signed-out visitors", () => {
    render(
      <MatchRulesPreview
        preview={{
          code: "ROOM99",
          status: "waiting",
          hostName: "Bob",
          hostColor: "random",
          timeControl: 300,
          increment: 2,
          hintsLimit: 0,
          takebackLimit: 0,
          hintReveal: "move",
          isUnrated: false,
        }}
        authenticated={false}
        onJoinWithRules={vi.fn()}
      />,
    );

    expect(screen.getByText("Rated")).toBeInTheDocument();
    expect(screen.getByText("Random")).toBeInTheDocument();
    expect(screen.getAllByText("Off")).toHaveLength(2);

    const signInLink = screen.getByRole("link", { name: /sign in to join/i });
    const signUpLink = screen.getByRole("link", { name: /create account/i });
    expect(signInLink).toHaveAttribute(
      "href",
      "/sign-in?next=%2Fplay%3Fmode%3Dfriend%26room%3DROOM99",
    );
    expect(signUpLink).toHaveAttribute(
      "href",
      "/sign-up?next=%2Fplay%3Fmode%3Dfriend%26room%3DROOM99",
    );
  });
});
