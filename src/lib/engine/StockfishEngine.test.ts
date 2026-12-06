import { describe, it, expect } from "vitest";
import { StockfishEngine, type UciWorker } from "./StockfishEngine";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/**
 * Tiny in-memory fake Worker for unit tests.
 * Records every UCI command sent to it and lets the test drive Stockfish replies.
 */
class FakeWorker implements UciWorker {
  posted: string[] = [];
  terminateCalls = 0;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  onerror: ((event: { message?: string }) => void) | null = null;

  private readonly onPost?: (cmd: string, worker: FakeWorker) => void;

  constructor(onPost?: (cmd: string, worker: FakeWorker) => void) {
    this.onPost = onPost;
  }

  postMessage(message: string): void {
    this.posted.push(message);
    this.onPost?.(message, this);
  }

  terminate(): void {
    this.terminateCalls += 1;
  }

  emitMessage(line: string): void {
    this.onmessage?.({ data: line });
  }

  emitError(message: string): void {
    this.onerror?.({ message });
  }
}

/** Creates a FakeWorker that automatically completes the UCI init handshake. */
function createAutoInitFakeWorker(
  onGo?: (cmd: string, worker: FakeWorker) => void,
): FakeWorker {
  return new FakeWorker((cmd, worker) => {
    if (cmd === "uci") {
      queueMicrotask(() => worker.emitMessage("uciok"));
    } else if (cmd === "isready") {
      queueMicrotask(() => worker.emitMessage("readyok"));
    } else if (cmd.startsWith("go ")) {
      onGo?.(cmd, worker);
    }
  });
}

