"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CloudRain } from "lucide-react";
import { ThemedRange } from "@/components/ui/ThemedRange";
import { DEFAULT_STORM, readStorm, STORM_LEVELS, subscribeStorm, writeStorm } from "@/lib/themes/weather/storm";
import "./rain-control.css";

function useStorm() {
  return STORM_LEVELS[useSyncExternalStore(subscribeStorm, readStorm, () => DEFAULT_STORM)];
}

/** Verdant's weather in one slider: rain, wind in the leaves, and thunder. */
export function RainControl({ paused = false }: { paused?: boolean }) {
  const level = useStorm();
  return (
    <div className="rain-control" role="group" aria-label="Weather">
      <p className="rain-control-head">
        <CloudRain className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Rain</span>
      </p>
      <ThemedRange
        label="Rain"
        notches={STORM_LEVELS}
        value={STORM_LEVELS.indexOf(level)}
        valueText={`${level.label}. ${level.note}`}
        onChange={writeStorm}
      />
      <p className="rain-control-note">
        {paused ? "Weather is off while motion or effects are reduced." : level.note}
      </p>
    </div>
  );
}

/** Button in the hero that opens the slider over the live garden. */
export function RainChip() {
  const level = useStorm();
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!anchorRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={anchorRef} className="rain-chip-anchor">
      {open && (
        <div id="rain-chip-panel" className="rain-chip-panel camp-card-dark">
          <RainControl />
        </div>
      )}
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-controls="rain-chip-panel"
        onClick={() => setOpen((was) => !was)}
        className="camp-btn camp-btn-slate rain-chip"
      >
        <CloudRain className="w-4 h-4 shrink-0" aria-hidden="true" />
        <span>Rain: {level.label}</span>
      </button>
    </div>
  );
}
