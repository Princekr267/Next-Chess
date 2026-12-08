"use client";

import { useCallback, useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { http } from "@/lib/http";
import {
  Swords,
  Users,
  Sparkles,
  ArrowRight,
  Loader2,
  ShieldAlert,
  RefreshCw,
  UserPlus,
  X,
} from "lucide-react";
import Link from "next/link";
import { useToast } from "@/components/ui/toast";
import { ErrorBanner } from "@/components/ui/error-banner";
import { parseAvatar } from "@/lib/avatar";
import type { FriendUserSummary } from "@/lib/friends";
import { DEFAULT_ONLINE_RULES, type OnlineMatchRules } from "@/lib/online-room-rules";
import {
  OnlineMatchConfigFields,
  resolveOnlineTimeControlPayload,
} from "./OnlineMatchConfigFields";
import type { OnlineRoomState } from "./OnlineChessGame";
import type { RoomRulesPreviewData } from "./MatchRulesPreview";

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

  // Friends list invite modal state
  const [friendsModalOpen, setFriendsModalOpen] = useState(false);
  const [friendsList, setFriendsList] = useState<FriendUserSummary[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [friendsError, setFriendsError] = useState<string | null>(null);
  const [invitingFriendId, setInvitingFriendId] = useState<string | null>(null);

  const loadFriendsList = useCallback(async () => {
    if (!session) return;
    setFriendsLoading(true);
    setFriendsError(null);
    try {
      const { data } = await http.get<{ friends?: FriendUserSummary[] }>("/api/friends");
      setFriendsList(data.friends ?? []);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setFriendsError(apiErr.response?.data?.error ?? "Could not load your friends list.");
    } finally {
      setFriendsLoading(false);
    }
  }, [session]);

  useEffect(() => {
    if (!friendsModalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape" && !invitingFriendId) {
        setFriendsModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [friendsModalOpen, invitingFriendId]);

  function handleOpenFriendsModal() {
    setFriendsModalOpen(true);
    void loadFriendsList();
  }

  async function handleInviteFriendFromLobby(friend: FriendUserSummary) {
    if (!session || invitingFriendId) return;
    setFriendsError(null);

    const tcCheck = resolveOnlineTimeControlPayload(
      selectedTimeControl,
      customMinutes,
      customIncrement,
    );
    if (!tcCheck.ok) {
      setFriendsError(tcCheck.error);
      return;
    }

    setInvitingFriendId(friend.id);
    try {
      const { data } = await http.post<{ room: Parameters<FriendLobbyProps["onRoomReady"]>[0] }>(
        "/api/rooms",
        {
          timeControl: tcCheck.totalSec,
          increment: tcCheck.incSec,
          hostColor,
          rules,
        },
      );

      try {
        await http.post(`/api/friends/${encodeURIComponent(friend.id)}/challenge`, {
          roomCode: data.room.code,
        });
        toast.success(`Invite sent to ${friend.name}!`, {
          description: `Room ${data.room.code} is waiting.`,
        });
      } catch (challengeErr: unknown) {
        const apiErr = challengeErr as { response?: { data?: { error?: string } } };
        const challengeMsg =
          apiErr.response?.data?.error ?? "Could not send live notification.";
        toast.warning(`Room ${data.room.code} created, invite failed`, {
          description: challengeMsg,
        });
      }

      setFriendsModalOpen(false);
      onRoomReady(data.room, "host", hostColor === "random" ? "white" : hostColor);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      const msg = apiErr.response?.data?.error ?? "Failed to create room. Please try again.";
      setFriendsError(msg);
      toast.error("Could not invite friend", { description: msg });
    } finally {
      setInvitingFriendId(null);
    }
  }

  // Handle Create Room
  async function handleCreateRoom() {
    if (!session) return;
    setIsCreating(true);
    setCreateError(null);

    const tcCheck = resolveOnlineTimeControlPayload(
      selectedTimeControl,
      customMinutes,
      customIncrement,
    );
    if (!tcCheck.ok) {
      setCreateError(tcCheck.error);
      setIsCreating(false);
      return;
    }

    try {
      const { data } = await http.post<{ room: Parameters<FriendLobbyProps["onRoomReady"]>[0] }>(
        "/api/rooms",
        {
          timeControl: tcCheck.totalSec,
          increment: tcCheck.incSec,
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
              <OnlineMatchConfigFields
                selectedTimeControl={selectedTimeControl}
                onSelectTimeControl={setSelectedTimeControl}
                customMinutes={customMinutes}
                onCustomMinutesChange={setCustomMinutes}
                customIncrement={customIncrement}
                onCustomIncrementChange={setCustomIncrement}
                hostColor={hostColor}
                onHostColorChange={setHostColor}
                rules={rules}
                onRulesChange={setRules}
              />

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

              <button
                type="button"
                onClick={handleOpenFriendsModal}
                disabled={isCreating}
                className="camp-btn camp-btn-white min-h-[44px] w-full !py-2.5 text-xs font-black flex items-center justify-center gap-2"
              >
                <Users className="w-4 h-4 text-[#c97d10]" /> Invite from Friends List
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

      {friendsModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="lobby-friends-title"
          className="fixed inset-0 z-[120] bg-black/65 flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-150 motion-reduce:animate-none"
          onClick={() => {
            if (!invitingFriendId) setFriendsModalOpen(false);
          }}
        >
          <div
            className="camp-card-canvas w-full max-w-md max-h-[85dvh] overflow-y-auto p-5 sm:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="camp-badge camp-badge-violet mb-1.5">FRIENDS LIST</span>
                <h2 id="lobby-friends-title" className="text-xl font-black text-gray-950">
                  Invite a Friend
                </h2>
                <p className="text-xs font-medium text-gray-700">
                  Pick a friend to create a room with your current settings and send an invite.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={friendsLoading || Boolean(invitingFriendId)}
                  onClick={() => void loadFriendsList()}
                  aria-label="Refresh friends list"
                  className="camp-btn camp-btn-white min-h-[44px] min-w-[44px] !p-2 flex items-center justify-center"
                >
                  <RefreshCw className={`w-4 h-4 ${friendsLoading ? "animate-spin" : ""}`} />
                </button>
                <button
                  type="button"
                  disabled={Boolean(invitingFriendId)}
                  onClick={() => setFriendsModalOpen(false)}
                  aria-label="Close friends list"
                  className="camp-btn camp-btn-white min-h-[44px] min-w-[44px] !p-2 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {friendsError && (
              <ErrorBanner
                message={friendsError}
                onDismiss={() => setFriendsError(null)}
              />
            )}

            {friendsLoading ? (
              <div className="clay-inset rounded-2xl p-6 flex items-center justify-center gap-2 text-xs font-bold text-[#5c4630]">
                <Loader2 className="w-4 h-4 animate-spin" /> Loading friends list...
              </div>
            ) : friendsList.length === 0 ? (
              <div className="clay-raised p-5 text-center space-y-3">
                <p className="text-xs sm:text-sm font-bold text-[#5c4630]">
                  You haven&apos;t added any friends yet.
                </p>
                <Link
                  href="/friends"
                  className="camp-btn camp-btn-ember min-h-[44px] w-full !py-2.5 text-xs font-black inline-flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" /> Add Friends
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                <ul className="space-y-2">
                  {friendsList.map((friend) => {
                    const avatar = parseAvatar(friend.image, friend.name);
                    const isInvitingThis = invitingFriendId === friend.id;
                    return (
                      <li
                        key={friend.id}
                        className="clay-raised-sm px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center text-base font-black shrink-0 select-none"
                            style={{
                              backgroundColor: avatar.bg,
                              color: avatar.textColor,
                            }}
                            aria-hidden="true"
                          >
                            {avatar.piece}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-black text-[#2e2010] truncate">
                              {friend.name}
                            </p>
                            <p className="text-xs font-bold text-[#5c4630]">
                              Elo {friend.rating}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={Boolean(invitingFriendId)}
                          onClick={() => void handleInviteFriendFromLobby(friend)}
                          aria-label={`Invite ${friend.name}`}
                          className="camp-btn camp-btn-ember min-h-[44px] !py-2 !px-3.5 text-xs font-black flex items-center gap-1.5 shrink-0 disabled:opacity-60"
                        >
                          {isInvitingThis ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Sending...
                            </>
                          ) : (
                            <>
                              <Swords className="w-3.5 h-3.5" /> Send Invite
                            </>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                <div className="pt-1 text-center">
                  <Link
                    href="/friends"
                    className="text-xs font-black text-[#8f5400] hover:underline"
                  >
                    Manage friends &amp; requests on /friends
                  </Link>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
