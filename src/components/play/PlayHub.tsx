"use client";

import { ThemeCardScenery } from "@/components/themes/forms/ThemeCard";
import { useEffect, useEffectEvent, useId, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import {
  ArrowRight,
  Bookmark,
  ChevronDown,
  Loader2,
  Lock,
} from "lucide-react";
import { type BotDifficultyId } from "@/components/chess/bot-helpers";
import {
  AssistsRulesSection,
  HelpRulesSection,
  OnlineRatedBadge,
} from "@/components/chess/GameRulesSections";
import {
  ONLINE_TIME_CONTROLS,
  OnlineMatchConfigFields,
  resolveOnlineTimeControlPayload,
} from "@/components/chess/OnlineMatchConfigFields";
import type { RoomRulesPreviewData } from "@/components/chess/MatchRulesPreview";
import type { OnlineRoomState } from "@/components/chess/OnlineChessGame";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useSlidingIndicator } from "@/components/ui/SlidingSelector";
import { useToast } from "@/components/ui/toast";
import {
  cloneSettings,
  DEFAULT_GAME_SETTINGS,
  type GameSettings,
  type SavedPreset,
} from "@/lib/game-settings";
import { http } from "@/lib/http";
import { openPlaySetup } from "@/lib/play-setup";
import { nextModeIndex, writeLastUsedMode } from "@/lib/modes";
import {
  DEFAULT_ONLINE_RULES,
  isRoomUnrated,
  type OnlineMatchRules,
} from "@/lib/online-room-rules";
import {
  PLAY_MODES,
  readHubInitialModeFromBrowser,
  type PlayHubStartPayload,
  type PlayModeConfig,
} from "@/lib/play-hub";
import { AssistPresetSlider } from "./AssistPresetSlider";
import { PlayHubPreview } from "./PlayHubPreview";
import { usePanelSwap } from "./usePanelSwap";
import "./play-hub.css";

const MatchRulesPreview = dynamic(() => import("@/components/chess/MatchRulesPreview"), {
  ssr: false,
  loading: () => (
    <div className="play-well text-center text-xs font-bold text-[var(--ph-muted)]">
      Loading room rules…
    </div>
  ),
});

const loadPuzzlePanel = () => import("@/components/puzzles/PuzzlePanel").then((mod) => mod.PuzzlePanel);
const PuzzlePanel = dynamic(
  loadPuzzlePanel,
  {
    ssr: false,
    loading: () => (
      <div className="play-well min-h-[420px] items-center justify-center text-sm font-bold text-[var(--ph-muted)]">
        Setting up the puzzles
      </div>
    ),
  },
);

export interface PlayHubProps {
  modes?: readonly PlayModeConfig[];
  initialModeParam?: string | null;
  session: {
    user: {
      id: string;
      name: string;
      email: string;
      rating?: number;
    };
  } | null;
  isSessionPending: boolean;
  savedSettings: GameSettings;
  userPresets: SavedPreset[];
  onSavePreset: (
    name: string,
    draft: GameSettings,
  ) => { ok: boolean; error?: string; savedName?: string };
  onDeletePreset: (id: string) => void;
  onStartOffline: (payload: PlayHubStartPayload) => void;
  onRoomReady: (
    room: OnlineRoomState,
    role: "host" | "guest",
    color: "white" | "black",
  ) => void;
  onPrefetchBoard?: (mode: "bot" | "local") => void;
}

