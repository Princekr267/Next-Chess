"use client";

import { useEffect, useState } from "react";
import { getFestiveGreeting, newYearCountdown } from "@/lib/festive";
import { useFestiveState } from "./useFestiveState";

/**
 * Isolated countdown component: owns ONE 1s interval, clears on unmount,
 * pauses when document.hidden, and never re-renders parent components.
 */
export function FestiveCountdown() {
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer !== null || document.hidden) return;
      timer = setInterval(() => {
        setNow(new Date());
      }, 1000);
    };

    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stop();
      } else {
        setNow(new Date());
        start();
      }
    };

    start();
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, []);

  const cd = newYearCountdown(now);
  if (!cd) return null;

  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="font-mono text-[#fdf3e3] tabular-nums" data-testid="festive-countdown">
      {cd.days}d {pad(cd.hours)}h {pad(cd.minutes)}m {pad(cd.seconds)}s
    </span>
  );
}

/**
 * Compact seasonal pill for the home hero header.
 * Renders nothing on server / outside season / when opted out.
 */
export function FestiveHeroPill() {
  const { isMounted, isSeason, isEnabled } = useFestiveState();

  if (!isMounted || !isSeason || !isEnabled) return null;

  const greeting = getFestiveGreeting(new Date());
  if (!greeting) return null;

  const showCountdown = greeting.kind === "countdown" || greeting.kind === "season";

  return (
    <div
      data-testid="festive-hero-pill"
      className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#50402a] text-[#f5e4b0] text-[10px] sm:text-[11px] font-black tracking-wider uppercase border border-[#6b5234]/50 shadow-[4px_6px_12px_rgba(28,18,6,0.4),inset_1px_1px_2px_rgba(253,248,240,0.3)]"
    >
      <span
        aria-hidden="true"
        className="w-1.5 h-1.5 rounded-full"
        style={{ backgroundColor: "var(--base-teal)" }}
      />
      <span>{greeting.label}</span>
      {showCountdown && (
        <>
          <span aria-hidden="true" className="opacity-50">
            ·
          </span>
          <FestiveCountdown />
        </>
      )}
    </div>
  );
}
