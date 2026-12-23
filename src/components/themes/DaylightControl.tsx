"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Clock, Moon, Play, Square, Sun, X } from "lucide-react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import {
  applySunCssVars,
  clampPhase,
  formatSunClock,
  readSunPreferences,
  SUN_CHANGE_EVENT,
  sunPhaseFromDate,
  sunState,
  writeSunPreferences,
} from "@/lib/themes/sun";
import {
  applySunCycleToRoot,
  readNightOverride,
  resolveActiveSunCycle,
  sampleSunCycle,
  setNightOverride,
} from "@/lib/themes/sun-cycle";

interface DaylightControlProps {
  /** Compact hero placement (default) or inline expanded panel. */
  defaultOpen?: boolean;
  className?: string;
}

/**
 * Clean, responsive Solstice daylight & night control for the landing hero.
 * Lives outside the measured `check-theme-budgets.mjs` JS list (`fx.ts`, `sun.ts`, `SunControl.tsx`).
 * Features:
 * - Live (follows local time; auto-dark night after 18:30 / before 06:00)
 * - Manual Night switch icon (Moon) independent of clock
 * - Live-preview sky slider (blue sunrise -> yellow midday -> red sunset)
 * - Play the day (smooth 16s preview across the whole day, static jump under reduced motion)
 * - Auto drift & Sun follows the game switches
 */
