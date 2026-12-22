"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Lock } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { BUILTIN_PRESETS } from "@/lib/game-settings";
import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";
import {
  buildModeStartHref,
  DEFAULT_MODE_SELECTIONS,
  formatDifficultyMeta,
  getPresetSettings,
  nextModeIndex,
  PLAY_MODES,
  PLAYABLE_BOT_DIFFICULTIES,
  readLastUsedMode,
  resolveInitialModeId,
  writeLastUsedMode,
  type ModeDraftSelections,
  type PlayModeDef,
} from "@/lib/modes";
import { ONLINE_TIME_CONTROLS } from "@/components/chess/OnlineMatchConfigFields";
import { useGameSettings } from "@/components/chess/useGameSettings";
import { ModeArt } from "@/components/themes/modes/ModeArt";
import "./modes.css";

interface ModePickerProps {
  /** Scalable mode registry (defaults to real `PLAY_MODES`; tests can pass 4+). */
  modes?: readonly PlayModeDef[];
}

export function ModePicker({ modes = PLAY_MODES }: ModePickerProps) {
  const router = useRouter();
  const { data: session, isPending: isSessionPending } = authClient.useSession();
  const { saveDefaultSettings } = useGameSettings();
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const [selectedId, setSelectedId] = useState<string>(() =>
    resolveInitialModeId(modes, null, null),
  );
  const [selections, setSelections] = useState<ModeDraftSelections>(DEFAULT_MODE_SELECTIONS);
  const [joinError, setJoinError] = useState<string | null>(null);

  // Sync initial selection from URL hash or last-used storage after mount (zero hydration mismatch).
  useEffect(() => {
    const syncFromHash = () => {
      const resolved = resolveInitialModeId(
        modes,
        window.location.hash,
        readLastUsedMode(),
      );
      setSelectedId(resolved);
    };
    const raf = requestAnimationFrame(syncFromHash);
    window.addEventListener("hashchange", syncFromHash);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("hashchange", syncFromHash);
    };
  }, [modes]);

  const activeIndex = Math.max(
    0,
    modes.findIndex((m) => m.id === selectedId),
  );
  const activeMode = modes[activeIndex] ?? modes[0];

  const selectMode = (id: string, focusTab = false) => {
    setSelectedId(id);
    setJoinError(null);
    writeLastUsedMode(id);
    const target = modes.find((m) => m.id === id);
    if (target && typeof window !== "undefined") {
      const nextHash = `#${target.hash}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, "", nextHash);
      }
    }
    if (focusTab) {
      const nextIdx = modes.findIndex((m) => m.id === id);
      if (nextIdx >= 0) {
        tabRefs.current[nextIdx]?.focus();
      }
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    const nextIdx = nextModeIndex(index, e.key, modes.length);
    if (nextIdx === null) return;
    e.preventDefault();
    const target = modes[nextIdx];
    if (target) {
      selectMode(target.id, true);
    }
  };

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMode) return;

    if (activeMode.options.kind === "bot" || activeMode.options.kind === "local") {
      saveDefaultSettings(
        getPresetSettings(
          selections.presetId,
          activeMode.options.kind === "local" ? selections.faceToFace : false,
        ),
      );
    }

    if (activeMode.options.kind === "online" && selections.onlineTab === "join") {
      const code = selections.joinCode.trim().toUpperCase();
      if (code.length !== 6) {
        setJoinError("Enter a 6-character room code to join.");
        return;
      }
    }

    router.push(buildModeStartHref(activeMode, selections));
  };

  if (!activeMode) return null;

  const isOnlineBlocked = activeMode.requiresAuth && !isSessionPending && !session;
  const startHref = buildModeStartHref(activeMode, selections);
  const difficultyIndex = Math.max(0, PLAYABLE_BOT_DIFFICULTIES.indexOf(selections.difficulty));

  return (
    <div className="mode-picker-shell">
      <header className="mb-7 sm:mb-9">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--mode-ink)]">
          Choose a Mode
        </h1>
        <p className="text-sm sm:text-base text-[var(--mode-muted)] mt-1.5 max-w-xl font-medium">
          Pick an opponent, set your rules, and step straight onto the board.
        </p>
      </header>

      <div className="mode-picker-grid">
        {/* Left Rail (Desktop vertical list; Mobile horizontal scroll-snap strip) */}
        <div
          role="tablist"
          aria-label="Play modes"
          aria-orientation="vertical"
          className="mode-picker-list"
        >
          {modes.map((mode, index) => {
            const isSelected = mode.id === activeMode.id;
            return (
              <button
                key={mode.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                id={`mode-tab-${mode.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`mode-panel-${mode.id}`}
                tabIndex={isSelected ? 0 : -1}
                onClick={() => selectMode(mode.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className="mode-tab-btn"
              >
                <span className="mode-tab-index" aria-hidden="true">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm sm:text-base font-black leading-tight truncate">
                    {mode.title}
                  </span>
                  <span className="block text-xs font-medium text-[var(--mode-muted)] mt-0.5 truncate">
                    {mode.shortLine}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Right Detail Pane */}
        <section
          id={`mode-panel-${activeMode.id}`}
          role="tabpanel"
          aria-labelledby={`mode-tab-${activeMode.id}`}
          className="mode-detail-pane"
        >
          <ModeArt
            kind={activeMode.art}
            faceToFace={selections.faceToFace}
            difficultyIndex={difficultyIndex}
          />

          <div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-[var(--mode-ink)]">
              {activeMode.title}
            </h2>
            <p className="text-sm text-[var(--mode-muted)] mt-1.5 leading-relaxed max-w-prose">
              {activeMode.description}
            </p>
          </div>

          <form onSubmit={handleStart} className="space-y-6">
            {/* Real mode-specific options */}
            {activeMode.options.kind === "bot" && (
              <div className="mode-options-group">
                <div className="mode-option-row">
                  <span className="mode-option-label">Difficulty</span>
                  <div className="mode-diff-grid" role="group" aria-label="Bot difficulty">
                    {PLAYABLE_BOT_DIFFICULTIES.map((diffId) => {
                      const cfg = DIFFICULTY_CONFIGS[diffId];
                      const active = selections.difficulty === diffId;
                      return (
                        <button
                          key={diffId}
                          type="button"
                          aria-pressed={active}
                          onClick={() =>
                            setSelections((prev) => ({ ...prev, difficulty: diffId }))
                          }
                          className="mode-seg-btn"
                        >
                          <span>{cfg.label}</span>
                          <span className="text-[10px] font-semibold opacity-80">
                            {formatDifficultyMeta(diffId)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="mode-option-row">
                  <span className="mode-option-label">Your Side</span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Your color">
                    {(["white", "black"] as const).map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-pressed={selections.playerColor === color}
                        onClick={() =>
                          setSelections((prev) => ({ ...prev, playerColor: color }))
                        }
                        className="mode-seg-btn min-w-[84px]"
                      >
                        {color === "white" ? "White" : "Black"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mode-option-row">
                  <span className="mode-option-label">Hints &amp; Undo</span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Assist preset">
                    {BUILTIN_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={selections.presetId === preset.id}
                        onClick={() =>
                          setSelections((prev) => ({ ...prev, presetId: preset.id }))
                        }
                        className="mode-seg-btn"
                      >
                        <span>{preset.label}</span>
                        <span className="text-[10px] font-semibold opacity-80">
                          {preset.id === "learner"
                            ? "Unlimited"
                            : preset.id === "standard"
                              ? "3h · 3u"
                              : "Off"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeMode.options.kind === "local" && (
              <div className="mode-options-group">
                <div className="mode-option-row">
                  <span className="mode-option-label">Starting Side</span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Starting color">
                    {(["white", "black"] as const).map((color) => (
                      <button
                        key={color}
                        type="button"
                        aria-pressed={selections.playerColor === color}
                        onClick={() =>
                          setSelections((prev) => ({ ...prev, playerColor: color }))
                        }
                        className="mode-seg-btn min-w-[84px]"
                      >
                        {color === "white" ? "White" : "Black"}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mode-option-row">
                  <span className="mode-option-label">Hints &amp; Undo</span>
                  <div className="flex flex-wrap gap-1.5" role="group" aria-label="Assist preset">
                    {BUILTIN_PRESETS.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={selections.presetId === preset.id}
                        onClick={() =>
                          setSelections((prev) => ({ ...prev, presetId: preset.id }))
                        }
                        className="mode-seg-btn"
                      >
                        <span>{preset.label}</span>
                        <span className="text-[10px] font-semibold opacity-80">
                          {preset.id === "learner"
                            ? "Unlimited"
                            : preset.id === "standard"
                              ? "3h · 3u"
                              : "Off"}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mode-option-row">
                  <span className="mode-option-label">Face-to-Face</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={selections.faceToFace}
                    onClick={() =>
                      setSelections((prev) => ({ ...prev, faceToFace: !prev.faceToFace }))
                    }
                    className="min-h-[44px] inline-flex items-center gap-2.5 text-xs font-bold text-[var(--mode-ink)] cursor-pointer self-start sm:self-auto"
                  >
                    <span>Rotate top strip 180°</span>
                    <span
                      className="clay-toggle-track shrink-0"
                      data-checked={selections.faceToFace ? "true" : "false"}
                      aria-hidden="true"
                    >
                      <span className="clay-toggle-knob" />
                    </span>
                  </button>
                </div>
              </div>
            )}

            {activeMode.options.kind === "online" && (
              isOnlineBlocked ? (
                <div className="mode-auth-callout" role="status">
                  <div className="flex items-start gap-2.5">
                    <Lock className="w-4 h-4 mt-0.5 shrink-0 text-[var(--mode-accent)]" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-black text-[var(--mode-ink)]">
                        Sign in required for online duels
                      </p>
                      <p className="text-xs text-[var(--mode-muted)] mt-0.5 leading-relaxed">
                        Private room codes, live clocks, and rematch offers require an account.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/sign-in?next=${encodeURIComponent(startHref)}`}
                      className="mode-start-btn"
                    >
                      <span>Sign in to play online</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </Link>
                    <Link
                      href={`/sign-up?next=${encodeURIComponent(startHref)}`}
                      className="mode-seg-btn"
                    >
                      Create account
                    </Link>
                    <Link
                      href="/"
                      className="text-xs font-bold text-[var(--mode-muted)] hover:text-[var(--mode-ink)] min-h-[44px] px-2 inline-flex items-center transition-colors"
                    >
                      Back home
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="mode-options-group">
                  <div className="mode-option-row">
                    <span className="mode-option-label">Room Action</span>
                    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Room action">
                      {(["create", "join"] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          aria-pressed={selections.onlineTab === tab}
                          onClick={() => {
                            setJoinError(null);
                            setSelections((prev) => ({ ...prev, onlineTab: tab }));
                          }}
                          className="mode-seg-btn min-w-[116px]"
                        >
                          {tab === "create" ? "Create room" : "Join by code"}
                        </button>
                      ))}
                    </div>
                  </div>

                  {selections.onlineTab === "create" ? (
                    <>
                      <div className="mode-option-row">
                        <span className="mode-option-label">Time Control</span>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Time control">
                          {ONLINE_TIME_CONTROLS.slice(0, 5).map((tc) => (
                            <button
                              key={tc.label}
                              type="button"
                              aria-pressed={
                                selections.onlineTimeSec === tc.totalSec &&
                                selections.onlineIncSec === tc.incSec
                              }
                              onClick={() =>
                                setSelections((prev) => ({
                                  ...prev,
                                  onlineTimeSec: tc.totalSec,
                                  onlineIncSec: tc.incSec,
                                }))
                              }
                              className="mode-seg-btn"
                            >
                              <span>{tc.label}</span>
                              <span className="text-[10px] font-semibold opacity-80">
                                {tc.desc}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="mode-option-row">
                        <span className="mode-option-label">Host Color</span>
                        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Host color">
                          {(["white", "black", "random"] as const).map((c) => (
                            <button
                              key={c}
                              type="button"
                              aria-pressed={selections.onlineColor === c}
                              onClick={() =>
                                setSelections((prev) => ({ ...prev, onlineColor: c }))
                              }
                              className="mode-seg-btn min-w-[78px] capitalize"
                            >
                              {c}
                            </button>
                          ))}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="mode-option-row">
                      <label htmlFor="modes-room-code" className="mode-option-label">
                        Room Code
                      </label>
                      <div className="flex flex-col gap-1 w-full sm:max-w-[220px]">
                        <input
                          id="modes-room-code"
                          type="text"
                          maxLength={6}
                          value={selections.joinCode}
                          onChange={(e) => {
                            setJoinError(null);
                            setSelections((prev) => ({
                              ...prev,
                              joinCode: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                            }));
                          }}
                          placeholder="ABC123"
                          aria-invalid={Boolean(joinError)}
                          className="clay-inset min-h-[44px] w-full px-3.5 rounded-xl font-mono text-sm font-black tracking-[0.2em] text-center uppercase"
                        />
                        {joinError && (
                          <span role="alert" className="text-xs font-bold text-[var(--accent-danger)]">
                            {joinError}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )
            )}

            {/* Single primary Start CTA */}
            {!isOnlineBlocked && (
              <div className="flex flex-wrap items-center gap-4 pt-1">
                <button type="submit" className="mode-start-btn w-full sm:w-auto">
                  <span>
                    {activeMode.options.kind === "online" && selections.onlineTab === "join"
                      ? "Join Room"
                      : activeMode.ctaLabel}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <Link
                  href="/"
                  className="text-xs font-bold text-[var(--mode-muted)] hover:text-[var(--mode-ink)] min-h-[44px] inline-flex items-center transition-colors"
                >
                  Back home
                </Link>
              </div>
            )}
          </form>
        </section>
      </div>
    </div>
  );
}
