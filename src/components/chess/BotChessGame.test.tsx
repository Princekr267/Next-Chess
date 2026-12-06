import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { DifficultyId } from "@/lib/engine/difficulty";
import type { EngineSearchResult } from "@/lib/engine/StockfishEngine";
import { BUILTIN_PRESETS } from "@/lib/game-settings";
import { BotChessGame, type BotEngine } from "./BotChessGame";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: pushMock,
  }),
  usePathname: () => "/play",
}));

vi.mock("react-chessboard", () => ({
  Chessboard: ({
    options,
  }: {
    options: {
      position: string;
      boardOrientation: "white" | "black";
      onSquareClick?: (args: { square: string }) => void;
    };
  }) => (
    <div data-testid="mock-chessboard" data-fen={options.position} data-orientation={options.boardOrientation}>
      <button type="button" onClick={() => options.onSquareClick?.({ square: "e2" })}>
        click-e2
      </button>
      <button type="button" onClick={() => options.onSquareClick?.({ square: "e4" })}>
        click-e4
      </button>
    </div>
  ),
}));

class FakeBotEngine implements BotEngine {
  initCalls = 0;
  destroyCalls = 0;
  stopCalls = 0;
  searches: Array<{ fen: string; difficulty: DifficultyId }> = [];

  private readonly handler: (fen: string, difficulty: DifficultyId) => Promise<EngineSearchResult>;
  private readonly shouldFailInit: boolean;

  constructor(
    handler?: (fen: string, difficulty: DifficultyId) => Promise<EngineSearchResult>,
    shouldFailInit = false,
  ) {
    this.handler =
      handler ??
      (async () => ({
        move: { from: "e7", to: "e5", uci: "e7e5" },
        scoreCp: 15,
      }));
    this.shouldFailInit = shouldFailInit;
  }

  async init(): Promise<void> {
    this.initCalls += 1;
    if (this.shouldFailInit) {
      throw new Error("WASM load failed");
    }
  }

  async getBestMove(fen: string, { difficulty }: { difficulty: DifficultyId }): Promise<EngineSearchResult> {
    this.searches.push({ fen, difficulty });
    return this.handler(fen, difficulty);
  }

  stop(): void {
    this.stopCalls += 1;
  }

  destroy(): void {
    this.destroyCalls += 1;
  }
}

