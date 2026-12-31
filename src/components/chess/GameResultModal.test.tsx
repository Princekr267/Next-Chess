import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Chess } from "chess.js";
import {
  formatGameResultHeadline,
  formatGameResultReason,
  GameResultModal,
} from "./GameResultModal";

const mockPlaySound = vi.fn();
let mockReduceMotion = false;
let mockReduceEffects = false;

vi.mock("@/components/audio/AudioProvider", () => ({
  useSound: () => ({
    isMounted: true,
    playSound: mockPlaySound,
    playMoveSound: vi.fn(),
  }),
}));

vi.mock("@/components/motion/MotionProvider", () => ({
  useReduceMotionPreference: () => ({
    reduceMotion: mockReduceMotion,
    setReduceMotion: vi.fn(),
    toggleReduceMotion: vi.fn(),
    hasAppMounted: true,
  }),
}));

vi.mock("@/components/themes/ThemeProvider", () => ({
  useTheme: () => ({
    isMounted: true,
    themeId: "classic",
    reduceEffects: mockReduceEffects,
  }),
}));

describe("formatGameResultHeadline", () => {
  it("formats headlines for Bot, Online, and Local modes", () => {
    expect(formatGameResultHeadline({ mode: "bot", outcome: "win" })).toBe("You Win!");
    expect(formatGameResultHeadline({ mode: "bot", outcome: "loss" })).toBe("You Lose");
    expect(formatGameResultHeadline({ mode: "bot", outcome: "draw" })).toBe("Draw");

    expect(formatGameResultHeadline({ mode: "online", outcome: "win" })).toBe("You Win!");
    expect(formatGameResultHeadline({ mode: "online", outcome: "loss" })).toBe("You Lose");
    expect(formatGameResultHeadline({ mode: "online", outcome: "draw" })).toBe("Draw");
    expect(formatGameResultHeadline({ mode: "online", outcome: "abandoned" })).toBe(
      "Match Abandoned",
    );

    expect(
      formatGameResultHeadline({ mode: "local", outcome: "win", winnerColor: "white" }),
    ).toBe("White Wins!");
    expect(
      formatGameResultHeadline({ mode: "local", outcome: "win", winnerColor: "black" }),
    ).toBe("Black Wins!");
    expect(formatGameResultHeadline({ mode: "local", outcome: "draw" })).toBe("Draw");
  });
});

describe("formatGameResultReason", () => {
  it("formats every canonical and human-readable end reason", () => {
    expect(formatGameResultReason("checkmate")).toBe("by checkmate");
    expect(formatGameResultReason("stalemate")).toBe("by stalemate");
    expect(formatGameResultReason("insufficient_material")).toBe("by insufficient material");
    expect(formatGameResultReason("threefold_repetition")).toBe("by threefold repetition");
    expect(formatGameResultReason("fifty_move")).toBe("by fifty-move rule");
    expect(formatGameResultReason("draw_agreement")).toBe("by agreement");
    expect(formatGameResultReason("resignation")).toBe("by resignation");
    expect(formatGameResultReason("opponent_resignation")).toBe("by resignation");
    expect(formatGameResultReason("timeout")).toBe("by timeout");
    expect(formatGameResultReason("abandoned")).toBe("by inactivity");

    expect(formatGameResultReason("Draw by 50-move rule.")).toBe("by fifty-move rule");
    expect(formatGameResultReason("Draw agreed mutually between A and B")).toBe(
      "by agreement",
    );
    expect(formatGameResultReason("You resigned.")).toBe("by resignation");
  });

  it("disambiguates stalemate_or_repetition using the chess.js position", () => {
    const stalemate = new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1");
    expect(formatGameResultReason("stalemate_or_repetition", stalemate)).toBe("by stalemate");

    const loneKings = new Chess("7k/8/8/8/8/8/8/K7 w - - 0 1");
    expect(formatGameResultReason("stalemate_or_repetition", loneKings)).toBe(
      "by insufficient material",
    );

    expect(formatGameResultReason("stalemate_or_repetition", null)).toBe("by draw rule");
  });
});

