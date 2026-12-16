"use client";

import { useState, useEffect, useRef, useCallback } from "react";

interface ChessClockProps {
  /** Remaining time in milliseconds */
  timeMs: number;
  /** Whether this clock is currently ticking */
  isActive: boolean;
  /** Callback when time runs out */
  onTimeout?: () => void;
  /** Color label */
  color: "white" | "black";
  /** Compact mode */
  compact?: boolean;
}

function formatTime(ms: number): string {
  if (ms <= 0) return "0:00";
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function ChessClock({
  timeMs,
  isActive,
  onTimeout,
  color,
  compact = false,
}: ChessClockProps) {
  const [displayMs, setDisplayMs] = useState(timeMs);
  const [prevTimeMs, setPrevTimeMs] = useState(timeMs);
  const [maxMs, setMaxMs] = useState(() => Math.max(timeMs, 1));
  const lastTickRef = useRef<number | null>(null);
  const timedOutRef = useRef(false);

  // Sync display synchronously when external timeMs prop updates
  if (timeMs !== prevTimeMs) {
    setPrevTimeMs(timeMs);
    setDisplayMs(timeMs);
    if (timeMs > maxMs) {
      setMaxMs(timeMs);
    }
  }

  useEffect(() => {
    timedOutRef.current = false;
  }, [timeMs]);

  const isExpired = displayMs <= 0;

  // Tick the clock when active
  useEffect(() => {
    if (!isActive || isExpired) return;

    lastTickRef.current = Date.now();

    const interval = setInterval(() => {
      const now = Date.now();
      const prevTick = lastTickRef.current ?? now;
      const elapsed = now - prevTick;
      lastTickRef.current = now;

      setDisplayMs((prev) => {
        const next = Math.max(0, prev - elapsed);
        if (next <= 0 && !timedOutRef.current) {
          timedOutRef.current = true;
          onTimeout?.();
        }
        return next;
      });
    }, 100); // tick every 100ms for smooth countdown

    return () => clearInterval(interval);
  }, [isActive, isExpired, onTimeout]);

  const isLow = displayMs < 30_000; // under 30 seconds
  const isCritical = displayMs < 10_000; // under 10 seconds
  const remainingSec = Math.max(0, Math.ceil(displayMs / 1000));
  const maxSec = Math.max(1, Math.ceil(maxMs / 1000));
  const clockFrac = Math.max(0, Math.min(1, remainingSec / maxSec));

  const isWhite = color === "white";

  return (
    <div
      data-active={isActive ? "true" : "false"}
      data-low={isLow ? "true" : "false"}
      data-critical={isCritical ? "true" : "false"}
      data-side={color}
      className={`summer-clock flex items-center gap-2 rounded-xl font-mono font-black tabular-nums transition-colors ${
        compact ? "px-2.5 py-1 text-sm" : "px-3.5 py-1.5 text-base sm:text-lg"
      } ${
        isActive
          ? isCritical
            ? "bg-rose-600 text-white"
            : isLow
              ? "bg-amber-500 text-amber-950"
              : isWhite
                ? "bg-amber-300 text-amber-950"
                : "bg-slate-700 text-amber-100"
          : isWhite
            ? "bg-amber-300/40 text-amber-200/70"
            : "bg-slate-800/60 text-slate-400"
      }`}
      style={{
        "--clock-frac": clockFrac.toFixed(3),
        boxShadow: isActive
          ? "2px 3px 8px rgba(0,0,0,0.35), inset -1px -1px 3px rgba(0,0,0,0.2), inset 1px 1px 3px rgba(255,255,255,0.3)"
          : "1px 2px 4px rgba(0,0,0,0.2)",
      } as React.CSSProperties}
    >
      <span className="summer-clock-glyph text-xs opacity-60">⏱</span>
      <svg
        viewBox="0 0 28 14"
        width={compact ? 20 : 24}
        height={compact ? 10 : 12}
        aria-hidden="true"
        className="summer-clock-arc hidden shrink-0"
      >
        <path
          d="M3 12 H25"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <path
          d="M5 12 A9 9 0 0 1 23 12"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.2"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M5 12 A9 9 0 0 1 23 12"
          fill="none"
          stroke="var(--sun-clock-arc, currentColor)"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray="28.3"
          style={{
            strokeDashoffset: "calc(28.3 * (1 - var(--clock-frac, 1)))",
          }}
        />
        <circle
          cx="14"
          cy="12"
          r="2.2"
          fill="var(--sun-clock-arc, currentColor)"
          style={{
            transformOrigin: "14px 12px",
            transform: "rotate(calc((var(--clock-frac, 1) - 0.5) * 160deg)) translateY(-9px)",
          }}
        />
      </svg>
      <span className="min-w-[4.5ch] text-right">{formatTime(displayMs)}</span>
    </div>
  );
}

/**
 * Hook that manages a pair of chess clocks for online play.
 */
export function useChessClocks(
  initialWhiteMs: number | null,
  initialBlackMs: number | null,
  incrementMs: number,
) {
  const [whiteMs, setWhiteMs] = useState(initialWhiteMs ?? 0);
  const [blackMs, setBlackMs] = useState(initialBlackMs ?? 0);
  const [activeClock, setActiveClock] = useState<"white" | "black" | null>(null);
  const isTimed = initialWhiteMs !== null && initialWhiteMs > 0;

  const syncClocks = useCallback(
    (wMs: number, bMs: number, active: "white" | "black" | null) => {
      setWhiteMs(wMs);
      setBlackMs(bMs);
      setActiveClock(active);
    },
    [],
  );

  /** Call after a move — switches the active clock and applies increment. */
  const onMoveMade = useCallback(
    (byColor: "white" | "black", newWhiteMs?: number, newBlackMs?: number) => {
      if (!isTimed) return;
      setWhiteMs((prev) => newWhiteMs ?? (byColor === "white" ? prev + incrementMs : prev));
      setBlackMs((prev) => newBlackMs ?? (byColor === "black" ? prev + incrementMs : prev));
      setActiveClock(byColor === "white" ? "black" : "white");
    },
    [incrementMs, isTimed],
  );

  const stopClocks = useCallback(() => {
    setActiveClock(null);
  }, []);

  return { whiteMs, blackMs, activeClock, isTimed, syncClocks, onMoveMade, stopClocks };
}
