"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  Bookmark,
  Check,
  ChevronDown,
  Gamepad2,
  HelpCircle,
  Play,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  BUILTIN_PRESETS,
  cloneSettings,
  DEFAULT_GAME_SETTINGS,
  formatSetupSummaryLine,
  resolveActivePresetId,
  sanitizeForOnline,
  type GameSettings,
  type SavedPreset,
} from "@/lib/game-settings";
import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";
import { BOT_DIFFICULTIES, type BotDifficultyId } from "./bot-helpers";
import {
  AssistsRulesSection,
  HelpRulesSection,
  OnlineRatedBadge,
  RULES_FOCUS_RING,
} from "./GameRulesSections";
import { useDialogA11y } from "@/components/ui/useDialogA11y";
import { SlidingSelector } from "@/components/ui/SlidingSelector";

export type SetupVariant = "bot" | "local" | "online";

export interface GameSetupResult {
  settings: GameSettings;
  difficulty: BotDifficultyId;
  playerColor: "white" | "black";
  playerOne: string;
  playerTwo: string;
}

interface GameSetupScreenProps {
  variant: SetupVariant;
  savedSettings: GameSettings;
  isLoaded: boolean;
  userPresets: SavedPreset[];
  initialDifficulty?: BotDifficultyId;
  initialPlayerColor?: "white" | "black";
  initialPlayerOne?: string;
  initialPlayerTwo?: string;
  onStart: (result: GameSetupResult, saveAsDefault: boolean) => void;
  onSavePreset: (
    name: string,
    draftSettings: GameSettings,
  ) => { ok: boolean; error?: string; savedName?: string };
  onDeletePreset: (presetId: string) => void;
  onClose: () => void;
  onPrefetchGame?: () => void;
}

const FOCUS_RING = RULES_FOCUS_RING;

