"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Play, Square, Sun } from "lucide-react";
import {
  applySunCssVars,
  clampPhase,
  readSunPreferences,
  SUN_CHANGE_EVENT,
  sunPhaseFromDate,
  sunState,
  writeSunPreferences,
  type SunPreferences,
} from "@/lib/themes/sun";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";

interface SunControlProps {
  variant?: "hero" | "compact";
  className?: string;
}

/**
 * Interactive arc-slider control for Summer's controllable sun (`0` Sunrise -> `1` Sunset).
 * Pointer drags coalesce in requestAnimationFrame at <= 30 fps directly via CSS vars
 * without React state churn; keyboard supports 15m/1h/Home/End navigation.
 */
export function SunControl({
  variant = "compact",
  className = "",
}: SunControlProps) {
  const { reduceMotion } = useReduceMotionPreference();
  const [prefs, setPrefs] = useState<SunPreferences>(() =>
    readSunPreferences(),
  );
  const [displayPhase, setDisplayPhase] = useState<number>(() => {
    const p = readSunPreferences();
    return p.mode === "live" ? sunPhaseFromDate().phase : p.phase;
  });
  const [liveNotice, setLiveNotice] = useState<string | null>(() => {
    const p = readSunPreferences();
    return p.mode === "live" ? sunPhaseFromDate().notice : null;
  });
  const [isPlayingDay, setIsPlayingDay] = useState(false);

  const trackRef = useRef<SVGSVGElement | null>(null);
  const discRef = useRef<SVGCircleElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const dragRafRef = useRef<number | null>(null);
  const lastDragStampRef = useRef<number>(0);
  const pendingPhaseRef = useRef<number | null>(null);
  const timelapseRafRef = useRef<number | null>(null);

  const svgW = variant === "hero" ? 280 : 210;
  const svgH = variant === "hero" ? 84 : 64;

  const stopTimelapse = useCallback(() => {
    if (timelapseRafRef.current !== null) {
      cancelAnimationFrame(timelapseRafRef.current);
      timelapseRafRef.current = null;
    }
    setIsPlayingDay(false);
  }, []);

  useEffect(() => {
    const onExternalSync = () => {
      const next = readSunPreferences();
      setPrefs(next);
      if (next.mode === "live") {
        const live = sunPhaseFromDate();
        setDisplayPhase(live.phase);
        setLiveNotice(live.notice);
      } else {
        setDisplayPhase(next.phase);
        setLiveNotice(null);
      }
    };
    window.addEventListener(SUN_CHANGE_EVENT, onExternalSync);
    return () => {
      window.removeEventListener(SUN_CHANGE_EVENT, onExternalSync);
      stopTimelapse();
      if (dragRafRef.current !== null) {
        cancelAnimationFrame(dragRafRef.current);
      }
    };
  }, [stopTimelapse]);

  useEffect(() => {
    if (!isPlayingDay) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopTimelapse();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPlayingDay, stopTimelapse]);

  const commitPhase = useCallback(
    (nextPhase: number, nextMode: "manual" | "live" = "manual") => {
      const clamped = clampPhase(nextPhase);
      const updated: SunPreferences = {
        ...prefs,
        phase: clamped,
        mode: nextMode,
      };
      setPrefs(updated);
      setDisplayPhase(clamped);
      setLiveNotice(nextMode === "live" ? sunPhaseFromDate().notice : null);
      applySunCssVars(sunState(clamped), { throttleMs: 1000 });
      writeSunPreferences(updated);
    },
    [prefs],
  );

  const phaseFromPointer = useCallback((clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0.5;
    const rect = el.getBoundingClientRect();
    const usableLeft = rect.left + 16;
    const usableW = Math.max(40, rect.width - 32);
    return clampPhase((clientX - usableLeft) / usableW);
  }, []);

  const applyLiveVisuals = useCallback(
    (phase: number) => {
      const next = sunState(phase);
      applySunCssVars(next, { throttleMs: 1000 });
      if (discRef.current) {
        discRef.current.setAttribute("cx", String(16 + next.x * (svgW - 32)));
        discRef.current.setAttribute(
          "cy",
          String(12 + (next.y - 0.14) * (svgH - 22)),
        );
      }
      if (labelRef.current) {
        labelRef.current.textContent = `${next.label}, ${next.timeText}`;
      }
    },
    [svgW, svgH],
  );

  const scheduleDragFrame = useCallback(() => {
    if (dragRafRef.current !== null) return;
    const step = (ts: number) => {
      dragRafRef.current = null;
      if (pendingPhaseRef.current === null) return;
      if (ts - lastDragStampRef.current < 32) {
        dragRafRef.current = requestAnimationFrame(step);
        return;
      }
      lastDragStampRef.current = ts;
      applyLiveVisuals(pendingPhaseRef.current);
    };
    dragRafRef.current = requestAnimationFrame(step);
  }, [applyLiveVisuals]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    stopTimelapse();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    document.documentElement.dataset.sunDragging = "true";
    const p = phaseFromPointer(e.clientX);
    pendingPhaseRef.current = p;
    applyLiveVisuals(p);
  };

  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!e.buttons && e.pointerType !== "touch") return;
    if (pendingPhaseRef.current === null) return;
    pendingPhaseRef.current = phaseFromPointer(e.clientX);
    scheduleDragFrame();
  };

  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    delete document.documentElement.dataset.sunDragging;
    if (pendingPhaseRef.current === null) return;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const finalPhase = pendingPhaseRef.current;
    pendingPhaseRef.current = null;
    commitPhase(finalPhase, "manual");
  };

  const onSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step15m = 0.02; // 15 min of 12h 30m window
    const step1h = 0.08;
    let next: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") next = displayPhase + step15m;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") next = displayPhase - step15m;
    else if (e.key === "PageUp") next = displayPhase + step1h;
    else if (e.key === "PageDown") next = displayPhase - step1h;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = 1;
    if (next === null) return;
    e.preventDefault();
    stopTimelapse();
    commitPhase(next, "manual");
  };

  const toggleLiveMode = () => {
    stopTimelapse();
    if (prefs.mode === "live") {
      commitPhase(displayPhase, "manual");
      return;
    }
    const live = sunPhaseFromDate();
    const updated: SunPreferences = { ...prefs, mode: "live", phase: live.phase };
    setPrefs(updated);
    setDisplayPhase(live.phase);
    setLiveNotice(live.notice);
    applySunCssVars(sunState(live.phase), { throttleMs: 0 });
    writeSunPreferences(updated);
  };

  const toggleGameFollows = () => {
    const updated: SunPreferences = {
      ...prefs,
      gameFollows: !prefs.gameFollows,
    };
    setPrefs(updated);
    writeSunPreferences(updated);
  };

  const togglePlayDay = () => {
    if (isPlayingDay) {
      stopTimelapse();
      return;
    }
    if (reduceMotion) {
      commitPhase(displayPhase >= 0.9 ? 0 : 1, "manual");
      return;
    }
    setIsPlayingDay(true);
    const startTs = performance.now();
    const durationMs = 20_000;
    let lastEmit = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTs) / durationMs);
      if (now - lastEmit >= 33 || t >= 1) {
        lastEmit = now;
        applySunCssVars(sunState(t), { throttleMs: 1000 });
        setDisplayPhase(t);
      }
      if (t < 1) {
        timelapseRafRef.current = requestAnimationFrame(tick);
      } else {
        timelapseRafRef.current = null;
        setIsPlayingDay(false);
        commitPhase(1, "manual");
      }
    };
    timelapseRafRef.current = requestAnimationFrame(tick);
  };

  const state = useMemo(() => sunState(displayPhase), [displayPhase]);
  const discX = 16 + state.x * (svgW - 32);
  const discY = 12 + (state.y - 0.14) * (svgH - 22);

  return (
    <div
      data-testid={`sun-control-${variant}`}
      className={`summer-notation-panel p-3 sm:p-4 flex flex-col gap-2.5 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 text-xs font-black text-[var(--ink-dark)]">
        <span className="flex items-center gap-1.5">
          <Sun className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
          <span ref={labelRef}>
            {state.label}, {state.timeText}
          </span>
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleLiveMode}
            aria-pressed={prefs.mode === "live"}
            className={`camp-btn min-h-[44px] px-3 py-1 text-[11px] font-black ${
              prefs.mode === "live" ? "camp-btn-ember" : "camp-btn-white"
            }`}
          >
            Live
          </button>
          <button
            type="button"
            onClick={togglePlayDay}
            className="camp-btn camp-btn-white min-h-[44px] px-3 py-1 text-[11px] font-black flex items-center gap-1"
          >
            {isPlayingDay ? (
              <>
                <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Stop</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                <span>Play the day</span>
              </>
            )}
          </button>
        </div>
      </div>

      <div
        role="slider"
        tabIndex={0}
        aria-label="Sun position"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(displayPhase * 100)}
        aria-valuetext={`${state.label}, ${state.timeText}`}
        onKeyDown={onSliderKeyDown}
        className="summer-notation-well min-h-[44px] px-2 py-1 flex items-center justify-center cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2 select-none"
      >
        <svg
          ref={trackRef}
          viewBox={`0 0 ${svgW} ${svgH}`}
          className="w-full h-14 touch-none"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <path
            d={`M 16 ${svgH - 12} Q ${svgW / 2} 2 ${svgW - 16} ${svgH - 12}`}
            fill="none"
            stroke="var(--board-grid-border, currentColor)"
            strokeOpacity="0.28"
            strokeWidth="2.5"
            strokeDasharray="4 4"
          />
          <circle
            ref={discRef}
            cx={discX}
            cy={discY}
            r={variant === "hero" ? 11 : 9}
            fill="var(--accent-brand)"
            stroke="var(--surface-canvas-top)"
            strokeWidth="2.5"
          />
        </svg>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-[var(--ink-muted)]">
        <button
          type="button"
          role="switch"
          aria-checked={prefs.gameFollows}
          onClick={toggleGameFollows}
          className="min-h-[44px] px-2 py-1 text-left inline-flex items-center gap-2 cursor-pointer text-[var(--ink-dark)] font-bold"
        >
          <span
            className="clay-toggle-track shrink-0"
            data-checked={prefs.gameFollows ? "true" : "false"}
            aria-hidden="true"
          >
            <span className="clay-toggle-knob" />
          </span>
          <span>Sun follows the game</span>
        </button>
        {liveNotice && <span className="text-right font-bold">{liveNotice}</span>}
      </div>
    </div>
  );
}
