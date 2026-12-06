import { Chess } from "chess.js";
import type { EngineSearchResult } from "@/lib/engine/StockfishEngine";
import type { DifficultyId } from "@/lib/engine/difficulty";
import type { GoLimit } from "@/lib/engine/uci";
import { buildReplayPositions } from "@/lib/match-replay";
import {
  ANALYSIS_SPEED_PRESETS,
  ANALYSIS_VERSION,
  DEFAULT_ANALYSIS_SPEED,
} from "./config";
import {
  buildAnalyzedMove,
  computeAnalysisSummary,
  evaluateTerminalPosition,
  toWhiteEvaluation,
} from "./math";
import type {
  AnalysisSpeedId,
  AnalyzedMove,
  AnalyzedPositionEval,
  GameAnalysisResult,
} from "./types";

/** Minimal subset of `StockfishEngine` required by the analyzer (trivial to fake in tests). */
export interface AnalysisEngine {
  init(): Promise<void>;
  getBestMove(
    fen: string,
    options: { difficulty: DifficultyId; limit?: GoLimit },
  ): Promise<EngineSearchResult>;
  stop(): void;
  destroy(): void;
}

export interface AnalysisProgressPayload {
  completedCount: number;
  totalCount: number;
  result: GameAnalysisResult;
}

export type AnalyzeGameOutcome =
  | {
      status: "completed";
      result: GameAnalysisResult;
      completedCount: number;
      totalCount: number;
    }
  | {
      status: "cancelled";
      partialResult: GameAnalysisResult;
      completedCount: number;
      totalCount: number;
    }
  | {
      status: "failed";
      error: string;
      partialResult: GameAnalysisResult;
      completedCount: number;
      totalCount: number;
    };

export interface AnalyzeGameOptions {
  pgn: string;
  speed?: AnalysisSpeedId;
  signal?: AbortSignal;
  /** Optional partial positions from an interrupted run to resume from cleanly. */
  resumePositions?: readonly AnalyzedPositionEval[];
  createEngine?: () => Promise<AnalysisEngine> | AnalysisEngine;
  onProgress?: (progress: AnalysisProgressPayload) => void;
}

const sessionAnalysisCache = new Map<string, GameAnalysisResult>();

export function getCachedSessionAnalysis(
  pgn: string,
  speed: AnalysisSpeedId,
): GameAnalysisResult | null {
  return sessionAnalysisCache.get(`${speed}::${pgn.trim()}`) ?? null;
}

export function setCachedSessionAnalysis(
  pgn: string,
  speed: AnalysisSpeedId,
  result: GameAnalysisResult,
): void {
  if (!pgn.trim()) return;
  sessionAnalysisCache.set(`${speed}::${pgn.trim()}`, result);
}

export function clearSessionAnalysisCache(): void {
  sessionAnalysisCache.clear();
}

function playedUciFromMove(from: string, to: string, san: string): string {
  const promoMatch = /=([QRBN])/i.exec(san);
  return promoMatch ? `${from}${to}${promoMatch[1].toLowerCase()}` : `${from}${to}`;
}

async function createDefaultStockfishEngine(): Promise<AnalysisEngine> {
  const { StockfishEngine } = await import("@/lib/engine/StockfishEngine");
  return new StockfishEngine();
}

/**
 * Sequentially evaluates every position of a game from a starting-position PGN
 * using a dedicated `StockfishEngine` (lazy-loaded), skipping terminal positions
 * cleanly and tearing down the worker on completion, cancellation, or error.
 */
