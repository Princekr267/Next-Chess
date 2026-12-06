import { beforeEach, describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import type { EngineSearchResult } from "@/lib/engine/StockfishEngine";
import type { DifficultyId } from "@/lib/engine/difficulty";
import type { GoLimit } from "@/lib/engine/uci";
import {
  analyzeGamePgn,
  clearSessionAnalysisCache,
  type AnalysisEngine,
} from "./analyzer";

type ScriptedEval = EngineSearchResult;

class FakeAnalysisEngine implements AnalysisEngine {
  initCalls = 0;
  destroyCalls = 0;
  stopCalls = 0;
  searchedFens: string[] = [];
  searchedLimits: Array<GoLimit | undefined> = [];

  private readonly responder: (fen: string, callIdx: number) => Promise<ScriptedEval>;
  private callIdx = 0;

  constructor(responder: (fen: string, callIdx: number) => Promise<ScriptedEval>) {
    this.responder = responder;
  }

  async init(): Promise<void> {
    this.initCalls += 1;
  }

  async getBestMove(
    fen: string,
    options: { difficulty: DifficultyId; limit?: GoLimit },
  ): Promise<EngineSearchResult> {
    this.searchedFens.push(fen);
    this.searchedLimits.push(options.limit);
    const current = this.callIdx;
    this.callIdx += 1;
    return this.responder(fen, current);
  }

  stop(): void {
    this.stopCalls += 1;
  }

  destroy(): void {
    this.destroyCalls += 1;
  }
}

const FOOLS_MATE_PGN = "1. f3 e5 2. g4 Qh4#";

describe("analyzeGamePgn with fake engine", () => {
  beforeEach(() => {
    clearSessionAnalysisCache();
  });

  it("analyzes Fool's Mate, skips terminal checkmate, and flags White's f3 & g4", async () => {
    const startFen = new Chess().fen();
    const afterF3 = (() => {
      const g = new Chess();
      g.move("f3");
      return g.fen();
    })();
    const afterE5 = (() => {
      const g = new Chess();
      g.move("f3");
      g.move("e5");
      return g.fen();
    })();
    const afterG4 = (() => {
      const g = new Chess();
      g.move("f3");
      g.move("e5");
      g.move("g4");
      return g.fen();
    })();

    const fake = new FakeAnalysisEngine(async (fen) => {
      if (fen === startFen) {
        // Equal start, engine suggests e2e4 (+25cp for White)
        return { move: { from: "e2", to: "e4", uci: "e2e4" }, scoreCp: 25 };
      }
      if (fen === afterF3) {
        // Side to move is Black (+130cp for Black -> White drops ~14 win%)
        return { move: { from: "e7", to: "e5", uci: "e7e5" }, scoreCp: 130 };
      }
      if (fen === afterE5) {
        // Side to move is White (-130cp for White)
        return { move: { from: "g2", to: "g3", uci: "g2g3" }, scoreCp: -130 };
      }
      if (fen === afterG4) {
        // Side to move is Black (mate in 1 for Black -> White drops to 0%)
        return { move: { from: "d8", to: "h4", uci: "d8h4" }, mate: 1 };
      }
      throw new Error(`Unexpected search on terminal FEN: ${fen}`);
    });

    const progressUpdates: number[] = [];
    const outcome = await analyzeGamePgn({
      pgn: FOOLS_MATE_PGN,
      speed: "quick",
      createEngine: () => fake,
      onProgress: ({ completedCount }) => progressUpdates.push(completedCount),
    });

    expect(outcome.status).toBe("completed");
    if (outcome.status === "completed") {
      // 5 positions (start + 4 plies); terminal checkmate at ply 4 skipped engine call!
      expect(outcome.result.positions).toHaveLength(5);
      expect(fake.searchedFens).toHaveLength(4);
      expect(fake.searchedLimits[0]).toEqual({ type: "movetime", movetimeMs: 120 });
      expect(fake.destroyCalls).toBe(1);
      expect(progressUpdates).toEqual([1, 2, 3, 4, 5]);

      const [f3Move, e5Move, g4Move, qh4Move] = outcome.result.moves;
      expect(f3Move.san).toBe("f3");
      expect(["mistake", "blunder"]).toContain(f3Move.label);
      expect(f3Move.mark).toMatch(/\?/);
      expect(e5Move.label).toBe("best");
      expect(g4Move.san).toBe("g4");
      expect(g4Move.label).toBe("blunder");
      expect(g4Move.mark).toBe("??");
      expect(qh4Move.label).toBe("best");
      expect(outcome.result.positions[4].isTerminal).toBe(true);
      expect(outcome.result.positions[4].whiteWinPct).toBe(0);
    }
  });

  it("supports mid-run cancellation, returns partial results, and destroys engine", async () => {
    const controller = new AbortController();
    const fake = new FakeAnalysisEngine(async (_fen, idx) => {
      if (idx === 1) {
        controller.abort();
      }
      return { move: { from: "e2", to: "e4", uci: "e2e4" }, scoreCp: 20 };
    });

    const outcome = await analyzeGamePgn({
      pgn: FOOLS_MATE_PGN,
      signal: controller.signal,
      createEngine: () => fake,
    });

    expect(outcome.status).toBe("cancelled");
    expect(fake.stopCalls).toBe(1);
    expect(fake.destroyCalls).toBe(1);
    expect(outcome.completedCount).toBeLessThan(5);
    if (outcome.status === "cancelled") {
      expect(outcome.partialResult.positions.length).toBe(outcome.completedCount);
    }
  });

  it("handles engine failure midway by keeping partial results and destroying worker", async () => {
    const fake = new FakeAnalysisEngine(async (_fen, idx) => {
      if (idx >= 2) {
        throw new Error("Stockfish search timed out after 15000ms.");
      }
      return { move: { from: "e2", to: "e4", uci: "e2e4" }, scoreCp: 10 };
    });

    const outcome = await analyzeGamePgn({
      pgn: FOOLS_MATE_PGN,
      createEngine: () => fake,
    });

    expect(outcome.status).toBe("failed");
    if (outcome.status === "failed") {
      expect(outcome.error).toMatch(/timed out/i);
      expect(outcome.partialResult.positions).toHaveLength(2);
      expect(outcome.partialResult.moves).toHaveLength(1);
    }
    expect(fake.destroyCalls).toBe(1);
  });
});