export function PlayHub({
  modes = PLAY_MODES,
  initialModeParam = null,
  session,
  isSessionPending,
  savedSettings,
  userPresets,
  onSavePreset,
  onDeletePreset,
  onStartOffline,
  onRoomReady,
  onPrefetchBoard,
}: PlayHubProps) {
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string>(() =>
    readHubInitialModeFromBrowser(initialModeParam, modes),
  );
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  // Offline shared settings draft (autosaved to localStorage on Start)
  const [draft, setDraft] = useState<GameSettings>(() => cloneSettings(savedSettings));
  const [hasEdited, setHasEdited] = useState(false);
  const [prevSaved, setPrevSaved] = useState(savedSettings);
  if (savedSettings !== prevSaved) {
    setPrevSaved(savedSettings);
    if (!hasEdited) {
      setDraft(cloneSettings(savedSettings));
    }
  }

  const [difficulty, setDifficulty] = useState<BotDifficultyId>("medium");
  const [playerColor, setPlayerColor] = useState<"white" | "black">("white");
  const [playerOne, setPlayerOne] = useState(session?.user?.name || "Player 1");
  const [playerTwo, setPlayerTwo] = useState("Player 2");
  const [assistsOpen, setAssistsOpen] = useState(false);
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [presetName, setPresetName] = useState("");
  /** Bumped by Reset, so the slider forgets its Custom position too. */
  const [resetCount, setResetCount] = useState(0);
  const [presetFeedback, setPresetFeedback] = useState<string | null>(null);

  // Online state
  const [onlineTab, setOnlineTab] = useState<"create" | "join">("create");
  const [selectedTimeControl, setSelectedTimeControl] = useState(3);
  const [customMinutes, setCustomMinutes] = useState(15);
  const [customIncrement, setCustomIncrement] = useState(0);
  const [hostColor, setHostColor] = useState<"white" | "black" | "random">("white");
  const [onlineRules, setOnlineRules] = useState<OnlineMatchRules>(DEFAULT_ONLINE_RULES);
  const [joinCode, setJoinCode] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [joinPreview, setJoinPreview] = useState<RoomRulesPreviewData | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);

  const assistsContentId = useId();

  const activeIndex = Math.max(
    0,
    modes.findIndex((m) => m.id === selectedId),
  );
  const activeMode = modes[activeIndex] ?? modes[0];
  const { reduceMotion } = useReduceMotionPreference();
  const { surfaceRef, bodyRef, ghostRef, capture } = usePanelSwap(activeMode?.id);
  const { containerRef: tabsRef, indicatorRef } = useSlidingIndicator({
    activeValue: activeMode?.id ?? null,
    depsKey: modes.map((m) => m.id).join("|"),
    reduceMotion,
  });

  /** Panels travel the way the tab highlight does: down the rail, or across on a phone. */
  const showMode = (id: string) => {
    const next = modes.findIndex((m) => m.id === id);
    if (id === activeMode?.id || next < 0) return;
    const step = next > activeIndex ? 1 : -1;
    const isRail = window.matchMedia("(min-width: 768px)").matches;
    capture(isRail ? { x: 0, y: step } : { x: step, y: 0 });
    setSelectedId(id);
  };
  const showModeEvent = useEffectEvent(showMode);

  useEffect(() => openPlaySetup(), []);

  // Sync tab selection from URL hashchanges
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.replace(/^#/, "").trim().toLowerCase();
      if (!h) return;
      const match = modes.find((m) => m.hash === h || m.id === h);
      if (match) {
        showModeEvent(match.id);
        writeLastUsedMode(match.id);
      }
    };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [modes]);

  // Prefetch offline board chunk while user configures
  useEffect(() => {
    if (activeMode?.id === "bot" || activeMode?.id === "local") {
      onPrefetchBoard?.(activeMode.id);
    }
  }, [activeMode?.id, onPrefetchBoard]);

  const selectMode = (id: string, focusTab = false) => {
    showMode(id);
    setOnlineError(null);
    writeLastUsedMode(id);
    const target = modes.find((m) => m.id === id);
    if (target && typeof window !== "undefined") {
      // `?mode=` would win over the hash on a reload, so it goes.
      const url = new URL(window.location.href);
      url.searchParams.delete("mode");
      url.hash = target.hash;
      window.history.replaceState(null, "", url);
    }
    if (focusTab) {
      const idx = modes.findIndex((m) => m.id === id);
      if (idx >= 0) tabRefs.current[idx]?.focus();
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const nextIdx = nextModeIndex(idx, e.key, modes.length);
    if (nextIdx === null) return;
    e.preventDefault();
    const target = modes[nextIdx];
    if (target) selectMode(target.id, true);
  };

  const updateDraft = (updater: (prev: GameSettings) => GameSettings) => {
    setHasEdited(true);
    setDraft((prev) => updater(prev));
  };

  const handleStartOffline = () => {
    if (!activeMode || (activeMode.id !== "bot" && activeMode.id !== "local")) return;
    onStartOffline({
      mode: activeMode.id,
      settings: cloneSettings(draft),
      difficulty,
      playerColor,
      playerOne: playerOne.trim() || "Player 1",
      playerTwo: playerTwo.trim() || "Player 2",
    });
  };

  const handleCreateRoom = async () => {
    if (!session) return;
    setIsCreating(true);
    setOnlineError(null);
    const tc = resolveOnlineTimeControlPayload(
      selectedTimeControl,
      customMinutes,
      customIncrement,
    );
    if (!tc.ok) {
      setOnlineError(tc.error);
      setIsCreating(false);
      return;
    }
    try {
      const { data } = await http.post<{ room: OnlineRoomState }>("/api/rooms", {
        timeControl: tc.totalSec,
        increment: tc.incSec,
        hostColor,
        rules: onlineRules,
      });
      toast.success("Private room created!");
      onRoomReady(data.room, "host", hostColor === "random" ? "white" : hostColor);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg = axiosErr.response?.data?.error ?? "Failed to create room.";
      setOnlineError(msg);
      toast.error("Could not create room", { description: msg });
    } finally {
      setIsCreating(false);
    }
  };

  const handleLookupRoom = async () => {
    if (!session) return;
    const clean = joinCode.trim().toUpperCase();
    if (clean.length !== 6) {
      setOnlineError("Enter a 6-character room code.");
      return;
    }
    setIsLookingUp(true);
    setOnlineError(null);
    try {
      const { data } = await http.get<{
        viewerRole?: string;
        preview?: RoomRulesPreviewData;
      }>(`/api/rooms/${clean}/preview`);
      if (data.viewerRole === "host" || data.viewerRole === "guest") {
        const res = await http.get<{
          room: OnlineRoomState;
          myRole: "host" | "guest";
          myColor: "white" | "black";
        }>(`/api/rooms/${clean}`);
        onRoomReady(res.data.room, res.data.myRole, res.data.myColor);
        return;
      }
      setJoinPreview(data.preview ?? null);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg = axiosErr.response?.data?.error ?? "Room not found.";
      setOnlineError(msg);
      toast.error("Could not find room", { description: msg });
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleConfirmJoin = async () => {
    if (!session || !joinPreview) return;
    setIsJoining(true);
    setOnlineError(null);
    try {
      const { data } = await http.post<{
        room: OnlineRoomState;
        myRole: "host" | "guest";
        myColor: "white" | "black";
      }>(`/api/rooms/${joinPreview.code}/join`);
      toast.success("Joined private room!");
      onRoomReady(data.room, data.myRole, data.myColor);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg = axiosErr.response?.data?.error ?? "Could not join room.";
      setOnlineError(msg);
      toast.error("Could not join room", { description: msg });
    } finally {
      setIsJoining(false);
    }
  };

  if (!activeMode) return null;

  const isPuzzles = activeMode.id === "puzzles";
  const isOnlineBlocked = activeMode.requiresAuth && !isSessionPending && !session;
  const tcPreset = ONLINE_TIME_CONTROLS[selectedTimeControl];
  const isCustomTc = selectedTimeControl === ONLINE_TIME_CONTROLS.length - 1;
  const previewTcSec = isCustomTc ? customMinutes * 60 : (tcPreset?.totalSec ?? 300);
  const previewIncSec = isCustomTc ? customIncrement : (tcPreset?.incSec ?? 0);
  const isOnlineUnrated = isRoomUnrated({ ...onlineRules, timeControl: previewTcSec });

  return (
    <div className="play-hub-shell">
      <header className="mb-5">
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ph-ink)]">
          Play Chess
        </h1>
        <p className="text-sm text-[var(--ph-muted)] mt-1 font-medium">
          Choose a mode, dial in your rules, and launch directly onto the board.
        </p>
      </header>

      <div className="play-hub-layout">
        {/* Vertical mode tabs on desktop; two by two on mobile */}
        <div
          ref={(node) => {
            tabsRef.current = node;
          }}
          role="tablist"
          aria-label="Play modes"
          data-variant="play"
          data-slide-positioned="false"
          data-slide-ready="false"
          data-reduce-motion={reduceMotion ? "true" : "false"}
          className="play-hub-tabs sliding-selector"
        >
          <span ref={indicatorRef} aria-hidden="true" data-active="false" className="sliding-indicator" />
          {modes.map((mode, idx) => {
            const isSelected = mode.id === activeMode.id;
            return (
              <button
                key={mode.id}
                ref={(el) => {
                  tabRefs.current[idx] = el;
                }}
                id={`play-tab-${mode.id}`}
                type="button"
                role="tab"
                aria-selected={isSelected}
                aria-controls={`play-panel-${mode.id}`}
                tabIndex={isSelected ? 0 : -1}
                data-slide-item="true"
                data-slide-active={isSelected ? "true" : "false"}
                onPointerEnter={mode.id === "puzzles" ? () => void loadPuzzlePanel() : undefined}
                onClick={() => selectMode(mode.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className="play-tab-btn"
              >
                <span className="play-tab-num">{String(idx + 1).padStart(2, "0")}</span>
                <span>{mode.title}</span>
              </button>
            );
          })}
        </div>

        {/* Single raised clay console on the right */}
        <div className="play-console-frame">
          <ThemeCardScenery size="console">
            <div
              ref={surfaceRef}
              id={`play-panel-${activeMode.id}`}
              role="tabpanel"
              aria-labelledby={`play-tab-${activeMode.id}`}
              className="play-console play-console-enter"
            >
              <div ref={ghostRef} aria-hidden="true" inert className="play-console-ghost" />
              <div key={activeMode.id} ref={bodyRef} className="play-console-body">
              {isPuzzles ? (
                <PuzzlePanel />
              ) : (
                <PlayHubPreview
                mode={activeMode.id}
                difficulty={difficulty}
                onSelectDifficulty={setDifficulty}
                playerColor={activeMode.id === "online" ? hostColor : playerColor}
                settings={draft}
                faceToFace={Boolean(draft.faceToFace)}
                timeControlSec={previewTcSec}
                incrementSec={previewIncSec}
                onlineTab={onlineTab}
                joinCode={joinCode}
                isOnlineUnrated={isOnlineUnrated}
                />
              )}

            {/* Bot & Local: Assists preset slider inset well */}
            {(activeMode.id === "bot" || activeMode.id === "local") && (
              <div className="play-well">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="play-well-title">Assists</span>
                  <button
                    type="button"
                    onClick={() => {
                      setHasEdited(true);
                      setDraft(cloneSettings(DEFAULT_GAME_SETTINGS));
                      setDifficulty("medium");
                      setPlayerColor("white");
                      setResetCount((n) => n + 1);
                    }}
                    className="text-xs font-bold underline underline-offset-4 text-[var(--ph-muted)] hover:text-[var(--ph-ink)] cursor-pointer"
                  >
                    Reset
                  </button>
                </div>
                <AssistPresetSlider
                  key={resetCount}
                  settings={draft}
                  userPresets={userPresets}
                  onApply={(next) =>
                    updateDraft((prev) => ({
                      ...(prev.faceToFace ? { faceToFace: prev.faceToFace } : {}),
                      ...cloneSettings(next),
                    }))
                  }
                  onDeletePreset={onDeletePreset}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowSavePreset((p) => !p);
                      setPresetFeedback(null);
                    }}
                    className="play-seg-btn !flex-row gap-1.5"
                  >
                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Save preset</span>
                  </button>
                </div>
                {showSavePreset && (
                  <div className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={28}
                      value={presetName}
                      onChange={(e) => setPresetName(e.target.value)}
                      placeholder="Preset name"
                      aria-label="Custom preset name"
                      className="clay-inset min-h-[44px] flex-1 px-3 text-sm font-bold text-[var(--ph-ink)]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const res = onSavePreset(presetName, draft);
                        setPresetFeedback(res.ok ? `Saved "${res.savedName}".` : (res.error ?? "Failed."));
                        if (res.ok) {
                          setPresetName("");
                          setShowSavePreset(false);
                        }
                      }}
                      className="play-seg-btn"
                    >
                      Save
                    </button>
                  </div>
                )}
                {presetFeedback && (
                  <p role="status" className="text-xs font-bold text-[var(--ph-muted)]">
                    {presetFeedback}
                  </p>
                )}
              </div>
            )}

            {/* Core Options Inset Well */}
            {activeMode.id === "bot" && (
              <div className="play-well">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <span className="play-well-title">Your Side</span>
                  <div className="grid grid-cols-2 gap-2 sm:w-auto w-full">
                    {(["white", "black"] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        aria-pressed={playerColor === side}
                        onClick={() => setPlayerColor(side)}
                        className="play-seg-btn sm:min-w-[110px]"
                      >
                        {side === "white" ? "White" : "Black"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeMode.id === "local" && (
              <div className="play-well">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-1">
                  <label className="space-y-1 text-xs font-bold text-[var(--ph-muted)]">
                    <span>Player 1 (White)</span>
                    <input
                      type="text"
                      maxLength={24}
                      value={playerOne}
                      onChange={(e) => setPlayerOne(e.target.value)}
                      className="clay-inset min-h-[44px] w-full px-3 text-sm font-bold text-[var(--ph-ink)]"
                    />
                  </label>
                  <label className="space-y-1 text-xs font-bold text-[var(--ph-muted)]">
                    <span>Player 2 (Black)</span>
                    <input
                      type="text"
                      maxLength={24}
                      value={playerTwo}
                      onChange={(e) => setPlayerTwo(e.target.value)}
                      className="clay-inset min-h-[44px] w-full px-3 text-sm font-bold text-[var(--ph-ink)]"
                    />
                  </label>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <span className="play-well-title">Starting Side</span>
                  <div className="grid grid-cols-2 gap-2 sm:w-auto w-full">
                    {(["white", "black"] as const).map((side) => (
                      <button
                        key={side}
                        type="button"
                        aria-pressed={playerColor === side}
                        onClick={() => setPlayerColor(side)}
                        className="play-seg-btn sm:min-w-[110px]"
                      >
                        {side === "white" ? "White" : "Black"}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 pt-2">
                  <span className="play-well-title">Rotate top strip 180°</span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(draft.faceToFace)}
                    data-checked={draft.faceToFace ? "true" : "false"}
                    onClick={() =>
                      updateDraft((prev) => ({ ...prev, faceToFace: !prev.faceToFace }))
                    }
                    className="clay-toggle-track"
                  >
                    <span className="clay-toggle-knob" />
                  </button>
                </div>
              </div>
            )}

            {activeMode.id === "online" && (
              <div className="play-well">
                {isOnlineBlocked ? (
                  <div className="space-y-3 text-center sm:text-left">
                    <p className="text-sm font-black text-[var(--ph-ink)] inline-flex items-center gap-2">
                      <Lock className="w-4 h-4 text-[var(--ph-accent)]" aria-hidden="true" />
                      <span>Sign in required for online duels</span>
                    </p>
                    <p className="text-xs font-medium text-[var(--ph-muted)]">
                      Private room codes, live clocks, and rematch offers require an account.
                    </p>
                    <div className="flex flex-wrap gap-2.5 justify-center sm:justify-start">
                      <Link
                        href="/sign-in?next=%2Fplay%3Fmode%3Dfriend"
                        className="play-start-btn"
                      >
                        <span>Sign in to play online</span>
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </Link>
                      <Link
                        href="/sign-up?next=%2Fplay%3Fmode%3Dfriend"
                        className="play-seg-btn !px-4"
                      >
                        Create account
                      </Link>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          aria-pressed={onlineTab === "create"}
                          onClick={() => {
                            setOnlineTab("create");
                            setJoinPreview(null);
                            setOnlineError(null);
                          }}
                          className="play-seg-btn"
                        >
                          Create room
                        </button>
                        <button
                          type="button"
                          aria-pressed={onlineTab === "join"}
                          onClick={() => {
                            setOnlineTab("join");
                            setOnlineError(null);
                          }}
                          className="play-seg-btn"
                        >
                          Join by code
                        </button>
                      </div>
                      {onlineTab === "create" && (
                        <OnlineRatedBadge isUnrated={isOnlineUnrated} />
                      )}
                    </div>

                    <div key={joinPreview ? "preview" : onlineTab} className="play-well-enter">
                    {onlineTab === "create" ? (
                      <OnlineMatchConfigFields
                        selectedTimeControl={selectedTimeControl}
                        onSelectTimeControl={setSelectedTimeControl}
                        customMinutes={customMinutes}
                        onCustomMinutesChange={setCustomMinutes}
                        customIncrement={customIncrement}
                        onCustomIncrementChange={setCustomIncrement}
                        hostColor={hostColor}
                        onHostColorChange={setHostColor}
                        rules={onlineRules}
                        onRulesChange={setOnlineRules}
                      />
                    ) : joinPreview ? (
                      <MatchRulesPreview
                        preview={joinPreview}
                        authenticated={Boolean(session?.user?.id)}
                        isJoining={isJoining}
                        error={onlineError}
                        onJoinWithRules={() => void handleConfirmJoin()}
                        onBack={() => setJoinPreview(null)}
                      />
                    ) : (
                      <div className="flex flex-col sm:flex-row gap-2.5">
                        <input
                          type="text"
                          maxLength={6}
                          value={joinCode}
                          onChange={(e) => {
                            setJoinCode(e.target.value.toUpperCase());
                            if (onlineError) setOnlineError(null);
                          }}
                          placeholder="6-char code (e.g. NX4C9K)"
                          aria-label="Room code"
                          className="clay-inset min-h-[44px] flex-1 px-3.5 text-sm font-mono font-bold uppercase tracking-widest text-[var(--ph-ink)]"
                        />
                      </div>
                    )}
                    </div>

                    {onlineError && (
                      <p role="alert" className="text-xs font-bold text-[var(--ink-error)]">
                        {onlineError}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Expandable Assists & Rules well (includes Local Player 1 / Player 2 names) */}
            {(activeMode.id === "bot" || activeMode.id === "local") && (
              <div className="play-well">
                <button
                  type="button"
                  aria-expanded={assistsOpen}
                  aria-controls={assistsContentId}
                  onClick={() => setAssistsOpen((o) => !o)}
                  className="w-full min-h-[44px] flex items-center justify-between gap-2 text-left cursor-pointer"
                >
                  <span className="play-well-title">Assists &amp; Rules</span>
                  <ChevronDown
                    className={`w-4 h-4 text-[var(--ph-muted)] transition-transform ${
                      assistsOpen ? "rotate-180" : "rotate-0"
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {assistsOpen && (
                  <div id={assistsContentId} className="space-y-4 pt-2 unfold">
                    <AssistsRulesSection
                      variant={activeMode.id === "bot" ? "bot" : "local"}
                      settings={draft}
                      onChange={(patch) => updateDraft((prev) => ({ ...prev, ...patch }))}
                    />
                    <HelpRulesSection
                      variant={activeMode.id === "bot" ? "bot" : "local"}
                      hints={draft.hints}
                      undo={draft.undo}
                      hintReveal={draft.hintReveal}
                      onHintsChange={(hints) => updateDraft((prev) => ({ ...prev, hints }))}
                      onUndoChange={(undo) => updateDraft((prev) => ({ ...prev, undo }))}
                      onHintRevealChange={(hintReveal) =>
                        updateDraft((prev) => ({ ...prev, hintReveal }))
                      }
                    />
                  </div>
                )}
              </div>
            )}

            {/* Primary Launch Bar (autosaves rules on Start; no second form!) */}
            {!isPuzzles && !isOnlineBlocked && !(activeMode.id === "online" && joinPreview) && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                <p className="text-xs font-medium text-[var(--ph-muted)]">
                  {activeMode.id === "online"
                    ? onlineTab === "create"
                      ? "Creates a private duel room immediately."
                      : "Previews the room rules before joining."
                    : "Rules autosave when you start."}
                </p>
                {activeMode.id === "online" ? (
                  <button
                    type="button"
                    disabled={isCreating || isLookingUp}
                    onClick={() =>
                      void (onlineTab === "create" ? handleCreateRoom() : handleLookupRoom())
                    }
                    className="play-start-btn"
                  >
                    {(isCreating || isLookingUp) && (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    )}
                    <span>
                      {onlineTab === "create" ? "Create Room" : "Look Up Room"}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStartOffline}
                    className="play-start-btn"
                  >
                    <span>
                      {activeMode.id === "bot" ? "Start Bot Match" : "Start Local Match"}
                    </span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
              </div>
            </div>
          </ThemeCardScenery>
        </div>
      </div>
    </div>
  );
}
