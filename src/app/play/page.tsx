"use client";

import { useState, useEffect, useRef, Suspense, useCallback } from "react";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import Link from "next/link";
import { useGameSettings } from "@/components/chess/useGameSettings";
import { ErrorBanner } from "@/components/ui/error-banner";
import { useToast } from "@/components/ui/toast";
import { formatInviteJoinError } from "@/lib/room-invite-error";
import type { RoomRulesPreviewData } from "@/components/chess/MatchRulesPreview";
import type { OnlineRoomState } from "@/components/chess/OnlineChessGame";
import { useRoomEntry } from "@/components/chess/useRoomEntry";
import { http } from "@/lib/http";
import { Crystal } from "@/components/festive/Crystal";
import { useFestiveState } from "@/components/festive/useFestiveState";
import { PlayHub } from "@/components/play/PlayHub";
import type { PlayHubStartPayload } from "@/lib/play-hub";

export type GameMode = "local" | "bot" | "friend";

const GUEST_NOTICE_DISMISSED_KEY = "next_chess_guest_notice_dismissed";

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
    // Ignore storage quota/privacy errors
  }
}

const loadBotChessGame = () =>
  import("@/components/chess/BotChessGame").then((m) => m.BotChessGame);
const loadCustomChessGame = () =>
  import("@/components/CustomChessGame").then((m) => m.CustomChessGame);
const loadOnlineChessGame = () =>
  import("@/components/chess/OnlineChessGame").then((m) => m.OnlineChessGame);

const DynamicBotChessGame = dynamic(loadBotChessGame, {
  ssr: false,
  loading: () => (
    <div className="p-12 text-center text-[var(--ink-gold)] text-xs font-black uppercase tracking-wider">
      Preparing Bot Arena...
    </div>
  ),
});

const DynamicCustomChessGame = dynamic(loadCustomChessGame, {
  ssr: false,
  loading: () => (
    <div className="p-12 text-center text-[var(--ink-gold)] text-xs font-black uppercase tracking-wider">
      Preparing Chess Board...
    </div>
  ),
});

const DynamicOnlineChessGame = dynamic(loadOnlineChessGame, {
  ssr: false,
  loading: () => (
    <div className="p-12 text-center text-[var(--ink-gold)] text-xs font-black uppercase tracking-wider">
      Connecting to Duel Room...
    </div>
  ),
});

const MatchRulesPreview = dynamic(() => import("@/components/chess/MatchRulesPreview"), {
  ssr: false,
  loading: () => (
    <div className="p-8 text-center text-[var(--ink-gold)] text-xs font-black uppercase tracking-wider">
      Loading room rules...
    </div>
  ),
});

