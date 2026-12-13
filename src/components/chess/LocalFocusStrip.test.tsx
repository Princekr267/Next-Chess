import { beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { Profiler } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomChessGame } from "../CustomChessGame";
import { DEFAULT_GAME_SETTINGS } from "@/lib/game-settings";

const mockRequestHint = vi.fn();
const mockClearHint = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/play",
}));

vi.mock("@/lib/auth-client", () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
  },
}));

vi.mock("@/components/report/ReportProblemProvider", () => ({
  useReportProblem: () => ({ openReport: vi.fn() }),
}));

vi.mock("./useHintEngine", () => ({
  useHintEngine: () => ({
    hintMove: null,
    isLoading: false,
    error: null,
    requestHint: mockRequestHint,
    clearHint: mockClearHint,
  }),
}));

vi.mock("./MemoizedChessboard", () => ({
  MemoizedChessboard: ({
    orientation,
    onSquareClick,
  }: {
    orientation?: string;
    onSquareClick?: (args: { square: string }) => void;
  }) => (
    <div data-testid="mock-board" data-orientation={orientation ?? "white"}>
      {["e2", "e4", "e7", "e5"].map((sq) => (
        <button key={sq} type="button" onClick={() => onSquareClick?.({ square: sq })}>
          sq-{sq}
        </button>
      ))}
    </div>
  ),
}));

describe("FOCUS-F2-LOCAL dual strips, U2 undo, and faceToFace", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 390 });
    Object.defineProperty(window, "innerHeight", { writable: true, configurable: true, value: 844 });
    mockRequestHint.mockResolvedValue({ from: "g1", to: "f3" });
  });

  it("flips aria-disabled with turn, enforces U2 2-ply undo, shows disabled reasons, rotates only top strip on faceToFace, and avoids label ellipsis", async () => {
    const user = userEvent.setup();
    let renderCount = 0;

    render(
      <Profiler
        id="local-focus"
        onRender={() => {
          renderCount += 1;
        }}
      >
        <CustomChessGame gameMode="local" initialSettings={DEFAULT_GAME_SETTINGS} freshStart />
      </Profiler>,
    );

    // Enter Focus mode
    await user.click(screen.getAllByRole("button", { name: /^focus$/i })[0]);

    const topStrip = document.querySelector('[data-local-strip="black"]') as HTMLElement;
    const bottomStrip = document.querySelector('[data-local-strip="white"]') as HTMLElement;
    expect(topStrip).toBeInTheDocument();
    expect(bottomStrip).toBeInTheDocument();

    // Ensure no action label inside either strip uses truncate or text-ellipsis
    const stripButtons = document.querySelectorAll("[data-strip-action]");
    expect(stripButtons).toHaveLength(6);
    stripButtons.forEach((btn) => {
      expect(btn.getAttribute("class") ?? "").not.toMatch(/\b(truncate|text-ellipsis)\b/);
      btn.querySelectorAll("*").forEach((child) => {
        expect(child.getAttribute("class") ?? "").not.toMatch(/\b(truncate|text-ellipsis)\b/);
      });
    });

    const whiteUndo = document.querySelector('[data-strip-action="white-undo"]') as HTMLElement;
    const whiteHint = document.querySelector('[data-strip-action="white-hint"]') as HTMLElement;
    const blackUndo = document.querySelector('[data-strip-action="black-undo"]') as HTMLElement;
    const blackHint = document.querySelector('[data-strip-action="black-hint"]') as HTMLElement;

    // Start of game: White turn, 0 moves -> White Hint enabled, others disabled via aria-disabled
    expect(whiteHint).toHaveAttribute("aria-disabled", "false");
    expect(whiteUndo).toHaveAttribute("aria-disabled", "true");
    expect(blackHint).toHaveAttribute("aria-disabled", "true");
    expect(blackUndo).toHaveAttribute("aria-disabled", "true");

    // Tap disabled Black Hint -> shows reason without calling hint engine
    await user.click(blackHint);
    expect(screen.getByRole("status")).toHaveTextContent(/White's turn/i);
    expect(mockRequestHint).not.toHaveBeenCalled();

    // Tap disabled White Undo -> shows Nothing to undo
    await user.click(whiteUndo);
    expect(screen.getByRole("status")).toHaveTextContent(/Nothing to undo/i);

    // White uses a hint -> White Hint count drops 3 -> 2, Black stays 3
    await user.click(whiteHint);
    expect(mockRequestHint).toHaveBeenCalledTimes(1);
    expect(whiteHint).toHaveTextContent("2");
    expect(blackHint).toHaveTextContent("3");

    // Play 1. e4 (White)
    await user.click(screen.getByRole("button", { name: "sq-e2" }));
    await user.click(screen.getByRole("button", { name: "sq-e4" }));

    // Black turn (moves = 1): Black Hint enabled, Black Undo still disabled (Nothing to undo)
    expect(blackHint).toHaveAttribute("aria-disabled", "false");
    expect(blackUndo).toHaveAttribute("aria-disabled", "true");
    expect(whiteHint).toHaveAttribute("aria-disabled", "true");
    expect(whiteUndo).toHaveAttribute("aria-disabled", "true");

    // Play 1... e5 (Black) -> moves = 2, back to White's turn
    await user.click(screen.getByRole("button", { name: "sq-e7" }));
    await user.click(screen.getByRole("button", { name: "sq-e5" }));

    // U2: White Undo is now enabled; tapping it rolls back 2 plies (moves: 2 -> 0) and decrements White's count
    expect(whiteUndo).toHaveAttribute("aria-disabled", "false");
    expect(whiteUndo).toHaveTextContent("3");
    await user.click(whiteUndo);
    expect(whiteUndo).toHaveTextContent("2");
    expect(whiteUndo).toHaveAttribute("aria-disabled", "true");
    expect(document.querySelector('[data-strip-action="white-moves"]')).toHaveTextContent("0");

    // Open More menu at bottom-right & toggle Face-to-face -> only top strip rotates 180deg, board stays white
    await user.click(screen.getByRole("button", { name: /more options/i }));
    await user.click(screen.getByRole("menuitem", { name: /face-to-face: off/i }));

    expect(topStrip).toHaveAttribute("data-face-to-face", "true");
    expect(topStrip.className).toContain("rotate-180");
    expect(bottomStrip).toHaveAttribute("data-face-to-face", "false");
    expect(bottomStrip.className).not.toContain("rotate-180");
    expect(screen.getByTestId("mock-board")).toHaveAttribute("data-orientation", "white");

    // Open Moves bottom sheet via OverlayPortal
    await user.click(within(bottomStrip).getByRole("button", { name: /white: moves/i }));
    expect(screen.getByRole("region", { name: /move history drawer/i })).toBeInTheDocument();

    // Render count stayed bounded cleanly
    expect(renderCount).toBeLessThan(40);
  }, 15_000);
});