describe("GameResultModal", () => {
  beforeEach(() => {
    mockPlaySound.mockClear();
    mockReduceMotion = false;
    mockReduceEffects = false;
    window.sessionStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("renders win state with confetti, full sr-only title, rating change, and >=44px buttons", () => {
    vi.useFakeTimers();
    render(
      <GameResultModal
        mode="online"
        outcome="win"
        reason="checkmate"
        gameKey="ROOM1"
        ratingChange={{ before: 1200, after: 1216 }}
        isSignedIn
        saveStatus="saved"
        onPrimaryAction={vi.fn()}
        onRematch={vi.fn()}
        onAnalyze={vi.fn()}
      />,
    );

    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(screen.getByText("You Win!")).toBeInTheDocument();
    expect(screen.getByText("by checkmate")).toBeInTheDocument();
    expect(screen.getByTestId("game-result-rating")).toHaveTextContent("1200 → 1216");
    expect(screen.getByTestId("game-result-rating")).toHaveTextContent("(+16)");
    expect(dialog.querySelector(".grm-confetti")).not.toBeNull();
    expect(mockPlaySound).toHaveBeenCalledTimes(1);
    expect(mockPlaySound).toHaveBeenCalledWith("gameWin");

    for (const btn of screen.getAllByRole("button")) {
      expect(btn.className).toContain("min-h-[44px]");
    }

    // Confetti cleans up after burst finishes
    act(() => {
      vi.advanceTimersByTime(1700);
    });
    expect(dialog.querySelector(".grm-confetti")).toBeNull();
  });

  it("shows no confetti on loss or draw, and stays silent on abandoned", () => {
    const { rerender } = render(
      <GameResultModal
        mode="bot"
        outcome="loss"
        reason="resignation"
        gameKey="BOT-LOSS"
        onPrimaryAction={vi.fn()}
      />,
    );
    expect(screen.getByText("You Lose")).toBeInTheDocument();
    expect(screen.getByRole("dialog").querySelector(".grm-confetti")).toBeNull();
    expect(mockPlaySound).toHaveBeenLastCalledWith("gameLose");

    rerender(
      <GameResultModal
        mode="online"
        outcome="draw"
        reason="stalemate"
        gameKey="ONLINE-DRAW"
        onPrimaryAction={vi.fn()}
      />,
    );
    expect(screen.getByText("Draw")).toBeInTheDocument();
    expect(screen.getByRole("dialog").querySelector(".grm-confetti")).toBeNull();
    expect(mockPlaySound).toHaveBeenLastCalledWith("gameDraw");

    mockPlaySound.mockClear();
    rerender(
      <GameResultModal
        mode="online"
        outcome="abandoned"
        reason="abandoned"
        gameKey="ONLINE-ABANDONED"
        onPrimaryAction={vi.fn()}
      />,
    );
    expect(screen.getByText("Match Abandoned")).toBeInTheDocument();
    expect(screen.getByText("by inactivity")).toBeInTheDocument();
    expect(mockPlaySound).not.toHaveBeenCalled();
  });

  it("renders title instantly with no confetti under reduceMotion and reduceEffects", () => {
    mockReduceMotion = true;
    const { unmount } = render(
      <GameResultModal
        mode="local"
        outcome="win"
        winnerColor="black"
        reason="checkmate"
        gameKey="LOCAL-RM"
        onPrimaryAction={vi.fn()}
      />,
    );

    expect(screen.getAllByText("Black Wins!")).toHaveLength(2);
    expect(screen.getByRole("dialog").querySelector(".grm-confetti")).toBeNull();
    unmount();

    mockReduceMotion = false;
    mockReduceEffects = true;
    render(
      <GameResultModal
        mode="local"
        outcome="win"
        winnerColor="white"
        reason="checkmate"
        gameKey="LOCAL-RE"
        onPrimaryAction={vi.fn()}
      />,
    );
    expect(screen.getAllByText("White Wins!")).toHaveLength(2);
    expect(screen.getByRole("dialog").querySelector(".grm-confetti")).toBeNull();
  });

  it("opens only once per finished game, stays closed on re-render/refresh, and resets on a new gameKey", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <GameResultModal
        mode="online"
        outcome="win"
        reason="timeout"
        gameKey="ROOM-ONCE"
        onPrimaryAction={vi.fn()}
      />,
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /view board/i }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Repeated re-renders / polling updates for the same finished game must NOT reopen it
    rerender(
      <GameResultModal
        mode="online"
        outcome="win"
        reason="timeout"
        gameKey="ROOM-ONCE"
        ratingChange={{ before: 1200, after: 1212 }}
        onPrimaryAction={vi.fn()}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // Fresh mount with the same gameKey (refresh) must NOT reopen it
    const { unmount } = render(
      <GameResultModal
        mode="online"
        outcome="win"
        reason="timeout"
        gameKey="ROOM-ONCE"
        onPrimaryAction={vi.fn()}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    unmount();

    // New game resets and opens cleanly
    rerender(
      <GameResultModal
        mode="online"
        outcome="loss"
        reason="checkmate"
        gameKey="ROOM-SECOND"
        onPrimaryAction={vi.fn()}
      />,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("You Lose")).toBeInTheDocument();
  });

  it("does not open when alreadyFinishedOnMount is true", () => {
    render(
      <GameResultModal
        mode="online"
        outcome="win"
        reason="checkmate"
        gameKey="ROOM-REFRESH"
        alreadyFinishedOnMount
        onPrimaryAction={vi.fn()}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(mockPlaySound).not.toHaveBeenCalled();
  });

  it("closes on Escape", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <GameResultModal
        mode="bot"
        outcome="win"
        reason="checkmate"
        gameKey="BOT-ESC"
        onPrimaryAction={vi.fn()}
        onClose={onClose}
      />,
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