function PlayContent() {
  const toast = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const { data: session, isPending } = authClient.useSession();
  const [showGuestNotice, setShowGuestNotice] = useState(false);

  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode");
  const urlRoomCode = searchParams.get("room")?.toUpperCase() || null;

  const { isMounted: winterMounted, isActive: winterOn } = useFestiveState();
  const winterActive = winterMounted && winterOn;

  const {
    settings: savedDefaultSettings,
    userPresets,
    saveDefaultSettings,
    saveCurrentAsPreset,
    deletePreset,
  } = useGameSettings();

  const [activeOfflineMatch, setActiveOfflineMatch] = useState<{
    config: PlayHubStartPayload;
    instanceKey: number;
  } | null>(null);

  const [currentRoom, setCurrentRoom] = useState<OnlineRoomState | null>(null);
  const [currentRole, setCurrentRole] = useState<"host" | "guest" | "spectator">("host");
  const [currentColor, setCurrentColor] = useState<"white" | "black">("white");
  const [isJoiningInvite, setIsJoiningInvite] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);

  const roomEntry = useRoomEntry({
    enabled: Boolean(urlRoomCode),
    roomCode: urlRoomCode,
    isSessionPending: isPending,
    userId: session?.user?.id,
    activeRoomCode: currentRoom?.code ?? null,
  });

  useEffect(() => {
    if (!isPending && !session && !isGuestNoticeDismissed()) {
      queueMicrotask(() => setShowGuestNotice(true));
    }
  }, [isPending, session]);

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

  useEffect(() => {
    if (!urlRoomCode || !currentRoom || isPending || !session?.user?.id) return;
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (url.searchParams.has("room")) {
        url.searchParams.delete("room");
        window.history.replaceState({}, "", url.toString());
      }
    }
  }, [urlRoomCode, currentRoom, isPending, session?.user?.id]);

  const handlePrefetchBoard = useCallback((mode: "bot" | "local") => {
    if (mode === "bot") {
      void loadBotChessGame();
    } else {
      void loadCustomChessGame();
    }
  }, []);

  const handleStartOffline = useCallback(
    (payload: PlayHubStartPayload) => {
      // Autosave last-used rules on Start (zero second form)
      saveDefaultSettings(payload.settings);
      setActiveOfflineMatch((prev) => ({
        config: payload,
        instanceKey: (prev?.instanceKey ?? 0) + 1,
      }));
    },
    [saveDefaultSettings],
  );

  const returnToHub = useCallback((hash: "bot" | "local" | "online") => {
    setActiveOfflineMatch(null);
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", `/play#${hash}`);
    }
  }, []);

  const handleRoomReady = useCallback(
    (room: OnlineRoomState, role: "host" | "guest", color: "white" | "black") => {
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
    },
    [],
  );

  const handleExitFriendGame = useCallback(() => {
    roomEntry.reset();
    setCurrentRoom(null);
    setJoinError(null);
    if (typeof window !== "undefined") {
      window.history.replaceState({}, "", "/play#online");
    }
  }, [roomEntry]);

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

  const activeRoom =
    urlRoomCode && currentRoom && currentRoom.code !== urlRoomCode ? null : currentRoom;

  // Active online game
  if (activeRoom) {
    return (
      <div className="px-3 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-8 max-w-6xl mx-auto w-full">
        <DynamicOnlineChessGame
          key={activeRoom.code}
          roomCode={activeRoom.code}
          initialRoom={activeRoom}
          myRole={currentRole}
          myColor={currentColor}
          session={session}
          onExit={handleExitFriendGame}
        />
      </div>
    );
  }

  // Active offline game (Bot or Local)
  if (activeOfflineMatch) {
    const { config, instanceKey } = activeOfflineMatch;
    return (
      <div className="px-3 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-8 max-w-6xl mx-auto w-full flex justify-center">
        {config.mode === "bot" ? (
          <DynamicBotChessGame
            key={`bot-${instanceKey}`}
            session={session}
            initialSettings={config.settings}
            initialDifficulty={config.difficulty}
            initialPlayerColor={config.playerColor}
            onReturnToSetup={() => returnToHub("bot")}
            onRematch={() =>
              setActiveOfflineMatch((prev) =>
                prev ? { ...prev, instanceKey: prev.instanceKey + 1 } : null,
              )
            }
          />
        ) : (
          <DynamicCustomChessGame
            key={`local-${instanceKey}`}
            gameMode="local"
            freshStart
            initialSettings={config.settings}
            initialPlayerColor={config.playerColor}
            initialPlayerOne={config.playerOne}
            initialPlayerTwo={config.playerTwo}
            onReturnToSetup={() => returnToHub("local")}
            onRematch={() =>
              setActiveOfflineMatch((prev) =>
                prev ? { ...prev, instanceKey: prev.instanceKey + 1 } : null,
              )
            }
          />
        )}
      </div>
    );
  }

  // Direct ?room=CODE invite entry flow
  if (urlRoomCode) {
    return (
      <div className="px-4 sm:px-6 pt-6 sm:pt-8 pb-12 max-w-lg mx-auto w-full">
        {roomEntry.status === "loading" && (
          <div className="flex flex-col items-center justify-center p-12 text-center text-[var(--ink-gold)]">
            {winterActive ? (
              <Crystal seed="friend-room-loading" spin size={36} className="mb-3" />
            ) : (
              <div className="w-8 h-8 border-4 border-[var(--accent-brand)] border-t-transparent rounded-full animate-spin motion-reduce:animate-none mb-3" />
            )}
            <p className="text-xs font-black uppercase tracking-wider">Connecting to Friend Room...</p>
          </div>
        )}

        {!isPending && !session && (
          <div className="hearth-auth-card camp-card-canvas p-6 sm:p-8 text-center space-y-4">
            <span className="camp-badge camp-badge-violet">SIGN IN REQUIRED</span>
            <h1 className="text-xl sm:text-2xl font-black text-[var(--ink-dark)]">
              Sign In to Join Duel
            </h1>
            <p className="text-xs sm:text-sm font-medium text-[var(--ink-muted)] leading-relaxed">
              Sign in or create an account to review the room rules and join the match.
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

        {roomEntry.status === "error" && !invitePreview && (
          <div className="space-y-3">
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
                Back to Play Hub
              </button>
            </div>
          </div>
        )}

        {roomEntry.status !== "loading" && invitePreview && (
          <MatchRulesPreview
            preview={invitePreview}
            authenticated={Boolean(session?.user?.id)}
            isJoining={isJoiningInvite}
            error={joinError}
            onJoinWithRules={handleConfirmInviteJoin}
            onBack={handleExitFriendGame}
          />
        )}
      </div>
    );
  }

  // Unified P8 Play Hub (extra top padding clears fixed navbar comfortably)
  return (
    <div className="px-4 sm:px-6 pt-6 sm:pt-8 pb-12 max-w-5xl mx-auto w-full">
      {showGuestNotice && (
        <div className="mb-5 flex items-center justify-between gap-4 rounded-2xl border border-[var(--surface-panel-border)] bg-[var(--surface-panel-dark)] px-4 py-3 text-xs text-[var(--ink-light)]">
          <p className="font-semibold">
            Playing as guest — sign in to save match history and rating.
          </p>
          <button
            type="button"
            onClick={() => {
              setShowGuestNotice(false);
              persistGuestNoticeDismissal();
            }}
            className="shrink-0 font-black underline underline-offset-4 text-[var(--ink-gold)] cursor-pointer min-h-[36px] px-2"
          >
            Got it
          </button>
        </div>
      )}

      <PlayHub
        initialModeParam={modeParam}
        session={session}
        isSessionPending={isPending}
        savedSettings={savedDefaultSettings}
        userPresets={userPresets}
        onSavePreset={saveCurrentAsPreset}
        onDeletePreset={deletePreset}
        onStartOffline={handleStartOffline}
        onRoomReady={handleRoomReady}
        onPrefetchBoard={handlePrefetchBoard}
      />
    </div>
  );
}

export default function PlayPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 pt-24 text-center text-[var(--ink-gold)] text-sm font-black tracking-wider uppercase">
          Loading Play Hub...
        </div>
      }
    >
      <PlayContent />
    </Suspense>
  );
}
