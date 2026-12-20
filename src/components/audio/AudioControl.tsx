"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Music,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import { useSound } from "./AudioProvider";

interface AudioControlProps {
  variant?: "desktop" | "mobile";
}

/**
 * Compact Nav audio button opening a clay popover with master mute, SFX/music
 * toggles & volumes, clock tick toggle, variation controls, and now-playing label.
 * Renders only after mount to guarantee zero SSR hydration mismatch.
 * Strictly uses CSS variables (no hex literals).
 */
export function AudioControl({ variant = "desktop" }: AudioControlProps) {
  const {
    isMounted,
    prefs,
    music,
    playSound,
    toggleMute,
    setSfxOn,
    setSfxVolume,
    setClockTickOn,
    setMusicOn,
    setMusicVolume,
    newVariation,
    previousVariation,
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

  const isAudiblyMuted = prefs.muted || (!prefs.sfxOn && !music.isPlaying);

  const handleToggleOpen = () => {
    setIsOpen((prev) => !prev);
  };

  if (variant === "mobile") {
    return (
      <div className="clay-inset rounded-xl p-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black uppercase tracking-wider text-[var(--ink-light)] flex items-center gap-1.5">
            {prefs.muted ? (
              <VolumeX className="w-4 h-4 text-[var(--ink-dark-muted)]" aria-hidden="true" />
            ) : (
              <Volume2 className="w-4 h-4 text-[var(--ink-gold)]" aria-hidden="true" />
            )}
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
            <button
              type="button"
              onClick={() => setMusicOn(!music.isPlaying)}
              aria-pressed={music.isPlaying}
              aria-label={music.isPlaying ? "Pause theme music" : "Play theme music"}
              className="camp-btn camp-btn-yellow min-h-[44px] !py-1.5 !px-3 !text-xs font-black inline-flex items-center gap-1"
            >
              {music.isPlaying ? (
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Music</span>
            </button>
          </div>
        </div>
        {music.nowPlaying && (
          <p className="text-[11px] font-bold text-[var(--ink-dark-muted)] truncate">
            {music.nowPlaying}
          </p>
        )}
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
        className="min-h-[44px] min-w-[44px] rounded-full flex items-center justify-center text-[var(--ink-light)] hover:brightness-110 active:scale-95 transition-[filter,transform] motion-reduce:transition-none cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2"
        style={{
          background: isOpen
            ? "var(--slide-pill-nav-bg)"
            : "var(--surface-panel-dark)",
          color: isOpen ? "var(--ink-warm-accent)" : undefined,
        }}
      >
        {isAudiblyMuted ? (
          <VolumeX className="w-4 h-4" aria-hidden="true" />
        ) : (
          <Volume2 className="w-4 h-4" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label="Sound and music controls"
          className={`absolute right-0 top-13 w-80 max-w-[calc(100vw-2rem)] camp-card-canvas rounded-2xl p-4 space-y-3.5 ${OVERLAY_Z_CLASSES.overlay}`}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-black text-[var(--ink-dark)] flex items-center gap-1.5">
              <Music className="w-4 h-4 text-[var(--accent-brand)]" aria-hidden="true" />
              <span>Sound &amp; Music</span>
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

          {/* SFX Controls */}
          <div className="clay-inset rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="audio-sfx-vol"
                className="text-xs font-black text-[var(--ink-dark)]"
              >
                Sound Effects
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.sfxOn}
                aria-label="Toggle sound effects"
                onClick={() => {
                  const next = !prefs.sfxOn;
                  setSfxOn(next);
                  if (next) playSound("uiClick");
                }}
                className="clay-toggle-track min-h-[28px]"
                data-checked={prefs.sfxOn ? "true" : "false"}
              >
                <span className="clay-toggle-knob" />
              </button>
            </div>
            <input
              id="audio-sfx-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.sfxVolume}
              aria-label="Sound effects volume"
              onChange={(e) => setSfxVolume(Number(e.target.value))}
              className="w-full cursor-pointer min-h-[28px]"
            />
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] font-bold text-[var(--ink-muted)]">
                Clock tick (last 5 s)
              </span>
              <button
                type="button"
                role="switch"
                aria-checked={prefs.clockTickOn}
                aria-label="Toggle last-5-second clock tick"
                onClick={() => setClockTickOn(!prefs.clockTickOn)}
                className="clay-toggle-track"
                data-checked={prefs.clockTickOn ? "true" : "false"}
              >
                <span className="clay-toggle-knob" />
              </button>
            </div>
          </div>

          {/* Music Controls */}
          <div className="clay-inset rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="audio-music-vol"
                className="text-xs font-black text-[var(--ink-dark)]"
              >
                Theme Music
              </label>
              <button
                type="button"
                role="switch"
                aria-checked={music.isPlaying}
                aria-label="Toggle theme music"
                onClick={() => setMusicOn(!music.isPlaying)}
                className="clay-toggle-track min-h-[28px]"
                data-checked={music.isPlaying ? "true" : "false"}
              >
                <span className="clay-toggle-knob" />
              </button>
            </div>

            <input
              id="audio-music-vol"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={prefs.musicVolume}
              aria-label="Theme music volume"
              onChange={(e) => setMusicVolume(Number(e.target.value))}
              className="w-full cursor-pointer min-h-[28px]"
            />

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={previousVariation}
                disabled={!music.canGoPrevious}
                aria-label="Previous music variation"
                className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
              >
                <SkipBack className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => setMusicOn(!music.isPlaying)}
                aria-label={music.isPlaying ? "Pause music" : "Play music"}
                className="camp-btn camp-btn-yellow min-h-[44px] !p-2 flex items-center justify-center"
              >
                {music.isPlaying ? (
                  <Pause className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Play className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={newVariation}
                aria-label="New music variation"
                className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center"
              >
                <SkipForward className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {music.nowPlaying && (
              <p className="text-[11px] font-bold text-[var(--ink-dark)] truncate text-center">
                {music.nowPlaying}
              </p>
            )}
          </div>

          <p className="text-[11px] font-medium text-[var(--ink-muted)] text-center">
            All sounds are synthesized in your browser.
          </p>
        </div>
      )}
    </div>
  );
}
