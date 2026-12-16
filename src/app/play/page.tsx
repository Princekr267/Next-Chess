"use client";
import { useState, useEffect, useRef, Suspense, useCallback } from "react";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import Link from "next/link";
import { GameSetupScreen, type GameSetupResult } from "@/components/chess/GameSetupScreen";
import { useGameSettings } from "@/components/chess/useGameSettings";

// ── Shared types & constants ──────────────────────────────────────────────────

/** All game modes the app supports (scalable — add "ranked" / "puzzle" etc. later). */
export type GameMode = "local" | "bot" | "friend";

const GUEST_NOTICE_DISMISSED_KEY = "next_chess_guest_notice_dismissed";

/** Mode display metadata — single source of truth for labels, icons, badges. */
const MODE_META: Record<
  GameMode,
  { label: string; shortLabel: string; icon: string; badgeClass: string }
> = {
  local: {
    label: "Local Board (Pass & Play)",
    shortLabel: "Local",
    icon: "🏠",
    badgeClass: "camp-badge-teal",
  },
  bot: {
    label: "vs Base Bot",
    shortLabel: "Bot",
    icon: "🤖",
    badgeClass: "camp-badge-orange",
  },
  friend: {
    label: "Friend Duel",
    shortLabel: "Friend",
    icon: "⚔️",
    badgeClass: "camp-badge-violet",
  },
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function resolveMode(raw: string | null): GameMode {
  if (raw === "bot" || raw === "friend" || raw === "local") return raw;
  return "local"; // default fallback
}

function isGuestNoticeDismissed(): boolean {
  try {
    return localStorage.getItem(GUEST_NOTICE_DISMISSED_KEY) === "true";
  } catch {
    return false;
  }
}

function persistGuestNoticeDismissal(): void {
  try {
    localStorage.setItem(GUEST_NOTICE_DISMISSED_KEY, "true");
  } catch {
    // Incognito / storage-full — fail silently
  }
}

import { ErrorBanner } from "@/components/ui/error-banner";
import { useToast } from "@/components/ui/toast";
import { formatInviteJoinError } from "@/lib/room-invite-error";
import type { RoomRulesPreviewData } from "@/components/chess/MatchRulesPreview";
import type { OnlineRoomState } from "@/components/chess/OnlineChessGame";
import { useRoomEntry } from "@/components/chess/useRoomEntry";
import { http } from "@/lib/http";
import { Crystal } from "@/components/festive/Crystal";
import { useFestiveState } from "@/components/festive/useFestiveState";
import { SunDropLoader } from "@/components/themes/SunTile";
import { useThemeOptional } from "@/components/themes/ThemeProvider";

const loadBotChessGame = () =>
  import("@/components/chess/BotChessGame").then((m) => m.BotChessGame);
const loadCustomChessGame = () =>
  import("@/components/CustomChessGame").then((m) => m.CustomChessGame);
const loadFriendLobby = () =>
  import("@/components/chess/FriendLobby").then((m) => m.FriendLobby);
const loadOnlineChessGame = () =>
  import("@/components/chess/OnlineChessGame").then((m) => m.OnlineChessGame);

const DynamicBotChessGame = dynamic(loadBotChessGame, {
  ssr: false,
  loading: () => (
    <div className="p-12 text-center text-amber-300 text-xs font-black uppercase tracking-wider">
      Preparing Bot Arena...
    </div>
  ),
});

const DynamicCustomChessGame = dynamic(loadCustomChessGame, {
  ssr: false,
  loading: () => (
    <div className="p-12 text-center text-amber-300 text-xs font-black uppercase tracking-wider">
      Preparing Chess Board...
    </div>
  ),
});

const DynamicFriendLobby = dynamic(loadFriendLobby, {
  ssr: false,
  loading: () => (
    <div className="p-12 text-center text-amber-300 text-xs font-black uppercase tracking-wider">
      Preparing Friend Lobby...
    </div>
  ),
});

const DynamicOnlineChessGame = dynamic(loadOnlineChessGame, {
  ssr: false,
  loading: () => (
    <div className="p-12 text-center text-amber-300 text-xs font-black uppercase tracking-wider">
      Connecting to Duel Room...
    </div>
  ),
});

const MatchRulesPreview = dynamic(() => import("@/components/chess/MatchRulesPreview"), {
  ssr: false,
  loading: () => (
    <div className="p-8 text-center text-amber-300 text-xs font-black uppercase tracking-wider">
      Loading room rules...
    </div>
  ),
});

// ── Main Play Content ────────────────────────────────────────────────────────

function PlayContent() {
  const router = useRouter();
  const toast = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);
  const { data: session, isPending } = authClient.useSession();
  const [showGuestNotice, setShowGuestNotice] = useState(false);

  const searchParams = useSearchParams();
  const mode = resolveMode(searchParams.get("mode"));
  const urlRoomCode = searchParams.get("room")?.toUpperCase() || null;
  const meta = MODE_META[mode];

  const { isMounted: winterMounted, isActive: winterOn } = useFestiveState();
  const winterActive = winterMounted && winterOn;
  const themeCtx = useThemeOptional();
  const summerActive = Boolean(themeCtx?.isMounted && themeCtx.themeId === "summer");

  // Bot & Local pre-game setup vs active board state
  const {
    settings: savedDefaultSettings,
    userPresets,
    isLoaded: settingsLoaded,
    saveDefaultSettings,
    saveCurrentAsPreset,
    deletePreset,
  } = useGameSettings();
  const [activeOfflineMatch, setActiveOfflineMatch] = useState<{
    mode: "bot" | "local";
    config: GameSetupResult;
    instanceKey: number;
  } | null>(null);

  const handleCloseSetup = useCallback(() => {
    router.push("/modes");
  }, [router]);

  const handlePrefetchBoard = useCallback(() => {
    if (mode === "bot") {
      void loadBotChessGame();
    } else if (mode === "local") {
      void loadCustomChessGame();
    }
  }, [mode]);

  const handleStartOfflineMatch = useCallback(
    (offlineMode: "bot" | "local", config: GameSetupResult, saveAsDefault: boolean) => {
      if (saveAsDefault) {
        saveDefaultSettings(config.settings);
      }
      setActiveOfflineMatch((prev) => ({
        mode: offlineMode,
        config,
        instanceKey: (prev?.instanceKey ?? 0) + 1,
      }));
    },
    [saveDefaultSettings],
  );

  // Friend mode states
  const [currentRoom, setCurrentRoom] = useState<OnlineRoomState | null>(null);
  const [currentRole, setCurrentRole] = useState<"host" | "guest" | "spectator">("host");
  const [currentColor, setCurrentColor] = useState<"white" | "black">("white");
  const [isJoiningInvite, setIsJoiningInvite] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const roomEntry = useRoomEntry({
    enabled: mode === "friend",
    roomCode: urlRoomCode,
    isSessionPending: isPending,
    userId: session?.user?.id,
    activeRoomCode: currentRoom?.code ?? null,
  });

  useEffect(() => {
    // Show notice only once session status is known, user is guest, and not dismissed before
    if (!isPending && !session && !isGuestNoticeDismissed()) {
      queueMicrotask(() => setShowGuestNotice(true));
    }
  }, [isPending, session]);

  // Sync resolved room into active room state and clear ?room= only AFTER room state is established
  useEffect(() => {
    if (roomEntry.status !== "ready" || roomEntry.data.kind !== "room") return;
    const { room, myRole, myColor } = roomEntry.data;
    queueMicrotask(() => {
      setJoinError(null);
      setCurrentRoom(room);
      setCurrentRole(myRole);
      setCurrentColor(myColor);
    });
  }, [roomEntry.status, roomEntry.data]);

  // Keep room code hidden from the browser address bar once the room is active
  useEffect(() => {
    if (mode !== "friend" || !urlRoomCode || !currentRoom || isPending || !session?.user?.id) return;
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("room")) {
        url.searchParams.delete("room");
        window.history.replaceState({}, "", url.toString());
      }
    }
  }, [mode, urlRoomCode, currentRoom, isPending, session?.user?.id]);

  const invitePreview: RoomRulesPreviewData | null =
    roomEntry.status === "ready" && roomEntry.data.kind === "preview"
      ? roomEntry.data.preview
      : null;

  async function handleConfirmInviteJoin() {
    if (!invitePreview || !session?.user?.id) return;
    setIsJoiningInvite(true);
    setJoinError(null);
    try {
      const joinRes = await http.post<{
        room: OnlineRoomState;
        myRole: "host" | "guest" | "spectator";
        myColor: "white" | "black";
      }>(`/api/rooms/${invitePreview.code}/join`, undefined, { timeoutMs: 10_000 });
      toastRef.current.success(`Joined room ${invitePreview.code}!`);
      setCurrentRoom(joinRes.data.room);
      setCurrentRole(joinRes.data.myRole);
      setCurrentColor(joinRes.data.myColor);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { error?: string } } };
      const reason = formatInviteJoinError(
        axiosErr?.response?.status,
        axiosErr?.response?.data?.error,
        invitePreview.code,
      );
      setJoinError(reason);
      toastRef.current.error("Failed to join room", { description: reason });
    } finally {
      setIsJoiningInvite(false);
    }
  }

  function handleDismissGuestNotice() {
    setShowGuestNotice(false);
    persistGuestNoticeDismissal();
  }

  // Handle room ready from FriendLobby (never expose room code in browser URL)
  function handleRoomReady(room: OnlineRoomState, role: "host" | "guest", color: "white" | "black") {
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("room")) {
        url.searchParams.delete("room");
        window.history.replaceState({}, "", url.toString());
      }
    }
    setJoinError(null);
    setCurrentRoom(room);
    setCurrentRole(role);
    setCurrentColor(color);
  }

  // Handle exit from friend match
  function handleExitFriendGame() {
    roomEntry.reset();
    setCurrentRoom(null);
    setJoinError(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState({}, "", url.toString());
    }
  }

  // Never allow a previous room (e.g. an open waiting room) to sit on top of a new ?room= target
  const activeRoom =
    urlRoomCode && currentRoom && currentRoom.code !== urlRoomCode ? null : currentRoom;

  // ── Friend Mode Handling ──────────────────────────────────────────────────
  if (mode === "friend") {
    return (
      <div className="p-3 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
        {/* Board Header */}
        <div className="flex items-center justify-between mb-5 flex-wrap gap-3 pb-3 border-b border-amber-900/20">
          <div className="flex items-center gap-2.5">
            <span
              className="w-3.5 h-3.5 rounded-full bg-purple-400"
              style={{ boxShadow: "1px 2px 5px rgba(28,18,6,0.35), inset -1px -1px 2px rgba(28,18,6,0.2), inset 1px 1px 2px rgba(255,215,140,0.4)" }}
            />
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {meta.label}
            </h1>
            <span className={`camp-badge text-[10px] hidden sm:inline-flex ${meta.badgeClass}`}>
              {meta.icon} {meta.shortLabel.toUpperCase()}
            </span>
          </div>

          {!activeRoom && (
            <Link
              href="/modes"
              className="camp-btn camp-btn-yellow text-xs py-1.5 px-3.5 font-black"
            >
              ⇄ Change Mode
            </Link>
          )}
        </div>

        {/* Loading direct link */}
        {roomEntry.status === "loading" && (
          <div className="flex flex-col items-center justify-center p-12 text-center text-amber-300">
            {summerActive ? (
              <SunDropLoader size={38} className="mb-3" />
            ) : winterActive ? (
              <Crystal seed="friend-room-loading" spin size={36} className="text-[#DCE8F0] mb-3" />
            ) : (
              <div className="w-8 h-8 border-4 border-amber-300 border-t-transparent rounded-full animate-spin motion-reduce:animate-none mb-3" />
            )}
            <p className="text-xs font-black uppercase tracking-wider">Connecting to Friend Room...</p>
          </div>
        )}

        {/* Invite link visited while signed out */}
        {!isPending && !session && urlRoomCode && (
          <div className="camp-card-canvas max-w-md mx-auto p-6 sm:p-8 text-center space-y-4">
            <span className="camp-badge camp-badge-violet">SIGN IN REQUIRED</span>
            <h2 className="text-xl sm:text-2xl font-black text-gray-950">
              Sign In to Join Duel
            </h2>
            <p className="text-xs sm:text-sm font-medium text-gray-700 leading-relaxed">
              You opened a friend duel invite. Sign in or create an account to review the room rules and join the match.
            </p>
            <div className="flex flex-col gap-2.5 pt-1">
              <Link
                href={`/sign-in?next=${encodeURIComponent(`/play?mode=friend&room=${urlRoomCode}`)}`}
                className="camp-btn camp-btn-ember min-h-[44px] w-full !py-3 text-sm font-black flex items-center justify-center"
              >
                Sign In to Join
              </Link>
              <Link
                href={`/sign-up?next=${encodeURIComponent(`/play?mode=friend&room=${urlRoomCode}`)}`}
                className="camp-btn camp-btn-white min-h-[44px] w-full !py-2.5 text-xs font-black flex items-center justify-center"
              >
                Create Account
              </Link>
            </div>
          </div>
        )}

        {/* Room Join Error Banner */}
        {roomEntry.status === "error" && !invitePreview && (
          <div className="mb-6 max-w-lg mx-auto space-y-3">
            <ErrorBanner
              title="Invite Link Failed"
              message={roomEntry.error}
              onRetry={roomEntry.retry}
              retryLabel="Retry"
            />
            <div className="text-center">
              <button
                type="button"
                onClick={handleExitFriendGame}
                className="camp-btn camp-btn-white min-h-[44px] !py-2 !px-4 text-xs font-black"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        )}

        {/* Either show the active Online Game, Pre-Join Rules Preview, or the Lobby */}
        {roomEntry.status !== "loading" && !(!isPending && !session && urlRoomCode) && (
          activeRoom ? (
            <DynamicOnlineChessGame
              key={activeRoom.code}
              roomCode={activeRoom.code}
              initialRoom={activeRoom}
              myRole={currentRole}
              myColor={currentColor}
              session={session}
              onExit={handleExitFriendGame}
            />
          ) : invitePreview ? (
            <MatchRulesPreview
              preview={invitePreview}
              authenticated={Boolean(session?.user?.id)}
              isJoining={isJoiningInvite}
              error={joinError}
              onJoinWithRules={handleConfirmInviteJoin}
              onBack={handleExitFriendGame}
            />
          ) : (
            <DynamicFriendLobby
              session={session}
              onRoomReady={handleRoomReady}
            />
          )
        )}
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
      {/* Guest Notice — persisted dismissal via localStorage */}
      {showGuestNotice && (
        <div
          className="mb-6 flex items-start justify-between gap-4 rounded-2xl bg-amber-200 p-4 text-xs sm:text-sm text-amber-950 clay-fade-in motion-reduce:animate-none"
          style={{ boxShadow: "4px 4px 12px rgba(28,18,6,0.3), inset -3px -3px 8px rgba(28,18,6,0.15), inset 3px 3px 8px rgba(255,215,140,0.4)" }}
        >
          <div className="flex items-start gap-3">
            <span className="w-7 h-7 rounded-xl bg-black text-amber-400 flex items-center justify-center font-black text-sm shrink-0 mt-0.5">
              ♟
            </span>
            <div>
              <p className="font-black tracking-wide text-sm">
                PLAYING AS GUEST
              </p>
              <p className="mt-0.5 font-semibold text-black/80 text-xs leading-relaxed">
                Matches are not recorded on your record. Sign in to track wins, losses, and tactical statistics.
              </p>
            </div>
          </div>
          <button
            onClick={handleDismissGuestNotice}
            className="shrink-0 camp-btn camp-btn-white text-xs py-1 px-3 font-black"
          >
            Got It
          </button>
        </div>
      )}

      {/* Board Header */}
      <div className="flex items-center justify-between mb-5 flex-wrap gap-3 pb-3 border-b border-amber-900/20">
        <div className="flex items-center gap-2.5">
          <span
            className="w-3.5 h-3.5 rounded-full bg-amber-300"
            style={{ boxShadow: "1px 2px 5px rgba(28,18,6,0.35), inset -1px -1px 2px rgba(28,18,6,0.2), inset 1px 1px 2px rgba(255,215,140,0.4)" }}
          />
          <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            {meta.label}
          </h1>
          <span className={`camp-badge text-[10px] hidden sm:inline-flex ${meta.badgeClass}`}>
            {meta.icon} {meta.shortLabel.toUpperCase()}
          </span>
        </div>

        {(!activeOfflineMatch || activeOfflineMatch.mode !== mode) && (
          <Link
            href="/modes"
            className="camp-btn camp-btn-yellow text-xs py-1.5 px-3.5 font-black"
          >
            ⇄ Change Mode
          </Link>
        )}
      </div>

      {/* Pre-Game Setup Screen or Active Chess Board (bot & local) */}
      <div className="py-2 flex justify-center">
        {!activeOfflineMatch || activeOfflineMatch.mode !== mode ? (
          <GameSetupScreen
            key={mode}
            variant={mode}
            savedSettings={savedDefaultSettings}
            isLoaded={settingsLoaded}
            userPresets={userPresets}
            initialPlayerOne={session?.user?.name || "Player 1"}
            onStart={(config, saveAsDefault) => handleStartOfflineMatch(mode, config, saveAsDefault)}
            onSavePreset={saveCurrentAsPreset}
            onDeletePreset={deletePreset}
            onClose={handleCloseSetup}
            onPrefetchGame={handlePrefetchBoard}
          />
        ) : mode === "bot" ? (
          <DynamicBotChessGame
            key={`bot-${activeOfflineMatch.instanceKey}`}
            session={session}
            initialSettings={activeOfflineMatch.config.settings}
            initialDifficulty={activeOfflineMatch.config.difficulty}
            initialPlayerColor={activeOfflineMatch.config.playerColor}
            onReturnToSetup={() => setActiveOfflineMatch(null)}
            onRematch={() =>
              setActiveOfflineMatch((prev) =>
                prev ? { ...prev, instanceKey: prev.instanceKey + 1 } : null,
              )
            }
          />
        ) : (
          <DynamicCustomChessGame
            key={`local-${activeOfflineMatch.instanceKey}`}
            gameMode={mode}
            freshStart
            initialSettings={activeOfflineMatch.config.settings}
            initialPlayerColor={activeOfflineMatch.config.playerColor}
            initialPlayerOne={activeOfflineMatch.config.playerOne}
            initialPlayerTwo={activeOfflineMatch.config.playerTwo}
            onReturnToSetup={() => setActiveOfflineMatch(null)}
            onRematch={() =>
              setActiveOfflineMatch((prev) =>
                prev ? { ...prev, instanceKey: prev.instanceKey + 1 } : null,
              )
            }
          />
        )}
      </div>
    </div>
  );
}

export default function PlayPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-amber-300 text-sm font-black tracking-wider uppercase">Loading Next-Chess Board...</div>}>
      <PlayContent />
    </Suspense>
  );
}