export function DaylightControl({
  defaultOpen = false,
  className = "",
}: DaylightControlProps) {
  const { reduceMotion } = useReduceMotionPreference();
  const [open, setOpen] = useState(defaultOpen);
  const [isPlaying, setIsPlaying] = useState(false);
  const [snapshot, setSnapshot] = useState(() => {
    const prefs = readSunPreferences();
    const resolved = resolveActiveSunCycle();
    return {
      mode: prefs.mode,
      gameFollows: prefs.gameFollows,
      drift: prefs.drift !== false,
      phase: resolved.phase,
      isNight: resolved.isNight,
      isManualNight: resolved.isManualNight,
      label: resolved.palette.label,
    };
  });

  const panelRef = useRef<HTMLDivElement>(null);
  const playRafRef = useRef<number | null>(null);

  const syncSnapshot = useCallback(() => {
    const prefs = readSunPreferences();
    const resolved = resolveActiveSunCycle();
    setSnapshot({
      mode: prefs.mode,
      gameFollows: prefs.gameFollows,
      drift: prefs.drift !== false,
      phase: resolved.phase,
      isNight: resolved.isNight,
      isManualNight: resolved.isManualNight,
      label: resolved.palette.label,
    });
  }, []);

  const stopPlay = useCallback(() => {
    if (playRafRef.current !== null) {
      cancelAnimationFrame(playRafRef.current);
      playRafRef.current = null;
    }
    setIsPlaying(false);
  }, []);

  useEffect(() => {
    const raf = requestAnimationFrame(syncSnapshot);
    const onChange = () => syncSnapshot();
    window.addEventListener(SUN_CHANGE_EVENT, onChange);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener(SUN_CHANGE_EVENT, onChange);
      stopPlay();
    };
  }, [stopPlay, syncSnapshot]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        stopPlay();
        setOpen(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [open, stopPlay]);

  const previewPhase = useCallback((nextPhase: number) => {
    const clamped = clampPhase(nextPhase);
    const root = document.documentElement;
    delete root.dataset.sunNight;
    applySunCssVars(sunState(clamped), { root, throttleMs: 1000 });
    const p = sampleSunCycle(clamped);
    root.style.setProperty("--sun-cycle-sky-top", p.skyTop);
    root.style.setProperty("--sun-cycle-sky-mid", p.skyMid);
    root.style.setProperty("--sun-cycle-sky-bottom", p.skyBottom);
    root.style.setProperty("--sun-cycle-wash", p.wash);
    root.style.setProperty("--sun-cycle-dune-top", p.duneTop);
    root.style.setProperty("--sun-cycle-dune-bottom", p.duneBottom);
    root.style.setProperty("--sun-cycle-light", p.lightColor);
    root.style.setProperty("--sun-cycle-shade", p.shadeColor);
    root.style.setProperty("--sun-cycle-glaze", p.glazeColor);
    root.style.setProperty("--sun-cycle-sun-core", p.sunCore);
    root.style.setProperty("--sun-cycle-sun-rim", p.sunRim);
    root.style.setProperty("--sun-cycle-sun-glow", p.sunGlow);
    root.style.setProperty("--sun-cycle-water-glint", p.waterGlint);
    setSnapshot((prev) => ({
      ...prev,
      mode: "manual",
      phase: clamped,
      isNight: false,
      isManualNight: false,
      label: p.label,
    }));
  }, []);

  const commitPhase = useCallback((nextPhase: number) => {
    const clamped = clampPhase(nextPhase);
    if (readNightOverride()) setNightOverride(false);
    const current = readSunPreferences();
    applySunCssVars(sunState(clamped), { throttleMs: 0 });
    writeSunPreferences({ ...current, mode: "manual", phase: clamped });
    applySunCycleToRoot();
    syncSnapshot();
  }, [syncSnapshot]);

  const handleLive = () => {
    stopPlay();
    setNightOverride(false);
    const current = readSunPreferences();
    const live = sunPhaseFromDate();
    applySunCssVars(sunState(live.phase), { throttleMs: 0 });
    writeSunPreferences({ ...current, mode: "live", phase: live.phase });
    applySunCycleToRoot();
    syncSnapshot();
  };

  const handleToggleNight = () => {
    stopPlay();
    const nextNight = !snapshot.isNight;
    if (nextNight) {
      setNightOverride(true);
    } else {
      setNightOverride(false);
      const current = readSunPreferences();
      const targetPhase = current.mode === "live" && sunPhaseFromDate().isSunDown ? 0.5 : current.phase;
      writeSunPreferences({ ...current, mode: "manual", phase: targetPhase });
      applySunCssVars(sunState(targetPhase), { throttleMs: 0 });
    }
    applySunCycleToRoot();
    syncSnapshot();
  };

  const handlePlayDay = () => {
    if (isPlaying) {
      stopPlay();
      return;
    }
    if (readNightOverride()) setNightOverride(false);
    if (reduceMotion) {
      commitPhase(snapshot.phase >= 0.9 ? 0 : 1);
      return;
    }
    setIsPlaying(true);
    document.documentElement.dataset.sunDragging = "true";
    const start = performance.now();
    const durationMs = 14_000;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / durationMs);
      previewPhase(t);
      if (t < 1) {
        playRafRef.current = requestAnimationFrame(step);
      } else {
        delete document.documentElement.dataset.sunDragging;
        playRafRef.current = null;
        setIsPlaying(false);
        commitPhase(1);
      }
    };
    playRafRef.current = requestAnimationFrame(step);
  };

  const handleToggleDrift = () => {
    const current = readSunPreferences();
    writeSunPreferences({ ...current, drift: !(current.drift !== false) });
    syncSnapshot();
  };

  const handleToggleGameFollows = () => {
    const current = readSunPreferences();
    writeSunPreferences({ ...current, gameFollows: !current.gameFollows });
    syncSnapshot();
  };

  const timeText = snapshot.isNight ? "Night" : formatSunClock(snapshot.phase);
  const sliderPct = Math.round(snapshot.phase * 100);
  const isLiveActive = snapshot.mode === "live" && !snapshot.isManualNight;

  return (
    <div ref={panelRef} className={`summer-daylight-anchor ${className}`}>
      {open && (
        <div
          role="dialog"
          aria-label="Daylight and night controls"
          className="summer-daylight-panel"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {snapshot.isNight ? (
                <Moon className="w-4 h-4 shrink-0 text-[var(--ink-dark)]" aria-hidden="true" />
              ) : (
                <Sun className="w-4 h-4 shrink-0 text-[var(--accent-brand)]" aria-hidden="true" />
              )}
              <span className="text-xs font-black text-[var(--ink-dark)] truncate">
                {snapshot.label}{snapshot.isNight ? "" : `, ${timeText}`}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close daylight controls"
              className="min-w-[36px] min-h-[36px] rounded-full inline-flex items-center justify-center border border-[var(--surface-panel-border)] text-[var(--ink-dark)] cursor-pointer hover:opacity-80"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Quick mode row: Live / Night / Play the day */}
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={handleLive}
              aria-pressed={isLiveActive}
              className={`min-h-[40px] px-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 border cursor-pointer whitespace-nowrap transition-colors ${
                isLiveActive
                  ? "bg-[var(--accent-teal)] text-[var(--base-text-light)] border-transparent"
                  : "border-[var(--surface-panel-border)] text-[var(--ink-dark)]"
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Live</span>
            </button>

            <button
              type="button"
              onClick={handleToggleNight}
              aria-pressed={snapshot.isNight}
              aria-label={snapshot.isNight ? "Switch to day" : "Switch to night"}
              className={`min-h-[40px] px-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 border cursor-pointer whitespace-nowrap transition-colors ${
                snapshot.isNight
                  ? "bg-[var(--accent-brand)] text-[var(--ink-dark)] border-transparent"
                  : "border-[var(--surface-panel-border)] text-[var(--ink-dark)]"
              }`}
            >
              <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Night</span>
            </button>

            <button
              type="button"
              onClick={handlePlayDay}
              className="min-h-[40px] px-2 rounded-xl text-[11px] font-black inline-flex items-center justify-center gap-1 border border-[var(--surface-panel-border)] text-[var(--ink-dark)] cursor-pointer whitespace-nowrap"
            >
              {isPlaying ? (
                <>
                  <Square className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current shrink-0" aria-hidden="true" />
                  <span>Play</span>
                </>
              )}
            </button>
          </div>

          {/* Live sky gradient slider */}
          <div className="space-y-1.5">
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={sliderPct}
              aria-label="Sun position"
              aria-valuetext={`${snapshot.label}, ${timeText}`}
              onPointerDown={() => {
                stopPlay();
                document.documentElement.dataset.sunDragging = "true";
              }}
              onChange={(e) => {
                const nextPhase = Number(e.target.value) / 100;
                if (readNightOverride()) setNightOverride(false);
                previewPhase(nextPhase);
              }}
              onPointerUp={(e) => {
                delete document.documentElement.dataset.sunDragging;
                commitPhase(Number((e.target as HTMLInputElement).value) / 100);
              }}
              onPointerCancel={() => {
                delete document.documentElement.dataset.sunDragging;
              }}
              onKeyUp={(e) => {
                if (
                  e.key === "ArrowLeft" ||
                  e.key === "ArrowRight" ||
                  e.key === "ArrowUp" ||
                  e.key === "ArrowDown" ||
                  e.key === "Home" ||
                  e.key === "End"
                ) {
                  commitPhase(Number((e.target as HTMLInputElement).value) / 100);
                }
              }}
              className="summer-daylight-range w-full cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-bold text-[var(--ink-muted)] px-0.5">
              <span>Sunrise</span>
              <span>Midday</span>
              <span>Sunset</span>
            </div>
          </div>

          {/* Toggles */}
          <div className="space-y-1 pt-2 border-t border-[var(--surface-panel-border)]">
            <button
              type="button"
              role="switch"
              aria-checked={snapshot.gameFollows}
              onClick={handleToggleGameFollows}
              className="w-full min-h-[38px] flex items-center justify-between gap-2 text-xs font-bold text-[var(--ink-dark)] cursor-pointer"
            >
              <span>Sun follows game</span>
              <span
                className="clay-toggle-track shrink-0"
                data-checked={snapshot.gameFollows ? "true" : "false"}
                aria-hidden="true"
              >
                <span className="clay-toggle-knob" />
              </span>
            </button>

            <button
              type="button"
              role="switch"
              aria-checked={snapshot.drift}
              onClick={handleToggleDrift}
              className="w-full min-h-[38px] flex items-center justify-between gap-2 text-xs font-bold text-[var(--ink-dark)] cursor-pointer"
            >
              <span>Auto drift</span>
              <span
                className="clay-toggle-track shrink-0"
                data-checked={snapshot.drift ? "true" : "false"}
                aria-hidden="true"
              >
                <span className="clay-toggle-knob" />
              </span>
            </button>
          </div>
        </div>
      )}

      {/* Compact hero pill trigger */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={open ? "Hide daylight controls" : "Open daylight and night controls"}
        className="summer-daylight-trigger"
      >
        {snapshot.isNight ? (
          <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
        ) : (
          <Sun className="w-4 h-4 shrink-0 text-[var(--accent-brand)]" aria-hidden="true" />
        )}
        <span>{snapshot.isNight ? "Night" : isLiveActive ? "Live" : snapshot.label}</span>
      </button>
    </div>
  );
}
