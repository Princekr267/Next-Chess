import { DIFFICULTY_CONFIGS, toUciOptionCommands, type DifficultyId } from "./difficulty";
import {
  buildGoCommand,
  buildPositionCommand,
  parseBestMove,
  parseInfoScore,
  type GoLimit,
  type UciMove,
  type UciScore,
} from "./uci";

/**
 * Static path under /public where `npm run copy-engine` places the
 * Stockfish lite single-threaded WebAssembly worker and .wasm binary.
 */
export const DEFAULT_ENGINE_WORKER_URL = "/engine/stockfish-19-lite-single.js";

/**
 * Minimal subset of the browser's `Worker` interface used by `StockfishEngine`.
 * Defining this interface lets unit tests inject a tiny fake worker without
 * needing `any` or mocking unrelated DOM Worker methods.
 */
export interface UciWorker {
  postMessage(message: string): void;
  terminate(): void;
  onmessage: ((event: { data: unknown }) => void) | null;
  onerror: ((event: { message?: string }) => void) | null;
}

export type WorkerFactory = () => UciWorker;

export interface StockfishEngineOptions {
  /** Custom worker factory (defaults to creating a browser Web Worker). */
  workerFactory?: WorkerFactory;
  /** Max time to wait for the UCI startup handshake (default: 15000ms). */
  initTimeoutMs?: number;
  /** Max time to wait for a single search before timing out (default: 15000ms). */
  searchTimeoutMs?: number;
}

export interface SearchOptions {
  difficulty: DifficultyId;
  /** Optional per-search budget override (depth or movetime); defaults to preset limit. */
  limit?: GoLimit;
}

export interface EngineSearchResult {
  /** Engine's chosen move, or `null` if Stockfish returned `(none)` (no legal moves). */
  move: UciMove | null;
  /** Last centipawn score reported during search (side-to-move perspective). */
  scoreCp?: number;
  /** Last mate-in-N score reported during search (side-to-move perspective). */
  mate?: number;
}