function AccordionSection({
  title,
  icon,
  isOpen,
  onToggle,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const contentId = useId();
  return (
    <section className="clay-raised min-w-0 overflow-hidden">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={contentId}
        onClick={onToggle}
        className={`clay-section-header w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-2 text-left rounded-2xl ${FOCUS_RING}`}
      >
        <span className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[var(--ink-dark)] min-w-0">
          {icon}
          <span className="truncate">{title}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-[var(--ink-warm-accent)] shrink-0 transition-transform duration-200 motion-reduce:transition-none ${
            isOpen ? "rotate-180" : "rotate-0"
          }`}
        />
      </button>

      {isOpen && (
        <div
          id={contentId}
          className="p-3.5 sm:p-4 space-y-3.5 min-w-0 clay-fade-in motion-reduce:animate-none"
        >
          {children}
        </div>
      )}
    </section>
  );
}

export function GameSetupScreen({
  variant,
  savedSettings,
  isLoaded,
  userPresets,
  initialDifficulty = "medium",
  initialPlayerColor = "white",
  initialPlayerOne = "Player 1",
  initialPlayerTwo = "Player 2",
  onStart,
  onSavePreset,
  onDeletePreset,
  onClose,
  onPrefetchGame,
}: GameSetupScreenProps) {
  const isOnlineVariant = variant === "online";

  const sanitizeForVariant = (raw: GameSettings): GameSettings =>
    isOnlineVariant ? sanitizeForOnline(raw) : cloneSettings(raw);

  // Local draft only — opening or editing never writes back to saved default until "Save as default & play"
  const [draftSettings, setDraftSettings] = useState<GameSettings>(() =>
    sanitizeForVariant(savedSettings),
  );
  const [prevSavedSettings, setPrevSavedSettings] = useState(savedSettings);
  const [prevIsLoaded, setPrevIsLoaded] = useState(isLoaded);
  const [prevIsOnline, setPrevIsOnline] = useState(isOnlineVariant);
  const [hasEditedDraft, setHasEditedDraft] = useState(false);
  const [customSnapshot, setCustomSnapshot] = useState<GameSettings>(() =>
    sanitizeForVariant(savedSettings),
  );
  const [manualCustomStop, setManualCustomStop] = useState(false);

  // Sync draft immediately when hydrated defaults arrive (before user edits draft)
  if (
    savedSettings !== prevSavedSettings ||
    isLoaded !== prevIsLoaded ||
    isOnlineVariant !== prevIsOnline
  ) {
    setPrevSavedSettings(savedSettings);
    setPrevIsLoaded(isLoaded);
    setPrevIsOnline(isOnlineVariant);
    if (!hasEditedDraft) {
      const next = sanitizeForVariant(savedSettings);
      setDraftSettings(next);
      setCustomSnapshot(next);
    }
  }

  const [difficulty, setDifficulty] = useState<BotDifficultyId>(initialDifficulty);
  const [playerColor, setPlayerColor] = useState<"white" | "black">(initialPlayerColor);
  const [playerOne, setPlayerOne] = useState(initialPlayerOne);
  const [playerTwo, setPlayerTwo] = useState(initialPlayerTwo);

  // Accordions: Game & Help open by default; Assists collapsed
  const [openGame, setOpenGame] = useState(true);
  const [openHelp, setOpenHelp] = useState(true);
  const [openAssists, setOpenAssists] = useState(false);

  // Save named preset secondary form
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [presetName, setPresetName] = useState("");
  const [presetFeedback, setPresetFeedback] = useState<{
    type: "ok" | "err";
    text: string;
  } | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const presetSliderId = useId();
  const botSliderId = useId();

  // Prefetch board chunks while the user configures rules
  useEffect(() => {
    onPrefetchGame?.();
  }, [onPrefetchGame]);

  useDialogA11y({
    isOpen: true,
    onClose,
    dialogRef,
    initialFocusRef: closeButtonRef,
  });

  const updateDraft = (updater: (prev: GameSettings) => GameSettings) => {
    setHasEditedDraft(true);
    setDraftSettings((prev) => {
      const next = sanitizeForVariant(updater(prev));
      setCustomSnapshot(next);
      return next;
    });
    setManualCustomStop(false);
  };

  const applyPreset = (presetSettings: GameSettings) => {
    setHasEditedDraft(true);
    setManualCustomStop(false);
    setDraftSettings(sanitizeForVariant(presetSettings));
  };

  const handleResetToDefaults = () => {
    setHasEditedDraft(true);
    setManualCustomStop(false);
    const reset = sanitizeForVariant(DEFAULT_GAME_SETTINGS);
    setDraftSettings(reset);
    setCustomSnapshot(reset);
    setDifficulty("medium");
    setPlayerColor("white");
    setPlayerOne(initialPlayerOne || "Player 1");
    setPlayerTwo("Player 2");
    setPresetFeedback(null);
  };

  const handleSavePresetSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onSavePreset(presetName, draftSettings);
    if (!res.ok) {
      setPresetFeedback({ type: "err", text: res.error ?? "Could not save preset." });
      return;
    }
    setPresetName("");
    setPresetFeedback({ type: "ok", text: `Saved preset "${res.savedName}".` });
    setShowSavePreset(false);
  };

  const activePresetId = resolveActivePresetId(draftSettings, userPresets);
  const visibleBuiltinPresets = BUILTIN_PRESETS.filter(
    (p) => !(isOnlineVariant && p.settings.hints.mode === "unlimited"),
  );
  const presetStops = [
    { id: "custom" as const, label: "Custom", subtitle: "Your rules", settings: customSnapshot },
    ...visibleBuiltinPresets.map((p) => ({
      id: p.id,
      label: p.label,
      subtitle:
        p.settings.hints.mode === "unlimited"
          ? "Unlimited"
          : p.settings.hints.mode === "limited"
            ? `${p.settings.hints.limit}h · ${p.settings.undo.limit}u`
            : "No assists",
      settings: p.settings,
    })),
  ];
  const activeBuiltinIdx = visibleBuiltinPresets.findIndex((p) => p.id === activePresetId);
  const isCustomStopActive = manualCustomStop || activeBuiltinIdx < 0;
  const presetSliderMax = Math.max(1, presetStops.length - 1);
  const presetSliderValue = isCustomStopActive ? 0 : activeBuiltinIdx + 1;
  const presetRangePct = Math.round((presetSliderValue / presetSliderMax) * 100);
  const activeBadgeLabel = manualCustomStop
    ? "Custom"
    : activeBuiltinIdx >= 0
      ? visibleBuiltinPresets[activeBuiltinIdx].label
      : activePresetId === "custom"
        ? "Custom"
        : userPresets.find((p) => p.id === activePresetId)?.name ?? "Custom";

  const botIndex = Math.max(0, BOT_DIFFICULTIES.indexOf(difficulty));
  const botRangePct = Math.round((botIndex / Math.max(1, BOT_DIFFICULTIES.length - 1)) * 100);

  const difficultyLabel = DIFFICULTY_CONFIGS[difficulty].label;
  const summaryLine = formatSetupSummaryLine({
    variant,
    settings: draftSettings,
    difficultyLabel,
    playerColor,
  });

  const isOnlineUnrated =
    isOnlineVariant && (draftSettings.hints.mode !== "off" || draftSettings.undo.mode !== "off");

  const startPayload = (saveAsDefault: boolean) => {
    onStart(
      {
        settings: sanitizeForVariant(draftSettings),
        difficulty,
        playerColor,
        playerOne: playerOne.trim() || "Player 1",
        playerTwo: playerTwo.trim() || "Player 2",
      },
      saveAsDefault,
    );
  };

  const titleText =
    variant === "bot"
      ? "Bot Match Setup"
      : variant === "local"
        ? "Local Match Setup"
        : "Online Duel Rules";

  return (
    <>
      {/* In bot mode only, hint browser to prefetch Stockfish assets without spawning Worker yet */}
      {variant === "bot" && (
        <>
          <link rel="prefetch" href="/engine/stockfish-19-lite-single.js" />
          <link rel="prefetch" href="/engine/stockfish-19-lite-single.wasm" />
        </>
      )}

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-setup-title"
        className="fixed inset-0 z-[90] h-[100dvh] w-full flex flex-col bg-[var(--clay-bg)] sm:static sm:z-auto sm:h-auto sm:w-full sm:max-w-[640px] sm:mx-auto sm:bg-transparent clay-fade-in motion-reduce:animate-none snow-cap snow-cap-dialog snow-cap-dialog-fullscreen frost-corners sm:rounded-3xl"
      >
        <div className="relative z-[2] flex flex-col flex-1 min-h-0 h-full w-full min-w-0 sm:flex-none sm:h-auto camp-card-canvas rounded-none sm:rounded-3xl max-sm:overflow-hidden sm:overflow-visible">
          {/* Sticky Header */}
          <header className="clay-bar-surface ice-surface ice-dialog-header shrink-0 sticky top-0 z-10 px-4 py-3.5 sm:px-6 sm:pt-5 sm:pb-4 flex items-center justify-between gap-3 rounded-none sm:rounded-t-3xl min-w-0">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="game-setup-title"
                  className="text-lg sm:text-xl font-black text-[var(--ink-dark)] tracking-tight"
                >
                  {titleText}
                </h2>
                {isOnlineVariant && <OnlineRatedBadge isUnrated={isOnlineUnrated} />}
              </div>
              <p
                role="status"
                aria-live="polite"
                className="text-xs font-bold text-[var(--ink-muted)] truncate mt-0.5"
              >
                {summaryLine}
              </p>
            </div>

            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close setup screen and return to modes"
              title="Close (Esc)"
              className={`clay-stepper flex items-center justify-center shrink-0 ${FOCUS_RING}`}
            >
              <X className="w-5 h-5" />
            </button>
          </header>

          {/* Scrollable Body (internal scroll on <640px modal only; natural page scroll on >=640px) */}
          <div
            data-testid="setup-scroll-body"
            className="flex-1 min-h-0 max-sm:overflow-y-auto max-sm:overflow-x-hidden max-sm:overscroll-contain sm:overflow-visible sm:overscroll-auto px-3.5 py-4 sm:px-6 sm:py-5 space-y-4 min-w-0"
          >
            {/* Quick Preset Range Slider (single range selector + scale stops) */}
            <div className="clay-raised p-3.5 sm:p-4 space-y-3 min-w-0">
              <div className="flex items-center justify-between gap-2 flex-wrap min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <label
                    htmlFor={presetSliderId}
                    className="text-xs font-bold tracking-wide text-[var(--ink-warm-accent)] flex items-center gap-1.5"
                  >
                    <Sparkles className="w-4 h-4 text-[var(--accent-brand)] shrink-0" aria-hidden="true" />
                    <span>Quick Presets</span>
                  </label>
                  <span
                    data-testid="active-preset-badge"
                    className={`camp-badge !text-[11px] !py-1 !px-2.5 inline-flex items-center gap-1 ${
                      isCustomStopActive ? "camp-badge-orange" : "camp-badge-yellow"
                    }`}
                    title={
                      isCustomStopActive
                        ? "Custom settings selected"
                        : "Active preset profile"
                    }
                  >
                    <Check aria-hidden="true" className="w-3 h-3 shrink-0" />
                    <span>{activeBadgeLabel}</span>
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleResetToDefaults}
                  className={`text-xs font-black underline underline-offset-4 text-[var(--ink-warm-accent)] hover:text-[var(--ink-dark)] min-h-[44px] sm:min-h-0 px-2 ${FOCUS_RING}`}
                >
                  Reset to defaults
                </button>
              </div>

              {presetStops.length > 1 && (
                <div className="clay-inset px-3 py-2.5 min-w-0">
                  <div className="px-4 sm:px-5">
                    <input
                      id={presetSliderId}
                      type="range"
                      min={0}
                      max={presetSliderMax}
                      step={1}
                      value={presetSliderValue}
                      aria-label="Assist preset level"
                      aria-valuemin={0}
                      aria-valuemax={presetSliderMax}
                      aria-valuenow={presetSliderValue}
                      aria-valuetext={activeBadgeLabel}
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        if (idx <= 0) {
                          setHasEditedDraft(true);
                          setManualCustomStop(true);
                          setDraftSettings(sanitizeForVariant(customSnapshot));
                          return;
                        }
                        const nextStop = presetStops[idx];
                        if (nextStop) applyPreset(nextStop.settings);
                      }}
                      className={`clay-range ${FOCUS_RING}`}
                      style={{ "--range-pct": `${presetRangePct}%` } as React.CSSProperties}
                    />
                    <div aria-hidden="true" className="relative h-9 mt-0.5 text-[11px] leading-tight">
                      {presetStops.map((stop, idx) => {
                        const isMatch = idx === presetSliderValue;
                        const fraction = presetSliderMax > 0 ? idx / presetSliderMax : 0;
                        return (
                          <div
                            key={stop.id}
                            className="absolute top-0 -translate-x-1/2 text-center whitespace-nowrap"
                            style={{
                              left: `calc(15px + (100% - 30px) * ${fraction})`,
                            }}
                          >
                            <div
                              className={`w-0.5 h-1.5 rounded-full mx-auto mb-0.5 transition-colors ${
                                isMatch ? "bg-[var(--ink-warm-accent)]" : "bg-[var(--ink-muted)]/35"
                              }`}
                            />
                            <div
                              className={`transition-colors ${
                                isMatch ? "font-black text-[var(--ink-warm-accent)]" : "font-bold text-[var(--ink-muted)]"
                              }`}
                            >
                              {stop.label}
                            </div>
                            <div className="text-[10px] font-medium text-[var(--ink-label)]">
                              {stop.subtitle}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {(userPresets.length > 0 || !isOnlineVariant) && (
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  {userPresets.map((preset) => {
                    const selected = activePresetId === preset.id;
                    return (
                      <div
                        key={preset.id}
                        className={`clay-chip inline-flex items-center text-xs min-w-0 max-w-full ${
                          selected ? "clay-chip-selected" : "font-bold"
                        }`}
                      >
                        <button
                          type="button"
                          aria-pressed={selected}
                          onClick={() => applyPreset(preset.settings)}
                          className={`min-h-[44px] pl-3.5 pr-1.5 truncate max-w-[140px] inline-flex items-center gap-1.5 text-inherit ${FOCUS_RING}`}
                        >
                          {selected && <Check aria-hidden="true" className="w-3.5 h-3.5 shrink-0" />}
                          <span className="truncate">★ {preset.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeletePreset(preset.id)}
                          aria-label={`Delete saved preset ${preset.name}`}
                          className={`min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--ink-error)] hover:text-[var(--ink-dark)] shrink-0 ${FOCUS_RING}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}

                  {!isOnlineVariant && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSavePreset((prev) => !prev);
                        setPresetFeedback(null);
                      }}
                      className={`clay-chip-quiet min-h-[44px] px-3.5 text-xs font-bold inline-flex items-center gap-1.5 ${FOCUS_RING}`}
                    >
                      <Bookmark className="w-3.5 h-3.5 shrink-0" />
                      <span>Save as named preset</span>
                    </button>
                  )}
                </div>
              )}

              {showSavePreset && !isOnlineVariant && (
                <form
                  onSubmit={handleSavePresetSubmit}
                  className="flex flex-col sm:flex-row gap-2.5 pt-1 min-w-0"
                >
                  <input
                    type="text"
                    maxLength={28}
                    value={presetName}
                    onChange={(e) => {
                      setPresetName(e.target.value);
                      if (presetFeedback) setPresetFeedback(null);
                    }}
                    placeholder="Name this preset (e.g. Weekend)"
                    aria-label="Custom preset name"
                    className={`clay-inset min-h-[44px] flex-1 min-w-0 px-3.5 text-sm font-bold ${FOCUS_RING}`}
                  />
                  <button
                    type="submit"
                    className={`camp-btn camp-btn-yellow min-h-[44px] px-4 text-xs font-black flex items-center justify-center gap-1.5 shrink-0 ${FOCUS_RING}`}
                  >
                    <Check className="w-4 h-4" /> Save Preset
                  </button>
                </form>
              )}

              {presetFeedback && (
                <p
                  role="status"
                  className={`text-xs font-black ${
                    presetFeedback.type === "err" ? "text-[var(--ink-error)]" : "text-[var(--ink-success)]"
                  }`}
                >
                  {presetFeedback.text}
                </p>
              )}
            </div>

            {/* Accordion 1: Game (open by default) */}
            <AccordionSection
              title="Game"
              icon={<Gamepad2 className="w-4 h-4 text-[var(--accent-brand)]" />}
              isOpen={openGame}
              onToggle={() => setOpenGame((prev) => !prev)}
            >
              {variant === "bot" && (
                <div className="space-y-4 min-w-0">
                  <div className="min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <label htmlFor={botSliderId} className="text-sm font-black text-[var(--ink-dark)]">
                        Bot Strength
                      </label>
                      <span className="clay-inset px-2.5 py-0.5 text-xs font-black text-[var(--ink-warm-accent)] tabular-nums">
                        {DIFFICULTY_CONFIGS[difficulty].label} ·{" "}
                        {DIFFICULTY_CONFIGS[difficulty].uciElo !== undefined
                          ? `~${DIFFICULTY_CONFIGS[difficulty].uciElo} Elo`
                          : `Skill ${DIFFICULTY_CONFIGS[difficulty].skillLevel}`}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-[var(--ink-muted)] mb-2 mt-0.5">
                      Slide or tap a tier on the strength meter.
                    </p>
                    <div className="hearth-setup-dial clay-inset px-3.5 pt-2 pb-2.5 space-y-2 min-w-0">
                      <input
                        id={botSliderId}
                        type="range"
                        min={0}
                        max={BOT_DIFFICULTIES.length - 1}
                        step={1}
                        value={botIndex}
                        aria-label="Bot strength level"
                        aria-valuemin={0}
                        aria-valuemax={BOT_DIFFICULTIES.length - 1}
                        aria-valuenow={botIndex}
                        aria-valuetext={
                          DIFFICULTY_CONFIGS[difficulty].uciElo !== undefined
                            ? `${DIFFICULTY_CONFIGS[difficulty].label} (~${DIFFICULTY_CONFIGS[difficulty].uciElo} Elo)`
                            : `${DIFFICULTY_CONFIGS[difficulty].label} (Skill ${DIFFICULTY_CONFIGS[difficulty].skillLevel})`
                        }
                        onChange={(e) => {
                          const nextId = BOT_DIFFICULTIES[Number(e.target.value)];
                          if (nextId) setDifficulty(nextId);
                        }}
                        className={`clay-range ${FOCUS_RING}`}
                        style={{ "--range-pct": `${botRangePct}%` } as React.CSSProperties}
                      />
                      <div
                        role="group"
                        aria-label="Bot Difficulty"
                        className="grid grid-cols-[repeat(5,minmax(0,1fr))] gap-1.5 items-end pt-1 min-w-0"
                      >
                        {BOT_DIFFICULTIES.map((id, idx) => {
                          const selected = difficulty === id;
                          const filled = idx <= botIndex;
                          const barHeights = ["h-2.5", "h-3.5", "h-4.5", "h-5.5", "h-7"];
                          return (
                            <button
                              key={id}
                              type="button"
                              aria-label={DIFFICULTY_CONFIGS[id].label}
                              aria-pressed={selected}
                              onClick={() => setDifficulty(id)}
                              className={`min-h-[44px] min-w-0 flex flex-col items-center justify-end gap-1 rounded-xl px-1 py-1 transition-colors ${
                                selected ? "bg-[var(--ink-gold)]/75" : "hover:bg-[var(--surface-canvas-top)]/60"
                              } ${FOCUS_RING}`}
                            >
                              <span
                                aria-hidden="true"
                                data-active={filled ? "true" : "false"}
                                className={`clay-meter-bar w-full rounded-md ${barHeights[idx] ?? "h-4"}`}
                              />
                              <span
                                className={`text-[10px] sm:text-[11px] leading-none truncate max-w-full ${
                                  selected ? "font-black text-[var(--ink-sub)]" : "font-bold text-[var(--ink-muted)]"
                                }`}
                              >
                                {DIFFICULTY_CONFIGS[id].label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="text-sm font-black text-[var(--ink-dark)]">Your Side</div>
                    <p className="text-xs font-medium text-[var(--ink-muted)] mb-2.5 mt-0.5">
                      White moves first; Black lets the bot make the opening move.
                    </p>
                    <SlidingSelector
                      variant="chips"
                      ariaLabel="Your color"
                      value={playerColor}
                      onChange={setPlayerColor}
                      className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2.5 min-w-0"
                      options={(["white", "black"] as const).map((color) => ({
                        value: color,
                        indicatorTone: color === "black" ? "dark" : "default",
                        className: `clay-chip min-h-[44px] min-w-0 px-3 text-xs font-bold flex items-center justify-center gap-1.5 ${FOCUS_RING}`,
                        activeClassName:
                          color === "black" ? "clay-chip-dark-selected" : "clay-chip-selected",
                        label: <span>{color === "white" ? "♙ White" : "♟ Black"}</span>,
                      }))}
                    />
                  </div>
                </div>
              )}

              {variant === "local" && (
                <div className="space-y-4 min-w-0">
                  <div className="grid grid-cols-1 sm:grid-cols-[repeat(2,minmax(0,1fr))] gap-3 min-w-0">
                    <div className="min-w-0">
                      <label
                        htmlFor="local-player-one"
                        className="block text-sm font-black text-[var(--ink-dark)]"
                      >
                        Player 1 Name
                      </label>
                      <p className="text-xs font-medium text-[var(--ink-muted)] mb-1.5 mt-0.5">
                        Shown on the bottom side of the board.
                      </p>
                      <input
                        id="local-player-one"
                        type="text"
                        maxLength={24}
                        value={playerOne}
                        onChange={(e) => setPlayerOne(e.target.value)}
                        className={`clay-inset min-h-[44px] w-full min-w-0 px-3.5 text-sm font-bold ${FOCUS_RING}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <label
                        htmlFor="local-player-two"
                        className="block text-sm font-black text-[var(--ink-dark)]"
                      >
                        Player 2 Name
                      </label>
                      <p className="text-xs font-medium text-[var(--ink-muted)] mb-1.5 mt-0.5">
                        Shown across the top of the board.
                      </p>
                      <input
                        id="local-player-two"
                        type="text"
                        maxLength={24}
                        value={playerTwo}
                        onChange={(e) => setPlayerTwo(e.target.value)}
                        className={`clay-inset min-h-[44px] w-full min-w-0 px-3.5 text-sm font-bold ${FOCUS_RING}`}
                      />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="text-sm font-black text-[var(--ink-dark)]">Player 1 Side</div>
                    <p className="text-xs font-medium text-[var(--ink-muted)] mb-2.5 mt-0.5">
                      Choose which pieces sit closest to Player 1.
                    </p>
                    <SlidingSelector
                      variant="chips"
                      ariaLabel="Player 1 color"
                      value={playerColor}
                      onChange={setPlayerColor}
                      className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-2.5 min-w-0"
                      options={(["white", "black"] as const).map((color) => ({
                        value: color,
                        indicatorTone: color === "black" ? "dark" : "default",
                        className: `clay-chip min-h-[44px] min-w-0 px-3 text-xs font-bold flex items-center justify-center gap-1.5 ${FOCUS_RING}`,
                        activeClassName:
                          color === "black" ? "clay-chip-dark-selected" : "clay-chip-selected",
                        label: <span>{color === "white" ? "♙ White" : "♟ Black"}</span>,
                      }))}
                    />
                  </div>
                </div>
              )}

              {variant === "online" && (
                <div className="clay-raised-sm p-3.5 text-xs font-bold text-[var(--ink-dark)] flex items-center gap-2.5 min-w-0">
                  <ShieldCheck className="w-4 h-4 text-[var(--accent-emerald)] shrink-0" />
                  <span>
                    Shared rules apply identically to both players. Enabling hints or takeback marks the duel Unrated.
                  </span>
                </div>
              )}
            </AccordionSection>

            {/* Accordion 2: Help (open by default) */}
            <AccordionSection
              title="Help"
              icon={<HelpCircle className="w-4 h-4 text-[var(--accent-brand)]" />}
              isOpen={openHelp}
              onToggle={() => setOpenHelp((prev) => !prev)}
            >
              <HelpRulesSection
                variant={variant}
                hints={draftSettings.hints}
                undo={draftSettings.undo}
                hintReveal={draftSettings.hintReveal}
                onHintsChange={(hints) => updateDraft((prev) => ({ ...prev, hints }))}
                onUndoChange={(undo) => updateDraft((prev) => ({ ...prev, undo }))}
                onHintRevealChange={(hintReveal) =>
                  updateDraft((prev) => ({ ...prev, hintReveal }))
                }
              />
            </AccordionSection>

            {/* Accordion 3: Visual Assists (hidden on online variant, collapsed by default) */}
            {!isOnlineVariant && (
              <AccordionSection
                title="Assists"
                icon={<SlidersHorizontal className="w-4 h-4 text-[var(--accent-brand)]" />}
                isOpen={openAssists}
                onToggle={() => setOpenAssists((prev) => !prev)}
              >
                <AssistsRulesSection
                  variant={variant}
                  settings={draftSettings}
                  onChange={(patch) => updateDraft((prev) => ({ ...prev, ...patch }))}
                />
              </AccordionSection>
            )}
          </div>

          {/* Sticky Bottom Action Bar (full-width stacked mobile, two-up on desktop) */}
          <footer className="clay-bar-surface shrink-0 sticky bottom-0 z-10 px-4 pt-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-4 flex flex-col sm:flex-row gap-2.5 rounded-none sm:rounded-b-3xl min-w-0">
            <button
              type="button"
              onClick={() => startPayload(false)}
              className={`camp-btn camp-btn-white min-h-[44px] w-full min-w-0 sm:flex-1 !py-3 !px-4 !text-xs sm:!text-sm font-black flex items-center justify-center gap-2 ${FOCUS_RING}`}
            >
              <Play className="w-4 h-4 shrink-0" />
              <span className="truncate">Play (this game only)</span>
            </button>
            <button
              type="button"
              onClick={() => startPayload(true)}
              className={`camp-btn camp-btn-yellow min-h-[44px] w-full min-w-0 sm:flex-1 !py-3 !px-4 !text-xs sm:!text-sm font-black flex items-center justify-center gap-2 ${FOCUS_RING}`}
            >
              <Save className="w-4 h-4 shrink-0" />
              <span className="truncate">Save as default &amp; play</span>
            </button>
          </footer>
        </div>
      </div>
    </>
  );
}
