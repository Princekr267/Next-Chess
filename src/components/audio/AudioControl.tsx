"use client";

import React, { useEffect, useRef, useState } from "react";
import { Volume2, X } from "lucide-react";
import { NavSoundIcon } from "@/components/nav/NavIcons";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import { useSound } from "./AudioProvider";

interface AudioControlProps {
  variant?: "desktop" | "mobile";
}

function SwitchRow({
  label,
  note,
  checked,
  onChange,
}: {
  label: string;
  note?: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex min-h-[44px] items-center justify-between gap-3">
      <span className="min-w-0">
        <span className="block text-xs font-black text-[var(--ink-dark)]">{label}</span>
        {note && <span className="block text-[11px] font-medium leading-snug text-[var(--ink-muted)]">{note}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className="clay-toggle-track shrink-0"
        data-checked={checked ? "true" : "false"}
      >
        <span className="clay-toggle-knob" />
      </button>
    </div>
  );
}

/**
 * Nav sound button. Opens a popover with mute, volume and a switch per kind of
 * sound. Renders only after mount, so server and client markup match.
 */
export function AudioControl({ variant = "desktop" }: AudioControlProps) {
  const {
    isMounted,
    prefs,
    playSound,
    toggleMute,
    setSfxOn,
    setSfxVolume,
    setClockTickOn,
    setUiSoundOn,
    setScrollSoundOn,
  } = useSound();

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen]);

  if (!isMounted) return null;

  const isAudiblyMuted = prefs.muted || !prefs.sfxOn;

  const handleToggleOpen = () => {
    setIsOpen((prev) => !prev);
  };

  if (variant === "mobile") {
    return (
      <div className="clay-inset rounded-xl p-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-[var(--ink-light)] flex items-center gap-1.5">
            <NavSoundIcon
              muted={prefs.muted}
              className={`w-4 h-4 ${prefs.muted ? "text-[var(--ink-dark-muted)]" : "text-[var(--ink-gold)]"}`}
            />
            <span>Sound</span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              aria-pressed={prefs.muted}
              aria-label={prefs.muted ? "Unmute all audio" : "Mute all audio"}
              className="camp-btn camp-btn-slate min-h-[44px] !py-1.5 !px-3 !text-xs font-black"
            >
              {prefs.muted ? "Unmute" : "Mute"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        aria-label={isOpen ? "Close sound controls" : "Open sound controls"}
        aria-expanded={isOpen}
        data-tooltip="Sound"
        data-active={isOpen ? "true" : "false"}
        className="nav-icon-btn"
      >
        <span className="nav-icon-visual">
          <NavSoundIcon muted={isAudiblyMuted} className="w-[18px] h-[18px]" />
        </span>
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Sound controls"
          className={`absolute right-0 top-13 w-80 max-w-[calc(100vw-2rem)] camp-card-canvas rounded-2xl p-4 space-y-3.5 ${OVERLAY_Z_CLASSES.overlay}`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-black text-[var(--ink-dark)] flex items-center gap-1.5">
              <Volume2 className="w-4 h-4 text-[var(--accent-brand)]" aria-hidden="true" />
              <span>Sound</span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={toggleMute}
                aria-pressed={prefs.muted}
                aria-label={prefs.muted ? "Unmute all audio" : "Mute all audio"}
                className="camp-btn camp-btn-slate min-h-[44px] !py-1.5 !px-3 !text-xs font-black"
              >
                {prefs.muted ? "Unmute" : "Mute"}
              </button>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close sound popover"
                className="camp-btn camp-btn-white min-h-[44px] min-w-[44px] !p-2"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="clay-inset rounded-xl px-3 py-1.5">
            <SwitchRow
              label="Sound effects"
              checked={prefs.sfxOn}
              onChange={(next) => {
                setSfxOn(next);
                if (next) playSound("uiOn");
              }}
            />
            <input
              id="audio-sfx-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.sfxVolume}
              aria-label="Sound effects volume"
              onChange={(e) => setSfxVolume(Number(e.target.value))}
              className="clay-range"
              style={{ "--range-pct": `${prefs.sfxVolume * 100}%` } as React.CSSProperties}
            />
          </div>

          <div className="clay-inset rounded-xl px-3 py-1.5">
            <SwitchRow
              label="Scroll melody"
              note="Scrolling the front page plays the theme's tune."
              checked={prefs.scrollSoundOn}
              onChange={setScrollSoundOn}
            />
            <SwitchRow
              label="Button sounds"
              note="Taps, switches, sliders and links."
              checked={prefs.uiSoundOn}
              onChange={setUiSoundOn}
            />
            <SwitchRow
              label="Clock tick"
              note="The last 5 seconds of your clock."
              checked={prefs.clockTickOn}
              onChange={setClockTickOn}
            />
          </div>

          <p className="text-[11px] font-medium text-[var(--ink-muted)] text-center">
            All sounds are synthesized in your browser.
          </p>
        </div>
      )}
    </div>
  );
}
