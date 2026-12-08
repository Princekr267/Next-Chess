import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "@/lib/http";
import { OnlineChessGame, type OnlineRoomState } from "./OnlineChessGame";

vi.mock("@/lib/http", () => ({
  http: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

vi.mock("@/lib/pusher-client", () => ({
  getPusherClient: () => null,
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

vi.mock("react-chessboard", () => ({
  Chessboard: () => <div data-testid="mock-chessboard" />,
}));

vi.mock("./useOpening", () => ({
  useOpening: () => null,
}));

vi.mock("./useHintEngine", () => ({
  useHintEngine: () => ({
    hintMove: null,
    isLoading: false,
    error: null,
    requestHint: vi.fn(),
    clearHint: vi.fn(),
  }),
}));

const WAITING_ROOM: OnlineRoomState = {
  code: "HUGM7Z",
  hostUserId: "user_host",
  hostName: "Alice",
  hostColor: "white",
  timeControl: 300,
  increment: 0,
  currentFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  whiteTimeMs: 300000,
  blackTimeMs: 300000,
  status: "waiting",
  hintsLimit: 0,
  takebackLimit: 0,
  hintReveal: "move",
};

describe("OnlineChessGame waiting room", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("hides the room code by default, toggles Show/Hide Code, and challenges a friend from the side panel", async () => {
    const user = userEvent.setup();
    const mockedGet = vi.mocked(http.get);
    const mockedPost = vi.mocked(http.post);

    mockedGet.mockResolvedValue({
      data: {
        friends: [
          {
            id: "user_prince",
            name: "Prince",
            image: null,
            rating: 1281,
            since: "2026-01-01T00:00:00Z",
          },
        ],
      },
    });
    mockedPost.mockResolvedValue({ data: { ok: true } });

    render(
      <OnlineChessGame
        roomCode="HUGM7Z"
        initialRoom={WAITING_ROOM}
        myRole="host"
        myColor="white"
        session={{ user: { id: "user_host", name: "Alice" } }}
        onExit={vi.fn()}
      />,
    );

    // Code is masked by default
    const hiddenContainer = screen.getByLabelText("Room code hidden");
    expect(within(hiddenContainer).getAllByText("•")).toHaveLength(6);
    expect(screen.queryByText("H")).not.toBeInTheDocument();

    // Show Code reveals characters; Hide Code masks again
    await user.click(screen.getByRole("button", { name: /show room code/i }));
    const visibleContainer = screen.getByLabelText("Room code HUGM7Z");
    for (const ch of "HUGM7Z") {
      expect(within(visibleContainer).getByText(ch)).toBeInTheDocument();
    }

    await user.click(screen.getByRole("button", { name: /hide room code/i }));
    expect(within(screen.getByLabelText("Room code hidden")).getAllByText("•")).toHaveLength(6);

    // Friend panel loads friends and challenges in one tap
    const aside = await screen.findByRole("complementary", { name: /invite a friend directly/i });
    expect(await within(aside).findByText("Prince")).toBeInTheDocument();
    expect(within(aside).getByText("Elo 1281")).toBeInTheDocument();

    await user.click(within(aside).getByRole("button", { name: "Challenge Prince" }));

    await waitFor(() => {
      expect(mockedPost).toHaveBeenCalledWith("/api/friends/user_prince/challenge", {
        roomCode: "HUGM7Z",
      });
    });

    expect(await within(aside).findByRole("button", { name: /sent challenge to Prince/i })).toBeInTheDocument();
  });
});
