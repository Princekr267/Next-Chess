"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { http } from "@/lib/http";
import {
  Swords,
  Clock,
  Users,
  Sparkles,
  ArrowRight,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import Link from "next/link";
import { useToast } from "@/components/ui/toast";
import { ErrorBanner } from "@/components/ui/error-banner";
import { DEFAULT_ONLINE_RULES, type OnlineMatchRules } from "@/lib/online-room-rules";
import type { OnlineRoomState } from "./OnlineChessGame";
import type { RoomRulesPreviewData } from "./MatchRulesPreview";

const MatchRulesSelector = dynamic(() => import("./MatchRulesSelector"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-amber-950/15 bg-white/50 p-4 text-xs font-bold text-amber-900/70">
      Loading match rules...
    </div>
  ),
});

const MatchRulesPreview = dynamic(() => import("./MatchRulesPreview"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-amber-950/15 bg-white/50 p-4 text-xs font-bold text-amber-900/70 text-center">
      Loading room rules...
    </div>
  ),
});

interface FriendLobbyProps {
  session: {
    user: {
      id: string;
      name: string;
      email: string;
      rating?: number;
    };
  } | null;
  onRoomReady: (room: OnlineRoomState, role: "host" | "guest", color: "white" | "black") => void;
}

const TIME_CONTROLS = [
  { label: "Casual", totalSec: 0, incSec: 0, desc: "No clock" },
  { label: "1 min", totalSec: 60, incSec: 0, desc: "Bullet" },
  { label: "3 min", totalSec: 180, incSec: 2, desc: "3 | 2 Blitz" },
  { label: "5 min", totalSec: 300, incSec: 0, desc: "5 | 0 Blitz" },
  { label: "10 min", totalSec: 600, incSec: 5, desc: "10 | 5 Rapid" },
  { label: "Custom", totalSec: 900, incSec: 0, desc: "Choose time" },
];

