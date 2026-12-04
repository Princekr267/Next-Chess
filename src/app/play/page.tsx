"use client";
import { useState, useEffect, useRef, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { CustomChessGame } from "@/components/CustomChessGame";
import { motion } from "framer-motion";
import Link from "next/link";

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

import { FriendLobby } from "@/components/chess/FriendLobby";
import { OnlineChessGame } from "@/components/chess/OnlineChessGame";
import { BotChessGame } from "@/components/chess/BotChessGame";
import { ErrorBanner } from "@/components/ui/error-banner";
import { useToast } from "@/components/ui/toast";
import { formatInviteJoinError } from "@/lib/room-invite-error";
import axios from "axios";

// ── Main Play Content ────────────────────────────────────────────────────────

function PlayContent() {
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

  // Friend mode states
  const [currentRoom, setCurrentRoom] = useState<any | null>(null);
  const [currentRole, setCurrentRole] = useState<"host" | "guest" | "spectator">("host");
  const [currentColor, setCurrentColor] = useState<"white" | "black">("white");
  const [isLoadingRoom, setIsLoadingRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);

  useEffect(() => {
    // Show notice only once session status is known, user is guest, and not dismissed before
    if (!isPending && !session && !isGuestNoticeDismissed()) {
      setShowGuestNotice(true);
    }
  }, [isPending, session]);

  // If a ?room=CODE param is present in URL and user is logged in, auto-load or join room
  useEffect(() => {
    if (mode !== "friend" || !urlRoomCode || !session?.user?.id) return;

    let isMounted = true;
    async function loadOrJoinRoom() {
      if (!/^[A-Z0-9]{6}$/.test(urlRoomCode!)) {
        const msg = `Invalid invite link: "${urlRoomCode}" is not a valid 6-character room code.`;
        setRoomError(msg);
        toastRef.current.error("Invite link failed", { description: msg });
        return;
      }

      setIsLoadingRoom(true);
      setRoomError(null);
      try {
        // First, try to get the room state
        const { data } = await axios.get(`/api/rooms/${urlRoomCode}`);
        if (!isMounted) return;

        if (data.room) {
          const isHost = data.room.hostUserId === session?.user?.id;
          const isGuest = data.room.guestUserId === session?.user?.id;

          if (isHost || isGuest) {
            // Already a participant — load directly
            setCurrentRoom(data.room);
            setCurrentRole(data.myRole);
            setCurrentColor(data.myColor);
            return;
          }
        }

        // Not a participant yet — try to join (works for "waiting" rooms,
        // and the join endpoint handles idempotency for already-joined users)
        const joinRes = await axios.post(`/api/rooms/${urlRoomCode}/join`);
        if (!isMounted) return;
        toastRef.current.success(`Joined room ${urlRoomCode}!`);
        setCurrentRoom(joinRes.data.room);
        setCurrentRole(joinRes.data.myRole);
        setCurrentColor(joinRes.data.myColor);
      } catch (err: any) {
        if (!isMounted) return;
        const getStatus = err?.response?.status as number | undefined;
        // If GET failed with 403 (waiting room user isn't part of yet), try direct join
        if (getStatus === 403) {
          try {
            const joinRes = await axios.post(`/api/rooms/${urlRoomCode}/join`);
            if (!isMounted) return;
            toastRef.current.success(`Joined room ${urlRoomCode}!`);
            setCurrentRoom(joinRes.data.room);
            setCurrentRole(joinRes.data.myRole);
            setCurrentColor(joinRes.data.myColor);
            return;
          } catch (joinErr: any) {
            if (!isMounted) return;
            const reason = formatInviteJoinError(
              joinErr?.response?.status,
              joinErr?.response?.data?.error,
              urlRoomCode!,
            );
            setRoomError(reason);
            toastRef.current.error("Failed to join room", { description: reason });
            return;
          }
        }

        const reason = formatInviteJoinError(
          getStatus,
          err?.response?.data?.error,
          urlRoomCode!,
        );
        setRoomError(reason);
        toastRef.current.error("Failed to join room", { description: reason });
      } finally {
        if (isMounted) setIsLoadingRoom(false);
      }
    }

    loadOrJoinRoom();
    return () => {
      isMounted = false;
    };
  }, [mode, urlRoomCode, session?.user?.id]);

  function handleDismissGuestNotice() {
    setShowGuestNotice(false);
    persistGuestNoticeDismissal();
  }

  // Handle room ready from FriendLobby
  function handleRoomReady(room: any, role: "host" | "guest", color: "white" | "black") {
    setCurrentRoom(room);
    setCurrentRole(role);
    setCurrentColor(color);
  }

  // Handle exit from friend match
  function handleExitFriendGame() {
    setCurrentRoom(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.delete("room");
      window.history.replaceState({}, "", url.toString());
    }
  }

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

          <Link
            href="/modes"
            className="camp-btn camp-btn-yellow text-xs py-1.5 px-3.5 font-black"
          >
            ⇄ Change Mode
          </Link>
        </div>

        {/* Loading direct link */}
        {isLoadingRoom && (
          <div className="flex flex-col items-center justify-center p-12 text-center text-amber-300">
            <div className="w-8 h-8 border-4 border-amber-300 border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-xs font-black uppercase tracking-wider">Connecting to Friend Room...</p>
          </div>
        )}

        {/* Invite link visited while signed out */}
        {!isPending && !session && urlRoomCode && (
          <div className="mb-6 max-w-lg mx-auto">
            <ErrorBanner
              variant="warning"
              title="Sign In Required to Join Invite"
              message={`You opened an invite for room ${urlRoomCode}. Please sign in below to join the duel.`}
            />
          </div>
        )}

        {/* Room Join Error Banner */}
        {roomError && (
          <div className="mb-6 max-w-lg mx-auto">
            <ErrorBanner
              title="Invite Link Failed"
              message={roomError}
              onRetry={() => {
                setRoomError(null);
                if (typeof window !== "undefined") {
                  const url = new URL(window.location.href);
                  url.searchParams.delete("room");
                  window.history.replaceState({}, "", url.toString());
                }
              }}
              retryLabel="Back to Lobby"
            />
          </div>
        )}

        {/* Either show the active Online Game or the Lobby */}
        {!isLoadingRoom && (
          currentRoom ? (
            <OnlineChessGame
              roomCode={currentRoom.code}
              initialRoom={currentRoom}
              myRole={currentRole}
              myColor={currentColor}
              session={session}
              onExit={handleExitFriendGame}
            />
          ) : (
            <FriendLobby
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
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mb-6 flex items-start justify-between gap-4 rounded-2xl bg-amber-200 p-4 text-xs sm:text-sm text-amber-950"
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
        </motion.div>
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

        <Link
          href="/modes"
          className="camp-btn camp-btn-yellow text-xs py-1.5 px-3.5 font-black"
        >
          ⇄ Change Mode
        </Link>
      </div>

      {/* Chess Game — render BotChessGame for bot mode, CustomChessGame for local */}
      <div className="py-2 flex justify-center">
        {mode === "bot" ? (
          <BotChessGame session={session} />
        ) : (
          <CustomChessGame gameMode={mode} />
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