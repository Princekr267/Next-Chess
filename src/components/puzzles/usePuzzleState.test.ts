import { act, renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAllPuzzles } from "@/lib/puzzles/catalog";
import { createEmptyPuzzleState, loadGuestPuzzleState } from "@/lib/puzzles/storage";

const { session, get, post, toastError } = vi.hoisted(() => ({
  session: { user: null as { id: string } | null },
  get: vi.fn(),
  post: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: session.user ? { user: session.user } : null, isPending: false }),
  },
}));
vi.mock("@/lib/http", () => ({ http: { get, post } }));
vi.mock("@/components/ui/toast", () => ({ useToast: () => ({ error: toastError }) }));

import { usePuzzleState } from "./usePuzzleState";

const puzzle = getAllPuzzles()[0];

async function open() {
  const view = renderHook(() => usePuzzleState());
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  return view;
}

describe("usePuzzleState", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    session.user = null;
  });

  it.each(["coach", "independent"] as const)("remembers a guest's %s solve after a reload", async (mode) => {
    const first = await open();
    let returned: unknown;
    await act(async () => {
      returned = await first.result.current.recordOutcome(puzzle.id, "solved_clean", { mode });
    });
    expect(returned).toEqual(loadGuestPuzzleState());
    first.unmount();

    const { state } = (await open()).result.current;
    expect(state.progressById[puzzle.id]).toMatchObject({ status: "solved", mode });
    expect(mode === "coach" ? state.coachSolvedCount : state.independentSolvedCount).toBe(1);
  });

  it("keeps a solve under the mode it was counted in when it is replayed in the other", async () => {
    const { result } = await open();
    await act(async () => {
      await result.current.recordOutcome(puzzle.id, "solved_clean", { mode: "coach" });
      await result.current.recordOutcome(puzzle.id, "solved_clean", { mode: "independent" });
    });
    expect(result.current.state).toMatchObject({ coachSolvedCount: 1, independentSolvedCount: 0 });
    expect(result.current.state.progressById[puzzle.id].mode).toBe("coach");
  });

  it("shows the account's progress after a signed-in solve", async () => {
    session.user = { id: "u1" };
    get.mockResolvedValue({ data: createEmptyPuzzleState() });
    const { result } = await open();
    post.mockResolvedValue({ data: { ...createEmptyPuzzleState(), coachSolvedCount: 1 } });
    await act(async () => {
      await result.current.recordOutcome(puzzle.id, "solved_clean", { mode: "coach" });
    });
    expect(result.current.state.coachSolvedCount).toBe(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  it("says so when a result cannot be saved or progress cannot be loaded", async () => {
    session.user = { id: "u1" };
    get.mockRejectedValue(new Error("down"));
    const { result } = await open();
    expect(toastError).toHaveBeenCalledWith("Could not load your puzzle progress", expect.anything());

    post.mockRejectedValue(new Error("down"));
    await act(async () => {
      await result.current.recordOutcome(puzzle.id, "solved_clean");
    });
    expect(toastError).toHaveBeenCalledWith("Your result was not saved", expect.anything());
  });
});