export async function analyzeGamePgn({
  pgn,
  speed = DEFAULT_ANALYSIS_SPEED,
  signal,
  resumePositions,
  createEngine = createDefaultStockfishEngine,
  onProgress,
}: AnalyzeGameOptions): Promise<AnalyzeGameOutcome> {
  const replayPositions = buildReplayPositions(pgn);
  const totalCount = replayPositions.length;
  const preset = ANALYSIS_SPEED_PRESETS[speed] ?? ANALYSIS_SPEED_PRESETS[DEFAULT_ANALYSIS_SPEED];
  const createdAt = new Date().toISOString();

  const evals: AnalyzedPositionEval[] = resumePositions ? [...resumePositions] : [];
  const analyzedMoves: AnalyzedMove[] = [];

  // Reconstruct already-completed move comparisons when resuming from partial results
  for (let i = 1; i < evals.length; i += 1) {
    const pos = replayPositions[i];
    if (!pos || !pos.san || !pos.from || !pos.to) break;
    analyzedMoves.push(
      buildAnalyzedMove({
        ply: pos.ply,
        san: pos.san,
        from: pos.from,
        to: pos.to,
        playedUci: playedUciFromMove(pos.from, pos.to, pos.san),
        beforeEval: evals[i - 1],
        afterEval: evals[i],
      }),
    );
  }

  const buildSnapshot = (): GameAnalysisResult => ({
    version: ANALYSIS_VERSION,
    speed,
    createdAt,
    positions: [...evals],
    moves: [...analyzedMoves],
    summary: computeAnalysisSummary(analyzedMoves),
  });

  if (signal?.aborted) {
    return {
      status: "cancelled",
      partialResult: buildSnapshot(),
      completedCount: evals.length,
      totalCount,
    };
  }

  let engine: AnalysisEngine | null = null;
  let onAbort: (() => void) | null = null;

  try {
    engine = await createEngine();
    onAbort = () => {
      try {
        engine?.stop();
      } catch {
        // Ignore stop errors during cancellation
      }
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    await engine.init();

    for (let i = evals.length; i < replayPositions.length; i += 1) {
      if (signal?.aborted) {
        return {
          status: "cancelled",
          partialResult: buildSnapshot(),
          completedCount: evals.length,
          totalCount,
        };
      }

      const pos = replayPositions[i];
      const board = new Chess(pos.fen);
      const terminal = evaluateTerminalPosition(board, pos.ply, pos.fen);

      let evaluated: AnalyzedPositionEval;
      if (terminal) {
        evaluated = terminal;
      } else {
        const searchRes = await engine.getBestMove(pos.fen, {
          difficulty: "full",
          limit: { type: "movetime", movetimeMs: preset.movetimeMs },
        });

        if (signal?.aborted) {
          return {
            status: "cancelled",
            partialResult: buildSnapshot(),
            completedCount: evals.length,
            totalCount,
          };
        }

        const sideToMove = board.turn();
        const { whiteScore, whiteWinPct } = toWhiteEvaluation(
          { cp: searchRes.scoreCp, mate: searchRes.mate },
          sideToMove,
        );

        evaluated = {
          ply: pos.ply,
          fen: pos.fen,
          whiteScore,
          whiteWinPct,
          bestMoveUci: searchRes.move?.uci ?? null,
          bestFrom: searchRes.move?.from ?? null,
          bestTo: searchRes.move?.to ?? null,
        };
      }

      evals.push(evaluated);

      if (i >= 1 && pos.san && pos.from && pos.to) {
        analyzedMoves.push(
          buildAnalyzedMove({
            ply: pos.ply,
            san: pos.san,
            from: pos.from,
            to: pos.to,
            playedUci: playedUciFromMove(pos.from, pos.to, pos.san),
            beforeEval: evals[i - 1],
            afterEval: evaluated,
          }),
        );
      }

      onProgress?.({
        completedCount: evals.length,
        totalCount,
        result: buildSnapshot(),
      });
    }

    const finalResult = buildSnapshot();
    setCachedSessionAnalysis(pgn, speed, finalResult);

    return {
      status: "completed",
      result: finalResult,
      completedCount: evals.length,
      totalCount,
    };
  } catch (err) {
    if (signal?.aborted) {
      return {
        status: "cancelled",
        partialResult: buildSnapshot(),
        completedCount: evals.length,
        totalCount,
      };
    }

    return {
      status: "failed",
      error: err instanceof Error ? err.message : "Engine analysis failed.",
      partialResult: buildSnapshot(),
      completedCount: evals.length,
      totalCount,
    };
  } finally {
    if (onAbort) {
      signal?.removeEventListener("abort", onAbort);
    }
    try {
      engine?.destroy();
    } catch {
      // Ignore cleanup errors
    }
  }
}