export function FriendLobby({ session, onRoomReady }: FriendLobbyProps) {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<"create" | "join">("create");

  // Create Room state
  const [selectedTimeControl, setSelectedTimeControl] = useState(3); // default 5 min
  const [customMinutes, setCustomMinutes] = useState(15);
  const [customIncrement, setCustomIncrement] = useState(0);
  const [hostColor, setHostColor] = useState<"white" | "black" | "random">("white");
  const [rules, setRules] = useState<OnlineMatchRules>(DEFAULT_ONLINE_RULES);
  const [isCreating, setIsCreating] = useState(false);

  // Join Room state
  const [joinCode, setJoinCode] = useState("");
  const [isLoadingPreview, setIsLoadingPreview] = useState(false);
  const [joinPreview, setJoinPreview] = useState<RoomRulesPreviewData | null>(null);
  const [isJoining, setIsJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  // Handle Create Room
  async function handleCreateRoom() {
    if (!session) return;
    setIsCreating(true);
    setCreateError(null);

    const preset = TIME_CONTROLS[selectedTimeControl];
    const tc = selectedTimeControl === TIME_CONTROLS.length - 1
      ? { totalSec: customMinutes * 60, incSec: customIncrement }
      : preset;
    const isCasual = selectedTimeControl === 0;
    if (!tc || (!isCasual && (!Number.isInteger(tc.totalSec) || tc.totalSec < 60 || tc.totalSec > 7200)) ||
      !Number.isInteger(tc.incSec) || tc.incSec < 0 || tc.incSec > 60) {
      setCreateError("Choose a starting time from 1 to 120 minutes and an increment from 0 to 60 seconds.");
      setIsCreating(false);
      return;
    }

    try {
      const { data } = await http.post<{ room: Parameters<FriendLobbyProps["onRoomReady"]>[0] }>(
        "/api/rooms",
        {
          timeControl: tc.totalSec,
          increment: tc.incSec,
          hostColor,
          rules,
        },
      );

      toast.success("Private room created!", {
        description: `Code: ${data.room.code}`,
      });
      onRoomReady(data.room, "host", hostColor === "random" ? "white" : hostColor);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg = axiosErr.response?.data?.error ?? "Failed to create room. Please try again.";
      setCreateError(msg);
      toast.error("Could not create room", { description: msg });
    } finally {
      setIsCreating(false);
    }
  }

  // Step 1 of Join: fetch pre-join rules preview (unless already host/guest)
  async function handleLookupRoom(e?: React.FormEvent) {
    if (e) e.preventDefault();
    if (!session) return;

    const cleanCode = joinCode.trim().toUpperCase();
    if (!cleanCode) {
      setJoinError("Please enter the 6-character room code.");
      return;
    }
    if (cleanCode.length !== 6) {
      setJoinError("Room code must be 6 characters.");
      return;
    }

    setIsLoadingPreview(true);
    setJoinError(null);

    try {
      const { data } = await http.get<{
        viewerRole?: string;
        preview?: RoomRulesPreviewData;
      }>(`/api/rooms/${cleanCode}/preview`);
      if (data.viewerRole === "host" || data.viewerRole === "guest") {
        const roomRes = await http.get<{
          room: Parameters<FriendLobbyProps["onRoomReady"]>[0];
          myRole: "host" | "guest";
          myColor: "white" | "black";
        }>(`/api/rooms/${cleanCode}`);
        onRoomReady(roomRes.data.room, roomRes.data.myRole, roomRes.data.myColor);
        return;
      }
      setJoinPreview(data.preview ?? null);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg =
        axiosErr.response?.data?.error ?? "Failed to load room details. Check code and try again.";
      setJoinError(msg);
      toast.error("Could not find room", { description: msg });
    } finally {
      setIsLoadingPreview(false);
    }
  }

  // Step 2 of Join: explicitly confirm "Join with these rules"
  async function handleConfirmJoinWithRules() {
    if (!session || !joinPreview) return;
    setIsJoining(true);
    setJoinError(null);
    try {
      const { data } = await http.post<{
        room: Parameters<FriendLobbyProps["onRoomReady"]>[0];
        myRole: "host" | "guest";
        myColor: "white" | "black";
      }>(`/api/rooms/${joinPreview.code}/join`);
      toast.success(`Joined room ${joinPreview.code}!`);
      onRoomReady(data.room, data.myRole, data.myColor);
    } catch (err: unknown) {
      const axiosErr = err as { response?: { data?: { error?: string } } };
      const msg = axiosErr.response?.data?.error ?? "Failed to join room. Check code and try again.";
      setJoinError(msg);
      toast.error("Could not join room", { description: msg });
    } finally {
      setIsJoining(false);
    }
  }

  if (!session) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 py-8">
        <div className="camp-card-canvas max-w-md w-full p-8 text-center animate-in fade-in zoom-in-95 duration-200">
          <div
            className="w-16 h-16 rounded-2xl bg-amber-200 flex items-center justify-center mx-auto mb-4"
            style={{
              boxShadow:
                "4px 4px 10px rgba(28,18,6,0.4), inset -3px -3px 7px rgba(28,18,6,0.25), inset 3px 3px 7px rgba(255,215,140,0.5)",
            }}
          >
            <ShieldAlert className="w-8 h-8 text-amber-950" />
          </div>

          <span className="camp-badge camp-badge-violet mb-3">
            AUTHENTICATION REQUIRED
          </span>

          <h2 className="text-2xl font-black text-gray-950 mb-2">
            Online Duel Lobbies
          </h2>
          <p className="text-gray-700 text-xs sm:text-sm mb-6 leading-relaxed font-medium">
            To challenge friends over real-time private rooms and track live rating changes, please sign in to your Next-Chess account.
          </p>

          <div className="flex flex-col gap-3">
            <Link
              href="/sign-in"
              className="camp-btn camp-btn-ember w-full py-3 text-sm font-black flex items-center justify-center gap-2"
            >
              Sign In to Continue <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/play?mode=local"
              className="camp-btn camp-btn-white w-full py-2.5 text-xs font-bold text-gray-800"
            >
              Play Local Pass & Play Instead
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-xl mx-auto px-3 sm:px-4 py-3 sm:py-5 min-w-0">
      <div className="camp-card-canvas p-4 sm:p-6 min-w-0">
        {/* Header */}
        <div className="clay-raised-sm p-3.5 flex items-center justify-between gap-3 mb-5 min-w-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center text-[#250d54] shrink-0"
              style={{
                background: "linear-gradient(145deg, var(--base-violet) 0%, #c0b0f0 100%)",
                boxShadow: "var(--clay-shadow-badge)",
              }}
            >
              <Swords className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-xl sm:text-2xl font-black text-[#2e2010] tracking-tight">
                Friend Duel Lobby
              </h2>
              <p className="text-xs font-bold text-[#5c4630] flex flex-wrap items-center gap-1.5 mt-0.5">
                <span>
                  Playing as <span className="text-[#2e2010] font-black">{session.user.name}</span>
                </span>
                {session.user.rating && (
                  <span className="camp-badge camp-badge-yellow !text-xs !py-0.5 !px-2.5">
                    {session.user.rating} ELO
                  </span>
                )}
              </p>
            </div>
          </div>

          <span className="camp-badge camp-badge-teal !text-xs hidden sm:inline-flex shrink-0">
            STABLE REAL-TIME
          </span>
        </div>

        {/* Tab Selector (recessed track + raised active pill) */}
        <div className="clay-inset grid grid-cols-[repeat(2,minmax(0,1fr))] gap-1.5 p-1.5 rounded-2xl mb-5 min-w-0">
          <button
            type="button"
            aria-pressed={activeTab === "create"}
            onClick={() => setActiveTab("create")}
            className="clay-segment min-h-[44px] min-w-0 px-2 text-xs sm:text-sm focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2"
          >
            Create New Room
          </button>
          <button
            type="button"
            aria-pressed={activeTab === "join"}
            onClick={() => setActiveTab("join")}
            className="clay-segment min-h-[44px] min-w-0 px-2 text-xs sm:text-sm focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2"
          >
            Join with Code
          </button>
        </div>

        {/* Tab Content */}
        {activeTab === "create" ? (
            <div
              key="create"
              className="space-y-4 min-w-0 clay-fade-in motion-reduce:animate-none"
            >
              {/* Time Controls */}
              <div className="clay-raised p-4 sm:p-5 space-y-3 min-w-0">
                <label className="text-xs font-black uppercase tracking-wider text-[#5c3800] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#c97d10] shrink-0" /> Time Control
                </label>
                <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] sm:grid-cols-[repeat(3,minmax(0,1fr))] gap-2.5 min-w-0">
                  {TIME_CONTROLS.map((tc, idx) => {
                    const isSelected = selectedTimeControl === idx;
                    return (
                      <button
                        key={tc.label}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setSelectedTimeControl(idx)}
                        className={`clay-chip min-h-[44px] min-w-0 p-2.5 text-left ${
                          isSelected ? "clay-chip-selected" : ""
                        } focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2`}
                      >
                        <div className="font-black text-sm text-[#2e2010]">{tc.label}</div>
                        <div className="text-xs font-bold text-[#5c4630]">{tc.desc}</div>
                      </button>
                    );
                  })}
                </div>

                {selectedTimeControl === TIME_CONTROLS.length - 1 && (
                  <div className="clay-raised-sm grid grid-cols-1 sm:grid-cols-[repeat(2,minmax(0,1fr))] gap-3 p-3.5 min-w-0">
                    <label className="text-xs font-black text-[#2e2010] min-w-0">
                      Starting minutes
                      <input
                        type="number"
                        min={1}
                        max={120}
                        step={1}
                        value={customMinutes}
                        onChange={(e) => setCustomMinutes(Number(e.target.value))}
                        className="clay-inset mt-1.5 min-h-[44px] w-full px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2"
                      />
                    </label>
                    <label className="text-xs font-black text-[#2e2010] min-w-0">
                      Increment (seconds)
                      <input
                        type="number"
                        min={0}
                        max={60}
                        step={1}
                        value={customIncrement}
                        onChange={(e) => setCustomIncrement(Number(e.target.value))}
                        className="clay-inset mt-1.5 min-h-[44px] w-full px-3 text-sm font-bold focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2"
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Side / Color Selection */}
              <div className="clay-raised p-4 sm:p-5 space-y-3 min-w-0">
                <label className="block text-xs font-black uppercase tracking-wider text-[#5c3800]">
                  Your Color Preference
                </label>
                <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2.5 min-w-0">
                  <button
                    type="button"
                    aria-pressed={hostColor === "white"}
                    onClick={() => setHostColor("white")}
                    className={`clay-chip min-h-[44px] min-w-0 py-2.5 px-2 flex flex-col items-center gap-1.5 ${
                      hostColor === "white" ? "clay-chip-selected" : ""
                    } focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2`}
                  >
                    <span
                      className="w-4 h-4 rounded-full"
                      style={{
                        background: "linear-gradient(145deg, #fdf8f0 0%, #f5e4b0 100%)",
                        boxShadow: "var(--clay-shadow-badge)",
                      }}
                    />
                    <span className="text-xs font-black text-[#2e2010]">White</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={hostColor === "random"}
                    onClick={() => setHostColor("random")}
                    className={`clay-chip min-h-[44px] min-w-0 py-2.5 px-2 flex flex-col items-center gap-1.5 ${
                      hostColor === "random" ? "clay-chip-selected" : ""
                    } focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2`}
                  >
                    <span className="text-sm leading-none">🎲</span>
                    <span className="text-xs font-black text-[#2e2010]">Random</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={hostColor === "black"}
                    onClick={() => setHostColor("black")}
                    className={`clay-chip min-h-[44px] min-w-0 py-2.5 px-2 flex flex-col items-center gap-1.5 ${
                      hostColor === "black" ? "clay-chip-dark-selected" : ""
                    } focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2`}
                  >
                    <span
                      className="w-4 h-4 rounded-full bg-[#4a3828]"
                      style={{ boxShadow: "var(--clay-shadow-badge)" }}
                    />
                    <span
                      className={`text-xs font-black ${
                        hostColor === "black" ? "text-[#fdf3e3]" : "text-[#2e2010]"
                      }`}
                    >
                      Black
                    </span>
                  </button>
                </div>
              </div>

              {/* Match Rules Configurator (lazy loaded) */}
              <MatchRulesSelector rules={rules} onChange={setRules} />

              {createError && (
                <ErrorBanner
                  message={createError}
                  onDismiss={() => setCreateError(null)}
                />
              )}

              {/* Submit Button */}
              <button
                type="button"
                onClick={handleCreateRoom}
                disabled={isCreating}
                className="camp-btn camp-btn-ember min-h-[44px] w-full !py-3.5 text-sm font-black flex items-center justify-center gap-2"
              >
                {isCreating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Generating Room...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" /> Create Private Room
                  </>
                )}
              </button>
            </div>
          ) : (
            <div
              key="join"
              className="space-y-6 min-w-0 clay-fade-in motion-reduce:animate-none"
            >
              {joinPreview ? (
                <MatchRulesPreview
                  preview={joinPreview}
                  authenticated={Boolean(session)}
                  isJoining={isJoining}
                  error={joinError}
                  onJoinWithRules={handleConfirmJoinWithRules}
                  onBack={() => {
                    setJoinPreview(null);
                    setJoinError(null);
                  }}
                />
              ) : (
                <form onSubmit={handleLookupRoom} noValidate className="clay-raised p-4 sm:p-5 space-y-4 min-w-0">
                  <div className="min-w-0">
                    <label
                      htmlFor="roomCodeInput"
                      className="block text-xs font-black uppercase tracking-wider text-[#5c3800] mb-2"
                    >
                      Enter 6-Character Room Code
                    </label>
                    <input
                      id="roomCodeInput"
                      type="text"
                      maxLength={6}
                      value={joinCode}
                      onChange={(e) =>
                        setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
                      }
                      placeholder="e.g. 7X8K2M"
                      className="clay-inset min-h-[44px] w-full text-center tracking-[0.35em] text-2xl font-mono font-black py-3.5 px-4 focus:outline-2 focus:outline-[#c97d10]"
                    />
                    <p className="text-xs font-bold text-[#5c4630] mt-2 text-center">
                      You will review the host&apos;s rules before joining.
                    </p>
                  </div>

                  {joinError && (
                    <ErrorBanner
                      message={joinError}
                      onDismiss={() => setJoinError(null)}
                    />
                  )}

                  <button
                    type="submit"
                    disabled={isLoadingPreview}
                    className="camp-btn camp-btn-violet min-h-[44px] w-full !py-3.5 text-sm font-black flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isLoadingPreview ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" /> Checking Room Rules...
                      </>
                    ) : (
                      <>
                        <Users className="w-4 h-4" /> Review Room Rules
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}
      </div>
    </div>
  );
}