describe("BotChessGame", () => {
  beforeEach(() => {
    pushMock.mockReset();
    window.localStorage.clear();
  });

  it("initializes engine on mount and destroys it on unmount", async () => {
    const fakeEngine = new FakeBotEngine();
    const { unmount } = render(
      <BotChessGame
        session={null}
        createEngine={() => fakeEngine}
        minThinkDelayMs={0}
      />,
    );

    await waitFor(() => {
      expect(fakeEngine.initCalls).toBe(1);
      expect(screen.getAllByText("Your Turn").length).toBeGreaterThan(0);
    });

    unmount();
    expect(fakeEngine.destroyCalls).toBe(1);
  });

  it("plays a player move and automatically requests the bot's reply", async () => {
    const fakeEngine = new FakeBotEngine(async () => ({
      move: { from: "e7", to: "e5", uci: "e7e5" },
      scoreCp: -25,
    }));
    const user = userEvent.setup();

    render(
      <BotChessGame
        session={{ user: { id: "u1", name: "Prince" } }}
        createEngine={() => fakeEngine}
        minThinkDelayMs={0}
      />,
    );

    await waitFor(() => expect(fakeEngine.initCalls).toBe(1));

    // Player clicks e2 -> e4
    await user.click(screen.getByText("click-e2"));
    await user.click(screen.getByText("click-e4"));

    // Bot replies with e7 -> e5
    await waitFor(() => {
      expect(fakeEngine.searches).toHaveLength(1);
      expect(fakeEngine.searches[0].difficulty).toBe("medium");
      expect(screen.getByTestId("mock-chessboard")).toHaveAttribute(
        "data-fen",
        "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
      );
    });
  });

  it("uses full strength when requesting a hint", async () => {
    const fakeEngine = new FakeBotEngine(async (_fen, difficulty) => ({
      move: { from: "d2", to: "d4", uci: "d2d4" },
      scoreCp: difficulty === "full" ? 35 : 10,
    }));
    const user = userEvent.setup();

    render(
      <BotChessGame
        session={null}
        createEngine={() => fakeEngine}
        minThinkDelayMs={0}
      />,
    );

    await waitFor(() => expect(fakeEngine.initCalls).toBe(1));

    const hintButtons = screen.getAllByRole("button", { name: /hint/i });
    await user.click(hintButtons[0]);

    await waitFor(() => {
      expect(fakeEngine.searches).toHaveLength(1);
      expect(fakeEngine.searches[0].difficulty).toBe("full");
      expect(screen.getByText(/Hint: d2 → d4/)).toBeInTheDocument();
    });
  });

  it("triggers White's opening bot move when starting as Black", async () => {
    const fakeEngine = new FakeBotEngine(async () => ({
      move: { from: "e2", to: "e4", uci: "e2e4" },
      scoreCp: 30,
    }));

    render(
      <BotChessGame
        session={null}
        initialPlayerColor="black"
        createEngine={() => fakeEngine}
        minThinkDelayMs={0}
      />,
    );

    await waitFor(() => {
      expect(fakeEngine.initCalls).toBe(1);
      expect(screen.getByTestId("mock-chessboard")).toHaveAttribute("data-orientation", "black");
      expect(fakeEngine.searches).toHaveLength(1);
      expect(screen.getByTestId("mock-chessboard")).toHaveAttribute(
        "data-fen",
        "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1",
      );
    });
  });

  it("shows an error banner when Stockfish fails to initialize", async () => {
    const failingEngine = new FakeBotEngine(undefined, true);

    render(
      <BotChessGame
        session={null}
        createEngine={() => failingEngine}
        minThinkDelayMs={0}
      />,
    );

    await waitFor(() => {
      expect(screen.getByText(/WASM load failed/)).toBeInTheDocument();
    });
  });

  it("enforces Master preset and decrements limited hint counts cleanly with read-only rules sheet", async () => {
    const fakeEngine = new FakeBotEngine(async () => ({
      move: { from: "d2", to: "d4", uci: "d2d4" },
      scoreCp: 35,
    }));
    const user = userEvent.setup();
    const standardSettings = BUILTIN_PRESETS.find((p) => p.id === "standard")!.settings;
    const masterSettings = BUILTIN_PRESETS.find((p) => p.id === "master")!.settings;

    const { rerender } = render(
      <BotChessGame
        session={null}
        initialSettings={standardSettings}
        createEngine={() => fakeEngine}
        minThinkDelayMs={0}
      />,
    );

    await waitFor(() => expect(fakeEngine.initCalls).toBe(1));

    // Standard preset starts with 3 hints -> using one decrements to 2 left
    const hintBtn = screen.getAllByRole("button", { name: /hint \(3 left\)/i })[0];
    await user.click(hintBtn);
    await waitFor(() => {
      expect(screen.getAllByRole("button", { name: /hint \(2 left\)/i })[0]).toBeInTheDocument();
    });

    // Open read-only Rules sheet during gameplay
    await user.click(screen.getAllByRole("button", { name: /view active match rules/i })[0]);
    expect(screen.getByRole("dialog")).toHaveTextContent(/Active Match Rules/i);
    await user.click(screen.getByRole("button", { name: /close active rules sheet/i }));

    // Re-render with Master preset -> Hint & Undo disabled
    rerender(
      <BotChessGame
        session={null}
        initialSettings={masterSettings}
        createEngine={() => fakeEngine}
        minThinkDelayMs={0}
      />,
    );

    expect(screen.getAllByRole("button", { name: /hint \(off\)/i })[0]).toBeDisabled();
    expect(screen.getAllByRole("button", { name: /undo \(off\)/i })[0]).toBeDisabled();
  });
});
