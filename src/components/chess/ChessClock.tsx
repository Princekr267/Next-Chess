"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { Timer } from "lucide-react";
import { useSound } from "@/components/audio/AudioProvider";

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
  const { playSound } = useSound();
  const playSoundRef = useRef(playSound);
  useEffect(() => {
    playSoundRef.current = playSound;
  }, [playSound]);
  const [displayMs, setDisplayMs] = useState(timeMs);
  const [prevTimeMs, setPrevTimeMs] = useState(timeMs);
  const lastTickRef = useRef<number | null>(null);
  const timedOutRef = useRef(false);
  // Fire lowTime strictly once per player per game (never re-arm on increment bounce)
  const lowTimeFiredRef = useRef(false);
  const lastClockTickSecRef = useRef<number | null>(null);

  // Sync display synchronously when external timeMs prop updates
  if (timeMs !== prevTimeMs) {
    setPrevTimeMs(timeMs);
    setDisplayMs(timeMs);
  }

  useEffect(() => {
    timedOutRef.current = false;
  }, [timeMs]);

  const isExpired = displayMs <= 0;

  // Tick the clock when active
  useEffect(() => {
    if (!isActive) return;
    if (isExpired) {
      // Already at zero when the page opened, so no tick will report it.
      if (!timedOutRef.current) {
        timedOutRef.current = true;
        onTimeout?.();
      }
      return;
    }

    lastTickRef.current = Date.now();

    const interval = setInterval(() => {
      const now = Date.now();
      const prevTick = lastTickRef.current ?? now;
      const elapsed = now - prevTick;
      lastTickRef.current = now;

      setDisplayMs((prev) => {
        const next = Math.max(0, prev - elapsed);
        if (next > 0 && next <= 10_000 && !lowTimeFiredRef.current) {
          lowTimeFiredRef.current = true;
          playSoundRef.current("lowTime");
        }
        if (next > 0 && next <= 5_000) {
          const sec = Math.ceil(next / 1000);
          if (lastClockTickSecRef.current !== sec) {
            lastClockTickSecRef.current = sec;
            playSoundRef.current("clockTick");
          }
        }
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

  const isWhite = color === "white";

  return (
    <div
      className={`flex items-center gap-2 rounded-xl font-mono font-black tabular-nums transition-colors ${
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
            ? "bg-amber-300/20 text-amber-100"
            : "bg-slate-800/60 text-slate-200"
      }`}
      style={{
        boxShadow: isActive
          ? "2px 3px 8px rgba(0,0,0,0.35), inset -1px -1px 3px rgba(0,0,0,0.2), inset 1px 1px 3px rgba(255,255,255,0.3)"
          : "1px 2px 4px rgba(0,0,0,0.2)",
      }}
    >
      <Timer className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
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
  // Zero is a clock that ran out, not a game without one.
  const isTimed = initialWhiteMs !== null;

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
