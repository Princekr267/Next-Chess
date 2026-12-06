"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { EngineSearchResult, StockfishEngine } from "@/lib/engine/StockfishEngine";
import type { UciMove } from "@/lib/engine/uci";

export interface UseHintEngineResult {
  hintMove: UciMove | null;
  isLoading: boolean;
  error: string | null;
  requestHint: (fen: string) => Promise<UciMove | null>;
  clearHint: () => void;
}

/**
 * Lazily loads `StockfishEngine` via dynamic `import()` on the first hint click,
 * runs at `"full"` strength one search at a time, and destroys the worker on unmount.
 */
export function useHintEngine(): UseHintEngineResult {
  const engineRef = useRef<StockfishEngine | null>(null);
  const inFlightRef = useRef(false);
  const epochRef = useRef(0);
  const mountedRef = useRef(true);

  const [hintMove, setHintMove] = useState<UciMove | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      epochRef.current += 1;
      inFlightRef.current = false;
      engineRef.current?.destroy();
      engineRef.current = null;
    };
  }, []);

  const clearHint = useCallback(() => {
    epochRef.current += 1;
    engineRef.current?.stop();
    inFlightRef.current = false;
    setHintMove(null);
    setError(null);
    setIsLoading(false);
  }, []);

  const requestHint = useCallback(async (fen: string): Promise<UciMove | null> => {
    if (inFlightRef.current) {
      return null;
    }

    inFlightRef.current = true;
    const myEpoch = ++epochRef.current;
    setIsLoading(true);
    setError(null);

    try {
      if (!engineRef.current) {
        const { StockfishEngine: LazyStockfishEngine } = await import(
          "@/lib/engine/StockfishEngine"
        );
        if (!mountedRef.current || myEpoch !== epochRef.current) {
          return null;
        }
        engineRef.current = new LazyStockfishEngine();
      }

      const engine = engineRef.current;
      await engine.init();

      if (!mountedRef.current || myEpoch !== epochRef.current) {
        return null;
      }

      const result: EngineSearchResult = await engine.getBestMove(fen, { difficulty: "full" });

      if (!mountedRef.current || myEpoch !== epochRef.current) {
        return null;
      }

      setHintMove(result.move);
      return result.move;
    } catch (err) {
      if (mountedRef.current && myEpoch === epochRef.current) {
        setError(err instanceof Error ? err.message : "Failed to compute hint.");
      }
      return null;
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current && myEpoch === epochRef.current) {
        setIsLoading(false);
      }
    }
  }, []);

  return {
    hintMove,
    isLoading,
    error,
    requestHint,
    clearHint,
  };
}
