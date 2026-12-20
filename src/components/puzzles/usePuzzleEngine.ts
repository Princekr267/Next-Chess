"use client";

import { useCallback, useEffect, useRef } from "react";
import type { EngineSearchResult, StockfishEngine } from "@/lib/engine/StockfishEngine";
import { classifyPuzzleMove, type SideScore } from "@/lib/puzzles/evaluator";
import type { MoveClassification } from "@/lib/puzzles/types";

export interface EvaluatedPuzzleMove {
  classification: MoveClassification;
  expectedCp: number;
  playedCp: number;
  mateExpected: number | null;
  matePlayed: number | null;
  refutationUci?: string;
}

const EVAL_TIMEOUT_MS = 4500;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timed out`)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function usePuzzleEngine() {
  const engineRef = useRef<StockfishEngine | null>(null);
  const mountedRef = useRef(true);
  const queueRef = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const getEngine = useCallback(async (): Promise<StockfishEngine> => {
    if (!engineRef.current) {
      const { StockfishEngine: LazyStockfishEngine } = await import(
        "@/lib/engine/StockfishEngine"
      );
      engineRef.current = new LazyStockfishEngine({
        initTimeoutMs: 8000,
        searchTimeoutMs: 5000,
      });
    }
    await engineRef.current.init();
    return engineRef.current;
  }, []);

  const warmUp = useCallback(() => {
    void getEngine().catch(() => {
      // Non-fatal: fallback feedback still works if Stockfish is unavailable
    });
  }, [getEngine]);

  const searchPosition = useCallback(
    (fen: string, movetimeMs = 250): Promise<EngineSearchResult> => {
      const task = queueRef.current.then(async () => {
        if (!mountedRef.current) {
          return { move: null };
        }
        const engine = await getEngine();
        return withTimeout(
          engine.getBestMove(fen, {
            difficulty: "full",
            limit: { type: "movetime", movetimeMs },
          }),
          EVAL_TIMEOUT_MS,
          "Stockfish search",
        );
      });
      queueRef.current = task.catch(() => ({ move: null }));
      return task;
    },
    [getEngine],
  );

  const evaluateUnfamiliarMove = useCallback(
    async (params: {
      playedUci: string;
      expectedUci: string;
      isCheckmate: boolean;
      afterPlayedFen: string;
      afterExpectedFen: string;
    }): Promise<EvaluatedPuzzleMove> => {
      if (params.playedUci === params.expectedUci || params.isCheckmate) {
        return {
          classification:
            params.playedUci === params.expectedUci ? "expected" : "valid_alternative",
          expectedCp: 0,
          playedCp: 0,
          mateExpected: null,
          matePlayed: params.isCheckmate ? 1 : null,
        };
      }

      const playedRes = await searchPosition(params.afterPlayedFen, 280);
      const expectedRes = await searchPosition(params.afterExpectedFen, 240);

      const playedScore: SideScore = {
        scoreCp: playedRes.scoreCp,
        mate: playedRes.mate,
      };
      const expectedScore: SideScore = {
        scoreCp: expectedRes.scoreCp,
        mate: expectedRes.mate,
      };

      const classified = classifyPuzzleMove({
        playedUci: params.playedUci,
        expectedUci: params.expectedUci,
        isCheckmate: params.isCheckmate,
        expectedAfterScore: expectedScore,
        playedAfterScore: playedScore,
      });

      return {
        ...classified,
        refutationUci: playedRes.move?.uci,
      };
    },
    [searchPosition],
  );

  return {
    warmUp,
    evaluateUnfamiliarMove,
  };
}
