import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http } from "@/lib/http";
import { THEME_VOICES } from "@/lib/themes/voice";
import { OnlineChessGame, type OnlineRoomState } from "./OnlineChessGame";

vi.mock("@/lib/http", () => ({ http: { get: vi.fn(), post: vi.fn() } }));
vi.mock("@/lib/pusher-client", () => ({ getPusherClient: () => null }));
vi.mock("react-chessboard", () => ({ Chessboard: () => <div /> }));
vi.mock("./useOpening", () => ({ useOpening: () => null }));

const get = vi.mocked(http.get);
const post = vi.mocked(http.post);

const ROOM: OnlineRoomState = {
  code: "HUGM7Z",
  hostUserId: "a",
  hostName: "Alice",
  guestUserId: "b",
  guestName: "Bob",
  hostColor: "white",
  timeControl: 0,
  increment: 0,
  currentFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
  whiteTimeMs: null,
  blackTimeMs: null,
  status: "in_progress",
  version: 1,
};
const { resultWin, resultLoss, resultDraw } = THEME_VOICES.classic;

function play(room: Partial<OnlineRoomState> = {}) {
  render(
    <OnlineChessGame
      roomCode="HUGM7Z"
      initialRoom={{ ...ROOM, ...room }}
      myRole="host"
      myColor="white"
      session={{ user: { id: "a", name: "Alice" } }}
      onExit={vi.fn()}
    />,
  );
}

/** A server that answers only when told to. */
function slowPost() {
  const waiting: Array<{ url: string; ok: (data: unknown) => void; fail: (e: unknown) => void }> = [];
  post.mockImplementation(
    (url: string) =>
      new Promise((resolve, reject) => {
        waiting.push({ url, ok: (data) => resolve({ data } as never), fail: reject });
      }),
  );
  return waiting;
}

async function resign() {
  const user = userEvent.setup();
  await user.click(screen.getAllByRole("button", { name: /^resign$/i })[0]);
  await user.click(screen.getAllByRole("button", { name: /^confirm/i })[0]);
  return user;
}

describe("ending an online game", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.sessionStorage.clear();
    get.mockResolvedValue({ data: {} } as never);
  });

  it("shows a resignation before the server answers, and sends it once", async () => {
    const calls = slowPost();
    play();
    await resign();
    expect(screen.getAllByText(resultLoss).length).toBeGreaterThan(0);
    for (const button of screen.queryAllByRole("button", { name: /^(resign|confirm)/i })) {
      expect(button).toBeDisabled();
    }
    await act(async () => calls[0].ok({ ok: true }));
    expect(calls).toHaveLength(1);
    expect(screen.getAllByText(resultLoss).length).toBeGreaterThan(0);
  });

  it("shows an accepted draw at once, then saves it after the server agrees", async () => {
    const calls = slowPost();
    play({ drawOfferBy: "black" });
    await userEvent.setup().click(screen.getAllByRole("button", { name: "Accept" })[0]);
    expect(screen.getAllByText(resultDraw).length).toBeGreaterThan(0);
    expect(calls.map((c) => c.url)).toEqual(["/api/rooms/HUGM7Z/event"]);
    await act(async () => calls[0].ok({ ok: true }));
    await waitFor(() => expect(calls[1]?.url).toBe("/api/rooms/HUGM7Z/finish"));
  });

  it("takes the draw back and says why when the offer is gone", async () => {
    const calls = slowPost();
    play({ drawOfferBy: "black" });
    await userEvent.setup().click(screen.getAllByRole("button", { name: "Accept" })[0]);
    await act(async () => calls[0].fail({ response: { data: { error: "No pending draw offer" } } }));
    expect(screen.queryByText(resultDraw)).not.toBeInTheDocument();
    expect(calls).toHaveLength(1);
  });

  it("waits out a clock the server has not finished yet, then shows the server's result", async () => {
    const calls = slowPost();
    play({ timeControl: 60, whiteTimeMs: 60_000, blackTimeMs: 150, currentFen: "7k/5q2/8/8/8/8/8/K7 b - - 0 1" });
    await waitFor(() => expect(calls).toHaveLength(1));
    await act(async () => calls[0].fail({ response: { status: 409, data: { error: "x", retryAfterMs: 20 } } }));
    await waitFor(() => expect(calls).toHaveLength(2));
    await act(async () => calls[1].ok({ ok: true, result: "draw", reason: "insufficient_material" }));
    expect((await screen.findAllByText(resultDraw)).length).toBeGreaterThan(0);
    expect(screen.queryByText(resultWin)).not.toBeInTheDocument();
  });

  it("claims the win when the page opens on a clock that already ran out", async () => {
    const calls = slowPost();
    play({ timeControl: 60, whiteTimeMs: 9_000, blackTimeMs: 0, currentFen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1" });
    await waitFor(() => expect(calls.map((c) => c.url)).toEqual(["/api/rooms/HUGM7Z/finish"]));
    await act(async () => calls[0].ok({ ok: true, result: "white", reason: "timeout" }));
    expect((await screen.findAllByText(resultWin)).length).toBeGreaterThan(0);
    expect(calls).toHaveLength(1);
  });

  it("says why a game did not count", async () => {
    const calls = slowPost();
    play();
    await resign();
    await act(async () => calls[0].ok({ ok: true, unratedReason: "unverified" }));
    expect((await screen.findAllByText(/verified their email/i)).length).toBeGreaterThan(0);
  });

  it("shows the saved result when the other player ended the game first", async () => {
    const calls = slowPost();
    play();
    get.mockResolvedValue({
      data: { room: { ...ROOM, status: "completed", result: "white", resultReason: "resignation" } },
    } as never);
    await resign();
    await act(async () => calls[0].ok({ ok: true, alreadyCompleted: true }));
    expect((await screen.findAllByText(resultWin)).length).toBeGreaterThan(0);
    expect(screen.queryByText(resultLoss)).not.toBeInTheDocument();
  });

  it("auto-cancels a sent draw offer after 10 seconds and notifies the server", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      post.mockResolvedValue({ data: { ok: true } } as never);
      play({ drawOfferBy: "white" });

      expect(screen.getAllByRole("button", { name: /offered/i })[0]).toBeDisabled();

      await act(async () => {
        vi.advanceTimersByTime(10_000);
      });

      expect(post).toHaveBeenCalledWith("/api/rooms/HUGM7Z/event", { type: "draw-cancel" });
      expect(screen.getAllByRole("button", { name: /draw/i })[0]).not.toBeDisabled();
    } finally {
      vi.useRealTimers();
    }
  });
});
