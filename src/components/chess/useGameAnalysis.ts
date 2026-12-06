"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import {
  ANALYSIS_UI_THROTTLE_MS,
  DEFAULT_ANALYSIS_SPEED,
} from "@/lib/analysis/config";
import type {
  AnalysisSpeedId,
  GameAnalysisResult,
} from "@/lib/analysis/types";
import {
  getCachedSessionAnalysis,
  setCachedSessionAnalysis,
  type AnalyzeGameOutcome,
} from "@/lib/analysis/analyzer";

export type AnalysisStatus = "idle" | "running" | "completed" | "cancelled" | "failed";

interface UseGameAnalysisOptions {
  pgn: string;
  initialAnalysis?: GameAnalysisResult | null;
  onComplete?: (result: GameAnalysisResult) => void;
}

/**
 * Coordinates lazy sequential Stockfish post-game analysis in React:
 * - Never loads the Stockfish worker until `startAnalysis` is called.
 * - Throttles live progress updates to <= ~4/sec.
 * - Cancels & terminates the worker cleanly on unmount or route changes.
 */
export function useGameAnalysis({
  pgn,
  initialAnalysis = null,
  onComplete,
}: UseGameAnalysisOptions) {
  const pathname = usePathname();
  const initialPathnameRef = useRef(pathname);
  const abortRef = useRef<AbortController | null>(null);
  const lastFlushMsRef = useRef(0);
  const pendingProgressRef = useRef<{
    completed: number;
    total: number;
    result: GameAnalysisResult;
  } | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const [speed, setSpeed] = useState<AnalysisSpeedId>(
    initialAnalysis?.speed ?? DEFAULT_ANALYSIS_SPEED,
  );
  const [status, setStatus] = useState<AnalysisStatus>(() =>
    initialAnalysis ? "completed" : "idle",
  );
  const [analysis, setAnalysis] = useState<GameAnalysisResult | null>(
    () => initialAnalysis,
  );
  const [completedCount, setCompletedCount] = useState(() =>
    initialAnalysis ? initialAnalysis.positions.length : 0,
  );
  const [totalCount, setTotalCount] = useState(() =>
    initialAnalysis ? initialAnalysis.positions.length : 0,
  );
  const [error, setError] = useState<string | null>(null);

  // Check session cache lazily on mount if no DB analysis exists yet
  useEffect(() => {
    if (initialAnalysis || !pgn.trim()) return;
    const cached = getCachedSessionAnalysis(pgn, speed);
    if (cached) {
      queueMicrotask(() => {
        setAnalysis(cached);
        setCompletedCount(cached.positions.length);
        setTotalCount(cached.positions.length);
        setStatus("completed");
      });
    }
  }, [initialAnalysis, pgn, speed]);

  const clearThrottleTimer = useCallback(() => {
    if (throttleTimerRef.current) {
      clearTimeout(throttleTimerRef.current);
      throttleTimerRef.current = null;
    }
    pendingProgressRef.current = null;
  }, []);

  const cancelAnalysis = useCallback(() => {
    clearThrottleTimer();
    abortRef.current?.abort();
    abortRef.current = null;
  }, [clearThrottleTimer]);

  // Terminate worker and timers on unmount
  useEffect(() => {
    return () => {
      cancelAnalysis();
    };
  }, [cancelAnalysis]);

  // Terminate worker if user navigates to another route
  useEffect(() => {
    if (pathname !== initialPathnameRef.current) {
      cancelAnalysis();
    }
  }, [pathname, cancelAnalysis]);

  const startAnalysis = useCallback(
    async (overrideSpeed?: AnalysisSpeedId, forceRerun = false) => {
      if (!pgn.trim()) return;
      const activeSpeed = overrideSpeed ?? speed;
      if (overrideSpeed) setSpeed(overrideSpeed);

      if (!forceRerun) {
        const cached = getCachedSessionAnalysis(pgn, activeSpeed);
        if (cached) {
          setAnalysis(cached);
          setCompletedCount(cached.positions.length);
          setTotalCount(cached.positions.length);
          setStatus("completed");
          setError(null);
          return;
        }
      }

      cancelAnalysis();
      const controller = new AbortController();
      abortRef.current = controller;
      setStatus("running");
      setError(null);

      // Resume from partial evaluations when retrying the exact same speed after failure
      const resumePositions =
        !forceRerun &&
        (status === "failed" || status === "cancelled") &&
        analysis &&
        analysis.speed === activeSpeed &&
        analysis.positions.length > 0
          ? analysis.positions
          : undefined;

      if (!resumePositions) {
        setAnalysis(null);
        setCompletedCount(0);
      }

      const { analyzeGamePgn } = await import("@/lib/analysis/analyzer");

      const flushPending = () => {
        throttleTimerRef.current = null;
        const pending = pendingProgressRef.current;
        if (!pending) return;
        pendingProgressRef.current = null;
        lastFlushMsRef.current = Date.now();
        setCompletedCount(pending.completed);
        setTotalCount(pending.total);
        setAnalysis(pending.result);
      };

      const outcome: AnalyzeGameOutcome = await analyzeGamePgn({
        pgn,
        speed: activeSpeed,
        signal: controller.signal,
        resumePositions,
        onProgress: ({ completedCount: c, totalCount: t, result: partial }) => {
          pendingProgressRef.current = { completed: c, total: t, result: partial };
          const now = Date.now();
          const elapsed = now - lastFlushMsRef.current;
          if (elapsed >= ANALYSIS_UI_THROTTLE_MS) {
            if (throttleTimerRef.current) {
              clearTimeout(throttleTimerRef.current);
              throttleTimerRef.current = null;
            }
            flushPending();
          } else if (!throttleTimerRef.current) {
            throttleTimerRef.current = setTimeout(
              flushPending,
              ANALYSIS_UI_THROTTLE_MS - elapsed,
            );
          }
        },
      });

      clearThrottleTimer();
      if (abortRef.current === controller) {
        abortRef.current = null;
      }

      if (outcome.status === "completed") {
        setCachedSessionAnalysis(pgn, activeSpeed, outcome.result);
        setAnalysis(outcome.result);
        setCompletedCount(outcome.completedCount);
        setTotalCount(outcome.totalCount);
        setStatus("completed");
        setError(null);
        onCompleteRef.current?.(outcome.result);
      } else if (outcome.status === "cancelled") {
        setAnalysis(outcome.partialResult);
        setCompletedCount(outcome.completedCount);
        setTotalCount(outcome.totalCount);
        setStatus("cancelled");
      } else {
        setAnalysis(outcome.partialResult);
        setCompletedCount(outcome.completedCount);
        setTotalCount(outcome.totalCount);
        setStatus("failed");
        setError(outcome.error);
      }
    },
    [analysis, cancelAnalysis, clearThrottleTimer, pgn, speed, status],
  );

  return {
    speed,
    setSpeed,
    status,
    analysis,
    completedCount,
    totalCount,
    error,
    startAnalysis,
    cancelAnalysis,
  };
}
