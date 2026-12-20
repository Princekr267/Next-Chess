"use client";

import React, { useEffect, useRef, useState } from "react";
import { Sun } from "lucide-react";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import {
  readSunPreferences,
  SUN_CHANGE_EVENT,
  SUN_POPOVER_OPEN_EVENT,
  writeSunPreferences,
} from "@/lib/themes/sun";
import { SunControl } from "./SunControl";
import { useThemeOptional } from "./ThemeProvider";

interface SunChipProps {
  variant: "desktop" | "mobile";
  /** When true, hides the trigger button and opens only via `SUN_POPOVER_OPEN_EVENT` (e.g. sky sun disc). */
  triggerHidden?: boolean;
}

/**
 * Single 44px daylight control added for SUMMER-3.
 * Returns null outside Solstice so Hearth / Frost / Monsoon DOM stays identical.
 */
export function SunChip({ variant, triggerHidden = false }: SunChipProps) {
  const theme = useThemeOptional();
  const isSummer = Boolean(theme?.isMounted && theme.themeId === "summer");
  const [open, setOpen] = useState(false);
  const [driftOn, setDriftOn] = useState(() => readSunPreferences().drift !== false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isSummer) return;
    const onSync = () => setDriftOn(readSunPreferences().drift !== false);
    const onOpenEvent = () => {
      const isDesktopVp = typeof window !== "undefined" && window.innerWidth >= 768;
      if (
        (variant === "desktop" && isDesktopVp) ||
        (variant === "mobile" && !isDesktopVp)
      ) {
        setOpen(true);
      }
    };
    window.addEventListener(SUN_CHANGE_EVENT, onSync);
    window.addEventListener(SUN_POPOVER_OPEN_EVENT, onOpenEvent);
    return () => {
      window.removeEventListener(SUN_CHANGE_EVENT, onSync);
      window.removeEventListener(SUN_POPOVER_OPEN_EVENT, onOpenEvent);
    };
  }, [isSummer, variant]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (!isSummer) {
    return null;
  }

  if (triggerHidden && !open) {
    return null;
  }

  const toggleDrift = () => {
    const current = readSunPreferences();
    const nextDrift = current.drift === false;
    setDriftOn(nextDrift);
    writeSunPreferences({ ...current, drift: nextDrift });
  };

  return (
    <div
      ref={containerRef}
      className={
        variant === "desktop"
          ? "hidden md:block md:absolute md:left-[calc(100%+10px)] md:top-1/2 md:-translate-y-1/2"
          : "relative"
      }
    >
      {!triggerHidden && (
        <button
          ref={triggerRef}
          type="button"
          data-testid={variant === "desktop" ? "sun-chip" : "sun-chip-mobile"}
          aria-label="Sun position and daylight settings"
          aria-expanded={open}
          aria-haspopup="dialog"
          onClick={() => setOpen((prev) => !prev)}
          className={
            variant === "desktop"
              ? "camp-btn camp-btn-white w-11 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center cursor-pointer"
              : "camp-btn camp-btn-white w-full min-h-[44px] px-3.5 py-2 rounded-xl flex items-center justify-between text-xs font-black cursor-pointer"
          }
        >
          <span className="flex items-center gap-2">
            <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
            {variant === "mobile" && <span>Daylight &amp; Sun</span>}
          </span>
        </button>
      )}

      {open && (
        <div
          role="dialog"
          aria-label="Daylight controls"
          data-testid="sun-popover"
          className={`summer-sun-popover ${OVERLAY_Z_CLASSES.overlay} ${
            variant === "desktop"
              ? "fixed md:absolute right-0 top-[calc(100%+10px)] w-[332px] max-w-[calc(100vw-1.5rem)]"
              : "mt-2 w-full"
          } p-3.5 rounded-[24px] bg-[var(--clay-bg-surface)] space-y-2.5`}
        >
          <SunControl variant="compact" />
          <div className="flex items-center justify-between px-2 pt-2 border-t border-[var(--surface-panel-border)]">
            <span className="text-xs font-bold text-[var(--ink-dark)]">
              Auto drift across the day
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={driftOn}
              aria-label="Auto drift sun across the day"
              onClick={toggleDrift}
              className="min-h-[44px] px-1 inline-flex items-center gap-2 cursor-pointer text-xs font-black text-[var(--ink-dark)]"
            >
              <span
                className="clay-toggle-track shrink-0"
                data-checked={driftOn ? "true" : "false"}
                aria-hidden="true"
              >
                <span className="clay-toggle-knob" />
              </span>
              <span>{driftOn ? "On" : "Off"}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