describe("StockfishEngine", () => {
  it("completes the uci -> uciok -> isready -> readyok init handshake", async () => {
    const worker = createAutoInitFakeWorker();
    const engine = new StockfishEngine({ workerFactory: () => worker });

    await engine.init();

    expect(worker.posted).toEqual(["uci", "isready"]);

    // Calling init() again after ready should be a safe no-op.
    await engine.init();
    expect(worker.posted).toEqual(["uci", "isready"]);

    engine.destroy();
  });

  it("rejects init() on timeout and terminates the worker", async () => {
    const worker = new FakeWorker(); // never replies to "uci"
    const engine = new StockfishEngine({
      workerFactory: () => worker,
      initTimeoutMs: 25,
    });

    await expect(engine.init()).rejects.toThrow(/timed out/i);
    expect(worker.terminateCalls).toBe(1);
  });

  it("rejects init() if the worker emits an error", async () => {
    const worker = new FakeWorker((cmd, w) => {
      if (cmd === "uci") {
        queueMicrotask(() => w.emitError("WASM failed to load"));
      }
    });
    const engine = new StockfishEngine({ workerFactory: () => worker });

    await expect(engine.init()).rejects.toThrow(/WASM failed to load/);
    expect(worker.terminateCalls).toBe(1);
  });

  it("sends options, position, and go, and resolves with the last score and bestmove", async () => {
    const worker = createAutoInitFakeWorker((_cmd, w) => {
      queueMicrotask(() => {
        w.emitMessage("info depth 1 score cp 15 pv e2e4");
        w.emitMessage("info depth 2 score cp 32 pv e2e4 e7e5");
        w.emitMessage("bestmove e2e4 ponder e7e5");
      });
    });

    const engine = new StockfishEngine({ workerFactory: () => worker });
    await engine.init();

    const result = await engine.getBestMove(START_FEN, { difficulty: "medium" });

    expect(result).toEqual({
      move: { from: "e2", to: "e4", uci: "e2e4" },
      scoreCp: 32,
    });

    // Verify option commands, position, and go were sent in order.
    expect(worker.posted).toEqual([
      "uci",
      "isready",
      "setoption name UCI_LimitStrength value true",
      "setoption name Skill Level value 20",
      "setoption name UCI_Elo value 1450",
      `position fen ${START_FEN}`,
      "go movetime 400",
    ]);

    engine.destroy();
  });

  it("returns mate score when the latest info line is a mate evaluation", async () => {
    const worker = createAutoInitFakeWorker((_cmd, w) => {
      queueMicrotask(() => {
        w.emitMessage("info depth 4 score cp 500 pv d1h5");
        w.emitMessage("info depth 6 score mate 1 pv d1h5");
        w.emitMessage("bestmove d1h5");
      });
    });

    const engine = new StockfishEngine({ workerFactory: () => worker });
    await engine.init();

    const result = await engine.getBestMove(START_FEN, { difficulty: "full" });
    expect(result).toEqual({
      move: { from: "d1", to: "h5", uci: "d1h5" },
      mate: 1,
    });

    engine.destroy();
  });

  it("rejects search on timeout and sends stop to the worker", async () => {
    const worker = createAutoInitFakeWorker(); // never sends bestmove
    const engine = new StockfishEngine({
      workerFactory: () => worker,
      searchTimeoutMs: 25,
    });
    await engine.init();

    await expect(
      engine.getBestMove(START_FEN, { difficulty: "hard" }),
    ).rejects.toThrow(/timed out/i);

    expect(worker.posted).toContain("stop");
    engine.destroy();
  });

  it("terminates the worker and rejects a running search when destroy() is called", async () => {
    const worker = createAutoInitFakeWorker(); // never sends bestmove
    const engine = new StockfishEngine({ workerFactory: () => worker });
    await engine.init();

    const searchPromise = engine.getBestMove(START_FEN, { difficulty: "easy" });
    engine.destroy();

    await expect(searchPromise).rejects.toThrow(/destroyed/i);
    expect(worker.terminateCalls).toBe(1);
  });

  it("is safe to call destroy() twice (e.g. React Strict Mode)", async () => {
    const worker = createAutoInitFakeWorker();
    const engine = new StockfishEngine({ workerFactory: () => worker });
    await engine.init();

    engine.destroy();
    engine.destroy();

    expect(worker.terminateCalls).toBe(1);
  });

  it("rejects a second simultaneous search without sending commands mid-search", async () => {
    let finishFirstSearch: (() => void) | null = null;
    const worker = createAutoInitFakeWorker((_cmd, w) => {
      finishFirstSearch = () => {
        w.emitMessage("info depth 2 score cp 20 pv d2d4");
        w.emitMessage("bestmove d2d4");
      };
    });

    const engine = new StockfishEngine({ workerFactory: () => worker });
    await engine.init();

    const firstSearch = engine.getBestMove(START_FEN, { difficulty: "beginner" });
    const countAfterFirstStart = worker.posted.length;

    // Second search while first is still running must reject and send nothing.
    await expect(
      engine.getBestMove(START_FEN, { difficulty: "full" }),
    ).rejects.toThrow(/already running/i);
    expect(worker.posted.length).toBe(countAfterFirstStart);

    // Finish the first search cleanly and confirm it still resolves.
    finishFirstSearch!();
    await expect(firstSearch).resolves.toEqual({
      move: { from: "d2", to: "d4", uci: "d2d4" },
      scoreCp: 20,
    });

    engine.destroy();
  });

  it("supports stop() to end an active search early", async () => {
    const worker = createAutoInitFakeWorker((_cmd, w) => {
      w.emitMessage("info depth 3 score cp 12 pv c2c4");
    });

    const engine = new StockfishEngine({ workerFactory: () => worker });
    await engine.init();

    const searchPromise = engine.getBestMove(START_FEN, { difficulty: "expert" });
    engine.stop();
    expect(worker.posted[worker.posted.length - 1]).toBe("stop");

    worker.emitMessage("bestmove c2c4");
    await expect(searchPromise).resolves.toEqual({
      move: { from: "c2", to: "c4", uci: "c2c4" },
      scoreCp: 12,
    });

    // Calling stop() when idle should be a safe no-op.
    const lengthBeforeIdleStop = worker.posted.length;
    engine.stop();
    expect(worker.posted.length).toBe(lengthBeforeIdleStop);

    engine.destroy();
  });

  it("supports an optional GoLimit override (movetime or depth) without affecting preset options", async () => {
    const worker = createAutoInitFakeWorker((_cmd, w) => {
      queueMicrotask(() => {
        w.emitMessage("info depth 10 score cp 44 pv e2e4");
        w.emitMessage("bestmove e2e4");
      });
    });

    const engine = new StockfishEngine({ workerFactory: () => worker });
    await engine.init();

    await engine.getBestMove(START_FEN, {
      difficulty: "full",
      limit: { type: "movetime", movetimeMs: 120 },
    });
    expect(worker.posted).toContain("go movetime 120");
    expect(worker.posted).toContain("setoption name UCI_LimitStrength value false");

    await engine.getBestMove(START_FEN, {
      difficulty: "full",
      limit: { type: "depth", depth: 8 },
    });
    expect(worker.posted).toContain("go depth 8");

    engine.destroy();
  });
});