interface PendingInit {
  phase: "uci" | "ready";
  resolve: () => void;
  reject: (err: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

interface ActiveSearch {
  lastScore: UciScore;
  resolve: (result: EngineSearchResult) => void;
  reject: (err: Error) => void;
  timeoutId: ReturnType<typeof setTimeout>;
}

function defaultWorkerFactory(): UciWorker {
  // Never instantiate a Web Worker during Next.js Server-Side Rendering (SSR).
  if (typeof window === "undefined" || typeof Worker === "undefined") {
    throw new Error("StockfishEngine can only run in a browser environment with Web Workers.");
  }
  const worker = new Worker(DEFAULT_ENGINE_WORKER_URL);
  const adapter: UciWorker = {
    postMessage: (message: string) => worker.postMessage(message),
    terminate: () => {
      worker.onmessage = null;
      worker.onerror = null;
      worker.terminate();
    },
    onmessage: null,
    onerror: null,
  };
  worker.onmessage = (event) => adapter.onmessage?.(event);
  worker.onerror = (event) => adapter.onerror?.(event);
  return adapter;
}

/**
 * Wraps the Stockfish WebAssembly Web Worker with a Promise-based TypeScript API.
 *
 * Lifecycle:
 *   const engine = new StockfishEngine();
 *   await engine.init();
 *   const result = await engine.getBestMove(fen, { difficulty: "medium" });
 *   engine.destroy();
 */
export class StockfishEngine {
  private readonly workerFactory: WorkerFactory;
  private readonly initTimeoutMs: number;
  private readonly searchTimeoutMs: number;

  private worker: UciWorker | null = null;
  private ready = false;
  private destroyed = false;

  private initPromise: Promise<void> | null = null;
  private pendingInit: PendingInit | null = null;
  private activeSearch: ActiveSearch | null = null;

  constructor(options: StockfishEngineOptions = {}) {
    this.workerFactory = options.workerFactory ?? defaultWorkerFactory;
    this.initTimeoutMs = options.initTimeoutMs ?? 15_000;
    this.searchTimeoutMs = options.searchTimeoutMs ?? 15_000;
  }

  /**
   * Start the Web Worker and perform the UCI handshake:
   *   1. Send "uci" -> wait for "uciok"
   *   2. Send "isready" -> wait for "readyok"
   */
  init(): Promise<void> {
    if (this.destroyed) {
      return Promise.reject(new Error("StockfishEngine has been destroyed."));
    }
    if (this.ready) {
      return Promise.resolve();
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = new Promise<void>((resolve, reject) => {
      let worker: UciWorker;
      try {
        worker = this.workerFactory();
      } catch (err) {
        this.initPromise = null;
        reject(err instanceof Error ? err : new Error("Failed to create Stockfish worker."));
        return;
      }

      this.worker = worker;

      const timeoutId = setTimeout(() => {
        if (!this.pendingInit) return;
        const pending = this.pendingInit;
        this.pendingInit = null;
        this.initPromise = null;
        this.terminateWorker();
        pending.reject(
          new Error(`Stockfish initialization timed out after ${this.initTimeoutMs}ms.`),
        );
      }, this.initTimeoutMs);

      this.pendingInit = {
        phase: "uci",
        resolve,
        reject,
        timeoutId,
      };

      worker.onmessage = (event) => {
        this.handleWorkerMessage(event.data);
      };

      worker.onerror = (event) => {
        const message = event.message || "Unknown Stockfish worker error.";
        this.ready = false;
        this.failAllPending(new Error(`Stockfish worker error: ${message}`));
        this.terminateWorker();
      };

      // Step 1 of UCI handshake: ask the engine to identify itself and send options.
      worker.postMessage("uci");
    });

    return this.initPromise;
  }

  /**
   * Ask Stockfish for the best move in `fen` using the chosen difficulty preset.
   *
   * Design choice — reject overlapping searches rather than queuing:
   * In a chess UI, if the board state changes or the user cancels, queued searches
   * for stale positions can produce outdated moves. Rejecting makes accidental
   * double-searches fail loudly and guarantees `setoption` / `position` are never
   * sent while Stockfish is mid-search. Callers that want to interrupt a search
   * should call `stop()` and await the active search before starting a new one.
   */
  getBestMove(fen: string, { difficulty, limit }: SearchOptions): Promise<EngineSearchResult> {
    if (this.destroyed) {
      return Promise.reject(new Error("StockfishEngine has been destroyed."));
    }
    if (!this.ready || !this.worker) {
      return Promise.reject(new Error("StockfishEngine is not initialized. Call init() first."));
    }
    if (this.activeSearch) {
      return Promise.reject(
        new Error("A search is already running. Wait for it to finish or call stop() first."),
      );
    }

    let optionCommands: string[];
    let positionCommand: string;
    let goCommand: string;
    try {
      const config = DIFFICULTY_CONFIGS[difficulty];
      optionCommands = toUciOptionCommands(difficulty);
      positionCommand = buildPositionCommand(fen);
      goCommand = buildGoCommand(limit ?? config.searchLimit);
    } catch (err) {
      return Promise.reject(err instanceof Error ? err : new Error("Invalid search parameters."));
    }

    return new Promise<EngineSearchResult>((resolve, reject) => {
      if (!this.worker) {
        reject(new Error("StockfishEngine worker is not available."));
        return;
      }

      const timeoutId = setTimeout(() => {
        if (!this.activeSearch) return;
        const active = this.activeSearch;
        this.activeSearch = null;
        // Tell the worker to halt computation so it does not keep using CPU.
        try {
          this.worker?.postMessage("stop");
        } catch {
          // Ignore postMessage failures during timeout cleanup.
        }
        active.reject(new Error(`Stockfish search timed out after ${this.searchTimeoutMs}ms.`));
      }, this.searchTimeoutMs);

      this.activeSearch = {
        lastScore: {},
        resolve,
        reject,
        timeoutId,
      };

      for (const cmd of optionCommands) {
        this.worker.postMessage(cmd);
      }
      this.worker.postMessage(positionCommand);
      this.worker.postMessage(goCommand);
    });
  }

  /**
   * Ask Stockfish to stop the current search early and emit its best move so far.
   * Safe to call when no search is running.
   */
  stop(): void {
    if (this.destroyed || !this.worker || !this.activeSearch) {
      return;
    }
    this.worker.postMessage("stop");
  }

  /**
   * Permanently terminate the Web Worker and reject any pending promises.
   * Safe to call multiple times (important for React 19 Strict Mode double-mount in dev).
   */
  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.ready = false;
    this.initPromise = null;
    this.failAllPending(new Error("StockfishEngine was destroyed."));
    this.terminateWorker();
  }

  private handleWorkerMessage(data: unknown): void {
    if (typeof data !== "string") {
      return;
    }

    const lines = data.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      this.handleLine(line);
    }
  }

  private handleLine(line: string): void {
    // 1. Handle UCI startup handshake
    if (this.pendingInit) {
      if (this.pendingInit.phase === "uci" && line === "uciok") {
        this.pendingInit.phase = "ready";
        // Step 2 of handshake: wait for WASM memory / NNUE tables to finish loading.
        this.worker?.postMessage("isready");
        return;
      }

      if (this.pendingInit.phase === "ready" && line === "readyok") {
        const pending = this.pendingInit;
        clearTimeout(pending.timeoutId);
        this.pendingInit = null;
        this.ready = true;
        pending.resolve();
        return;
      }
    }

    // 2. Handle active search output
    if (!this.activeSearch) {
      return;
    }

    if (line.startsWith("info ")) {
      const score = parseInfoScore(line);
      if (score) {
        this.activeSearch.lastScore = score;
      }
      return;
    }

    if (line.startsWith("bestmove ")) {
      const active = this.activeSearch;
      clearTimeout(active.timeoutId);
      this.activeSearch = null;

      const move = parseBestMove(line);
      const result: EngineSearchResult = { move };
      if (active.lastScore.cp !== undefined) {
        result.scoreCp = active.lastScore.cp;
      }
      if (active.lastScore.mate !== undefined) {
        result.mate = active.lastScore.mate;
      }
      active.resolve(result);
    }
  }

  private failAllPending(error: Error): void {
    if (this.pendingInit) {
      const pending = this.pendingInit;
      clearTimeout(pending.timeoutId);
      this.pendingInit = null;
      this.initPromise = null;
      pending.reject(error);
    }

    if (this.activeSearch) {
      const active = this.activeSearch;
      clearTimeout(active.timeoutId);
      this.activeSearch = null;
      active.reject(error);
    }
  }

  private terminateWorker(): void {
    if (!this.worker) return;
    this.worker.onmessage = null;
    this.worker.onerror = null;
    this.worker.terminate();
    this.worker = null;
  }
}
