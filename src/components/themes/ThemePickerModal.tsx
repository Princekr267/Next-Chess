"use client";

import React, { useEffect } from "react";
import { Gauge, Palette, Sparkles, Volume2, X } from "lucide-react";
import { useSound } from "@/components/audio/AudioProvider";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { OverlayDialog } from "@/components/ui/OverlayPortal";
import { SlidingSelector } from "@/components/ui/SlidingSelector";
import { getThemeDefinition, THEME_LIST } from "@/lib/themes/registry";
import type { ThemeId } from "@/lib/themes/types";
import { useTheme, type ThemeSelectionValue } from "./ThemeProvider";
import { SunControl } from "./SunControl";
import { ThemeSceneThumbnail } from "./ThemeSceneThumbnail";
import { ThunderToggle } from "./verdant/ThunderToggle";

interface ThemePickerModalProps {
  isOpen: boolean;
  onClose: () => void;
}


/**
 * Accessible Theme Picker dialog (`OverlayDialog` + keyboard `SlidingSelector`
 * radiogroup). Persists mode (`auto` | `classic` | `frost`) and `reduceEffects`
 * cleanly via `ThemeProvider`.
 */
export function ThemePickerModal({ isOpen, onClose }: ThemePickerModalProps) {
  const {
    themeId,
    selectionValue,
    autoThemeId,
    autoLabel,
    reduceEffects,
    selectThemeChoice,
    setReduceEffects,
  } = useTheme();

  const { reduceMotion, toggleReduceMotion } = useReduceMotionPreference();
  const { prefs: audioPrefs, setSfxOn, setScrollSoundOn, playSound } = useSound();

  // Preload live theme stylesheets cleanly only once the user opens the Theme Picker
  useEffect(() => {
    if (!isOpen) return;
    void import("@/styles/themes/frost.css");
    void import("@/styles/themes/summer.css");
    void import("@/styles/themes/monsoon.css");
  }, [isOpen]);

  if (!isOpen) return null;

  const activeDef = getThemeDefinition(themeId);
  const liveThemes = THEME_LIST.filter((t) => t.status === "live");

  const options: Array<{
    value: ThemeSelectionValue;
    previewId: ThemeId;
    title: string;
    subtitle: string;
  }> = [
    {
      value: "auto",
      previewId: autoThemeId,
      title: "Auto",
      subtitle: autoLabel,
    },
    ...liveThemes.map((t) => ({
      value: t.id as ThemeSelectionValue,
      previewId: t.id,
      title: t.name,
      subtitle: t.blurb,
    })),
  ];

  return (
    <OverlayDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy="theme-picker-title"
      layoutClassName="open:flex items-center justify-center bg-[var(--surface-backdrop)] p-3 sm:p-4 animate-in fade-in duration-150 motion-reduce:animate-none"
    >
      <div
        className="relative w-full max-w-lg rounded-3xl camp-card-canvas snow-cap snow-cap-dialog frost-corners"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative z-2 max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4">
          <div className="clay-raised-sm ice-surface ice-dialog-header p-3.5 -m-1 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="camp-badge camp-badge-violet mb-1.5">
                <Palette className="w-3 h-3 mr-1" />
                APPEARANCE
              </span>
              <h2
                id="theme-picker-title"
                className="text-xl font-black text-[var(--ink-dark)]"
              >
                Choose Theme
              </h2>
              <p className="text-xs font-medium text-[var(--ink-muted)] mt-0.5">
                Active: <strong>{activeDef.name}</strong>
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close theme picker"
              className="camp-btn camp-btn-white min-h-[44px] min-w-[44px] !p-2 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SlidingSelector
            variant="chips"
            roleOverride="radiogroup"
            ariaLabel="Board and page theme"
            value={selectionValue}
            onChange={selectThemeChoice}
            className="clay-inset grid grid-cols-2 gap-2 p-2 rounded-2xl"
            options={options.map((opt) => {
              const isSelected = selectionValue === opt.value;
              const isAuto = opt.value === "auto";
              return {
                value: opt.value,
                ariaLabel: `${opt.title}: ${opt.subtitle}`,
                testId: `theme-option-${opt.value}`,
                wrapperClassName: undefined,
                className: isAuto
                  ? "col-span-2 group/thumb clay-chip w-full min-h-[44px] p-2 flex flex-row items-center text-left gap-2.5 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2"
                  : "group/thumb clay-chip min-h-[44px] p-2 flex flex-col items-stretch text-left gap-1.5 focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2",
                activeClassName: "clay-chip-selected",
                label: isAuto ? (
                  <div className="flex items-center gap-2.5 w-full min-w-0">
                    <ThemeSceneThumbnail
                      themeId={opt.previewId}
                      isAuto
                      className="w-14 h-10 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-[var(--ink-dark)] truncate">
                          {opt.title}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-black uppercase text-[var(--ink-warm-accent)] shrink-0">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-medium text-[var(--ink-muted)] leading-snug truncate">
                        {opt.subtitle}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1.5 w-full">
                    <ThemeSceneThumbnail
                      themeId={opt.previewId}
                      className="w-full h-[64px] sm:h-auto sm:aspect-[4/3]"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-black text-[var(--ink-dark)] truncate">
                          {opt.title}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-black uppercase text-[var(--ink-warm-accent)] shrink-0">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="hidden sm:block text-[11px] font-medium text-[var(--ink-muted)] leading-snug mt-0.5 line-clamp-2">
                        {opt.subtitle}
                      </p>
                    </div>
                  </div>
                ),
              };
            })}
          />

          {themeId === "summer" && <SunControl variant="compact" />}

          <div className="clay-raised-sm p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-sm font-black text-[var(--ink-dark)] flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
                  <span>Sound</span>
                </span>
                <p className="text-xs font-medium text-[var(--ink-muted)] truncate">
                  {activeDef.audio.label}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={audioPrefs.sfxOn}
                  aria-label="Toggle sound effects"
                  onClick={() => {
                    const next = !audioPrefs.sfxOn;
                    setSfxOn(next);
                    if (next) playSound("uiClick");
                  }}
                  className={`camp-btn min-h-[44px] !py-1.5 !px-3 !text-xs font-black ${
                    audioPrefs.sfxOn ? "camp-btn-yellow" : "camp-btn-slate"
                  }`}
                >
                  SFX {audioPrefs.sfxOn ? "On" : "Off"}
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audioPrefs.scrollSoundOn}
                  aria-label="Toggle scroll melody"
                  onClick={() => setScrollSoundOn(!audioPrefs.scrollSoundOn)}
                  className={`camp-btn min-h-[44px] !py-1.5 !px-3 !text-xs font-black ${
                    audioPrefs.scrollSoundOn ? "camp-btn-teal" : "camp-btn-slate"
                  }`}
                >
                  Scroll melody {audioPrefs.scrollSoundOn ? "On" : "Off"}
                </button>
              </div>
            </div>
            <p className="text-[11px] font-medium text-[var(--ink-muted)]">
              All sounds are synthesized in your browser.
            </p>
          </div>

          {themeId === "monsoon" && <ThunderToggle forcedOff={reduceEffects || reduceMotion} />}

          <button
            type="button"
            role="switch"
            aria-checked={reduceEffects}
            aria-label="Reduce decorative theme effects"
            onClick={() => setReduceEffects(!reduceEffects)}
            className="clay-raised-sm min-h-[44px] w-full p-3.5 flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.99] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2"
          >
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="text-sm font-black text-[var(--ink-dark)] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[var(--accent-brand)] shrink-0" />
                <span>Reduce effects</span>
              </span>
              <span className="text-xs font-medium text-[var(--ink-muted)] leading-snug">
                Turns off snow caps, corner frost, drifting specks, and entrance moments while keeping theme colors.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`w-7 text-right text-xs font-black ${
                  reduceEffects
                    ? "text-[var(--ink-success)]"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                {reduceEffects ? "On" : "Off"}
              </span>
              <span
                className="clay-toggle-track"
                data-checked={reduceEffects ? "true" : "false"}
                aria-hidden="true"
              >
                <span className="clay-toggle-knob" />
              </span>
            </div>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={reduceMotion}
            aria-label="Reduce motion"
            onClick={toggleReduceMotion}
            className="clay-raised-sm min-h-[44px] w-full p-3.5 flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.99] motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-[var(--focus-ring-color)] focus-visible:outline-offset-2"
          >
            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="text-sm font-black text-[var(--ink-dark)] flex items-center gap-1.5">
                <Gauge className="w-4 h-4 text-[var(--accent-brand)] shrink-0" />
                <span>Reduce motion</span>
              </span>
              <span className="text-xs font-medium text-[var(--ink-muted)] leading-snug">
                Disables sliding transitions, entrance stagger, and micro-motion across the app.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`w-7 text-right text-xs font-black ${
                  reduceMotion
                    ? "text-[var(--ink-success)]"
                    : "text-[var(--ink-muted)]"
                }`}
              >
                {reduceMotion ? "On" : "Off"}
              </span>
              <span
                className="clay-toggle-track"
                data-checked={reduceMotion ? "true" : "false"}
                aria-hidden="true"
              >
                <span className="clay-toggle-knob" />
              </span>
            </div>
          </button>
        </div>
      </div>
    </OverlayDialog>
  );
}
