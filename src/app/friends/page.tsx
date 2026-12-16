"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Swords,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { parseAvatar } from "@/lib/avatar";
import {
  MAX_FRIENDS,
  normalizeFriendCode,
  type FriendUserSummary,
} from "@/lib/friends";
import { http } from "@/lib/http";
import { FRIENDS_SYNC_EVENT } from "@/components/friends/useUserChannel";
import { ErrorBanner } from "@/components/ui/error-banner";
import { FieldError } from "@/components/ui/field-error";
import { useToast } from "@/components/ui/toast";
import { Crystal } from "@/components/festive/Crystal";
import { useFestiveState } from "@/components/festive/useFestiveState";
import { SunDropLoader } from "@/components/themes/SunTile";
import { useThemeOptional } from "@/components/themes/ThemeProvider";

const DynamicChallengeFriendModal = dynamic(
  () =>
    import("@/components/friends/ChallengeFriendModal").then(
      (m) => m.ChallengeFriendModal,
    ),
  { ssr: false },
);

const POLL_INTERVAL_MS = 10_000;

interface FriendsResponse {
  friends: FriendUserSummary[];
  incoming: FriendUserSummary[];
  outgoing: FriendUserSummary[];
}

function UserAvatar({
  image,
  name,
}: {
  image: string | null;
  name: string;
}) {
  const avatar = parseAvatar(image, name);
  return (
    <span
      className="w-11 h-11 rounded-2xl flex items-center justify-center text-lg font-black shrink-0 select-none"
      style={{
        backgroundColor: avatar.bg,
        color: avatar.textColor,
        boxShadow:
          "3px 3px 8px rgba(28,18,6,0.28), inset -2px -2px 4px rgba(28,18,6,0.18), inset 2px 2px 4px rgba(255,255,255,0.45)",
      }}
      aria-hidden="true"
    >
      {avatar.piece}
    </span>
  );
}

function FriendsContent() {
  const searchParams = useSearchParams();
  const addParam = searchParams.get("add") ?? "";
  const toast = useToast();
  const toastRef = useRef(toast);
  useEffect(() => {
    toastRef.current = toast;
  }, [toast]);

  const { data: session, isPending: sessionLoading } = authClient.useSession();

  const [friendCode, setFriendCode] = useState<string | null>(null);
  const [showFriendCode, setShowFriendCode] = useState(false);
  const [codeLoading, setCodeLoading] = useState(true);
  const [codeError, setCodeError] = useState<string | null>(null);

  const [friends, setFriends] = useState<FriendUserSummary[]>([]);
  const [incoming, setIncoming] = useState<FriendUserSummary[]>([]);
  const [outgoing, setOutgoing] = useState<FriendUserSummary[]>([]);
  const [listsLoading, setListsLoading] = useState(true);
  const [listsError, setListsError] = useState<string | null>(null);

  const [codeInput, setCodeInput] = useState(() => addParam.trim().toUpperCase());
  const [codeFieldError, setCodeFieldError] = useState<string | null>(null);
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<"code" | "link" | null>(null);
  const [challengingFriend, setChallengingFriend] = useState<FriendUserSummary | null>(null);
  const handleCloseChallengeModal = useCallback(() => setChallengingFriend(null), []);
  const { isMounted, isActive } = useFestiveState();
  const winterActive = isMounted && isActive;
  const themeCtx = useThemeOptional();
  const summerActive = Boolean(themeCtx?.isMounted && themeCtx.themeId === "summer");

  const prefilledParamRef = useRef(addParam);
  useEffect(() => {
    if (addParam && addParam !== prefilledParamRef.current) {
      prefilledParamRef.current = addParam;
      queueMicrotask(() => setCodeInput(addParam.trim().toUpperCase()));
    }
  }, [addParam]);

  const loadMyCode = useCallback(async () => {
    if (!session?.user?.id) return;
    setCodeLoading(true);
    setCodeError(null);
    try {
      const { data } = await http.get<{ friendCode: string }>("/api/friends/me", {
        timeoutMs: 10_000,
      });
      setFriendCode(data.friendCode);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      setCodeError(apiErr.response?.data?.error ?? "Could not load your friend code.");
    } finally {
      setCodeLoading(false);
    }
  }, [session?.user?.id]);

  const loadLists = useCallback(
    async (silent = false) => {
      if (!session?.user?.id) return;
      if (!silent) {
        setListsLoading(true);
      }
      setListsError(null);
      try {
        const { data } = await http.get<FriendsResponse>("/api/friends", {
          timeoutMs: 10_000,
        });
        setFriends(data.friends ?? []);
        setIncoming(data.incoming ?? []);
        setOutgoing(data.outgoing ?? []);
      } catch (err: unknown) {
        const apiErr = err as { response?: { data?: { error?: string } } };
        setListsError(apiErr.response?.data?.error ?? "Could not load friends list.");
      } finally {
        if (!silent) {
          setListsLoading(false);
        }
      }
    },
    [session?.user?.id],
  );

  useEffect(() => {
    if (sessionLoading || !session?.user?.id) return;
    queueMicrotask(() => {
      void loadMyCode();
      void loadLists(false);
    });
  }, [sessionLoading, session?.user?.id, loadMyCode, loadLists]);

  // Polling fallback + instant realtime sync from UserChallengeListener
  useEffect(() => {
    if (sessionLoading || !session?.user?.id) return;
    const onRealtimeSync = () => {
      void loadLists(true);
    };
    window.addEventListener(FRIENDS_SYNC_EVENT, onRealtimeSync);
    const timer = setInterval(() => {
      void loadLists(true);
    }, POLL_INTERVAL_MS);
    return () => {
      window.removeEventListener(FRIENDS_SYNC_EVENT, onRealtimeSync);
      clearInterval(timer);
    };
  }, [sessionLoading, session?.user?.id, loadLists]);

  async function handleCopy(kind: "code" | "link") {
    if (!friendCode) return;
    const value =
      kind === "code"
        ? friendCode
        : `${typeof window !== "undefined" ? window.location.origin : ""}/friends?add=${encodeURIComponent(friendCode)}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(kind);
      toastRef.current.success(kind === "code" ? "Friend code copied!" : "Share link copied!");
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      toastRef.current.error("Could not copy to clipboard.");
    }
  }

  async function handleSendRequest(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRequest) return;

    const normalized = normalizeFriendCode(codeInput);
    if (!normalized) {
      setCodeFieldError("Enter an 8-character friend code (letters & numbers, no 0/O/1/I/L).");
      return;
    }

    setCodeFieldError(null);
    setSubmittingRequest(true);
    try {
      const { data } = await http.post<{
        status: "pending" | "accepted";
        friend: FriendUserSummary;
      }>("/api/friends/request", { code: normalized });

      setCodeInput("");
      if (data.status === "accepted") {
        toastRef.current.success(`You are now friends with ${data.friend.name}!`);
      } else {
        toastRef.current.success(`Friend request sent to ${data.friend.name}!`);
      }
      await loadLists(true);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      const msg = apiErr.response?.data?.error ?? "Could not send friend request.";
      setCodeFieldError(msg);
      toastRef.current.error("Request failed", { description: msg });
    } finally {
      setSubmittingRequest(false);
    }
  }

  async function handleRespond(userId: string, accept: boolean, name: string) {
    if (busyUserId) return;
    setBusyUserId(userId);
    try {
      await http.post(`/api/friends/${encodeURIComponent(userId)}/respond`, { accept });
      toastRef.current.success(
        accept ? `Accepted ${name}'s friend request!` : `Declined ${name}'s request.`,
      );
      await loadLists(true);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      toastRef.current.error("Action failed", {
        description: apiErr.response?.data?.error ?? "Please refresh and try again.",
      });
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRemove(userId: string, label: string) {
    if (busyUserId) return;
    setBusyUserId(userId);
    try {
      await http.delete(`/api/friends/${encodeURIComponent(userId)}`);
      toastRef.current.success(label);
      await loadLists(true);
    } catch (err: unknown) {
      const apiErr = err as { response?: { data?: { error?: string } } };
      toastRef.current.error("Could not remove", {
        description: apiErr.response?.data?.error ?? "Please try again.",
      });
    } finally {
      setBusyUserId(null);
    }
  }

  if (sessionLoading) {
    return (
      <div className="min-h-[calc(100vh-140px)] flex flex-col items-center justify-center gap-3 px-4 py-12">
        {summerActive ? (
          <SunDropLoader size={36} />
        ) : winterActive ? (
          <Crystal seed="friends-loading" spin size={34} className="text-[#DCE8F0]" />
        ) : (
          <Loader2 className="w-8 h-8 animate-spin text-amber-300" />
        )}
        <p className="text-xs font-black uppercase tracking-wider text-amber-200">
          Loading Friends...
        </p>
      </div>
    );
  }

  if (!session) {
    const nextPath = addParam
      ? `/friends?add=${encodeURIComponent(addParam)}`
      : "/friends";
    return (
      <div className="min-h-[calc(100vh-140px)] flex items-center justify-center px-4 py-12">
        <div className="camp-card-canvas max-w-md w-full p-7 sm:p-8 text-center clay-fade-in motion-reduce:animate-none">
          <div className="w-14 h-14 rounded-2xl bg-amber-200 flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-7 h-7 text-amber-950" />
          </div>
          <span className="camp-badge camp-badge-violet mb-3">SIGN IN REQUIRED</span>
          <h1 className="text-2xl font-black text-gray-950 mb-2">Friends &amp; Challenges</h1>
          <p className="text-xs sm:text-sm text-gray-700 font-medium mb-6 leading-relaxed">
            Sign in to get your 8-character friend code, add rivals, and jump into one-tap online chess duels.
          </p>
          <div className="flex flex-col gap-2.5">
            <Link
              href={`/sign-in?next=${encodeURIComponent(nextPath)}`}
              className="camp-btn camp-btn-ember min-h-[44px] w-full py-3 text-sm font-black"
            >
              Sign In to Continue
            </Link>
            <Link
              href={`/sign-up?next=${encodeURIComponent(nextPath)}`}
              className="camp-btn camp-btn-white min-h-[44px] w-full py-2.5 text-xs font-black"
            >
              Create Free Account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <main className="min-h-[calc(100vh-130px)] px-4 py-8 sm:py-10 max-w-4xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="camp-badge camp-badge-yellow mb-2">🤝 CHESS CIRCLE</span>
          <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
            Friends &amp; Requests
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 mt-1 font-medium">
            Share your private 8-character friend code to connect — up to {MAX_FRIENDS} friends.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadLists(false)}
          disabled={listsLoading}
          className="camp-btn camp-btn-slate min-h-[44px] text-xs font-black px-4 py-2"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${listsLoading ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Top Grid: My Friend Code + Add Friend by Code */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* My Friend Code */}
        <section className="camp-card-canvas p-5 sm:p-6 space-y-4 clay-fade-in motion-reduce:animate-none">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-black text-gray-950">Your Friend Code</h2>
            <span className="camp-badge camp-badge-teal">PRIVATE CODE</span>
          </div>

          {codeError ? (
            <ErrorBanner
              message={codeError}
              onRetry={() => void loadMyCode()}
              retryLabel="Retry"
            />
          ) : codeLoading ? (
            <div className="clay-inset h-12 w-full animate-pulse motion-reduce:animate-none rounded-2xl" />
          ) : (
            <div className="space-y-2.5">
              <div
                className="clay-inset px-4 py-3 text-center"
                aria-label={showFriendCode ? "Your friend code" : "Your friend code hidden"}
              >
                <span
                  data-testid="my-friend-code"
                  className={`font-mono text-2xl sm:text-3xl font-black tracking-[0.22em] text-[#2e2010] ${
                    showFriendCode ? "select-all" : "select-none"
                  }`}
                >
                  {showFriendCode ? friendCode : "••••••••"}
                </span>
              </div>
              <div className="flex justify-center">
                <button
                  type="button"
                  disabled={!friendCode}
                  aria-pressed={showFriendCode}
                  aria-label={showFriendCode ? "Hide friend code" : "Show friend code"}
                  onClick={() => setShowFriendCode((prev) => !prev)}
                  className="camp-btn camp-btn-white min-h-[44px] !py-1.5 !px-3.5 !text-xs font-black inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  {showFriendCode ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" /> Hide Code
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" /> Show Code
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!friendCode}
              onClick={() => void handleCopy("code")}
              className="camp-btn camp-btn-yellow min-h-[44px] !py-2.5 !px-3 !text-xs font-black disabled:opacity-50"
            >
              {copiedType === "code" ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" /> Copy Code
                </>
              )}
            </button>
            <button
              type="button"
              disabled={!friendCode}
              onClick={() => void handleCopy("link")}
              className="camp-btn camp-btn-white min-h-[44px] !py-2.5 !px-3 !text-xs font-black disabled:opacity-50"
            >
              {copiedType === "link" ? (
                <>
                  <Check className="w-3.5 h-3.5" /> Link Copied
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5" /> Share Link
                </>
              )}
            </button>
          </div>
        </section>

        {/* Add Friend Form */}
        <section className="camp-card-canvas p-5 sm:p-6 space-y-4 clay-fade-in motion-reduce:animate-none">
          <div>
            <h2 className="text-base font-black text-gray-950">Add a Friend</h2>
            <p className="text-xs font-medium text-gray-700 mt-0.5">
              Enter their 8-character code. If they already requested you, you connect immediately.
            </p>
          </div>

          <form onSubmit={handleSendRequest} noValidate className="space-y-3">
            <div>
              <label htmlFor="friendCodeInput" className="sr-only">
                Friend code
              </label>
              <input
                id="friendCodeInput"
                type="text"
                maxLength={8}
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
                  if (codeFieldError) setCodeFieldError(null);
                }}
                placeholder="e.g. K7M9P2QR"
                aria-invalid={Boolean(codeFieldError)}
                className="clay-inset min-h-[44px] w-full px-4 py-2.5 text-center font-mono text-lg font-black tracking-[0.2em] text-[#2e2010] focus-visible:outline-2 focus-visible:outline-[#c97d10]"
              />
              {codeFieldError && <FieldError id="friend-code-error" message={codeFieldError} />}
            </div>

            <button
              type="submit"
              disabled={submittingRequest}
              className="camp-btn camp-btn-ember min-h-[44px] w-full !py-2.5 text-sm font-black disabled:opacity-50"
            >
              {submittingRequest ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Sending...
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4" /> Send Friend Request
                </>
              )}
            </button>
          </form>
        </section>
      </div>

      {listsError && (
        <ErrorBanner
          title="Could not load friends"
          message={listsError}
          onRetry={() => void loadLists(false)}
          retryLabel="Retry"
        />
      )}

      {/* Incoming Requests */}
      <section className="camp-card-dark p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-white">
            Incoming Requests ({incoming.length})
          </h2>
        </div>

        {listsLoading ? (
          <div className="h-14 rounded-2xl bg-black/20 animate-pulse motion-reduce:animate-none" />
        ) : incoming.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-300 font-medium">
            No incoming friend requests right now.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {incoming.map((reqUser) => (
              <li
                key={reqUser.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/25 px-4 py-3 border border-amber-900/25"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar image={reqUser.image} name={reqUser.name} />
                  <div className="min-w-0">
                    <p className="text-sm font-black text-white truncate">{reqUser.name}</p>
                    <p className="text-xs font-bold text-amber-300">Elo {reqUser.rating}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyUserId === reqUser.id}
                    onClick={() => void handleRespond(reqUser.id, true, reqUser.name)}
                    className="camp-btn camp-btn-teal min-h-[44px] !py-2 !px-3.5 !text-xs font-black"
                  >
                    <Check className="w-3.5 h-3.5" /> Accept
                  </button>
                  <button
                    type="button"
                    disabled={busyUserId === reqUser.id}
                    onClick={() => void handleRespond(reqUser.id, false, reqUser.name)}
                    className="camp-btn camp-btn-slate min-h-[44px] !py-2 !px-3.5 !text-xs font-bold"
                  >
                    <X className="w-3.5 h-3.5" /> Decline
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Friends List */}
      <section className="camp-card-dark p-5 sm:p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
            <Users className="w-4 h-4 text-amber-300" />
            <span>
              Your Friends ({friends.length} / {MAX_FRIENDS})
            </span>
          </h2>
        </div>

        {listsLoading ? (
          <div className="h-16 rounded-2xl bg-black/20 animate-pulse motion-reduce:animate-none" />
        ) : friends.length === 0 ? (
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-300 font-medium">
            {winterActive && (
              <Crystal seed="friends-empty" depth={2} size={24} className="text-[#DCE8F0] shrink-0" />
            )}
            <p>
              No friends yet. Share your code above or paste a friend&apos;s code to connect!
            </p>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {friends.map((friend) => (
              <li
                key={friend.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/25 px-4 py-3 border border-amber-900/25"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar image={friend.image} name={friend.name} />
                  <div className="min-w-0">
                    <p className="text-sm font-black text-white truncate">{friend.name}</p>
                    <p className="text-xs font-bold text-amber-300">Elo {friend.rating}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyUserId === friend.id}
                    onClick={() => setChallengingFriend(friend)}
                    aria-label={`Challenge ${friend.name}`}
                    className="camp-btn camp-btn-ember min-h-[44px] !py-2 !px-3.5 !text-xs font-black"
                  >
                    <Swords className="w-3.5 h-3.5" /> Challenge
                  </button>
                  <button
                    type="button"
                    disabled={busyUserId === friend.id}
                    onClick={() =>
                      void handleRemove(friend.id, `Removed ${friend.name} from friends.`)
                    }
                    aria-label={`Remove ${friend.name}`}
                    className="camp-btn camp-btn-red min-h-[44px] !py-2 !px-3.5 !text-xs font-black"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Outgoing Requests */}
      <section className="camp-card-dark p-5 sm:p-6 space-y-3">
        <h2 className="text-base sm:text-lg font-black text-white">
          Sent Requests ({outgoing.length})
        </h2>

        {listsLoading ? (
          <div className="h-14 rounded-2xl bg-black/20 animate-pulse motion-reduce:animate-none" />
        ) : outgoing.length === 0 ? (
          <p className="text-xs sm:text-sm text-slate-300 font-medium">
            No pending sent requests.
          </p>
        ) : (
          <ul className="space-y-2.5">
            {outgoing.map((outUser) => (
              <li
                key={outUser.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-black/25 px-4 py-3 border border-amber-900/25"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <UserAvatar image={outUser.image} name={outUser.name} />
                  <div className="min-w-0">
                    <p className="text-sm font-black text-white truncate">{outUser.name}</p>
                    <p className="text-xs font-bold text-slate-300">Pending · Elo {outUser.rating}</p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyUserId === outUser.id}
                  onClick={() =>
                    void handleRemove(outUser.id, `Cancelled request to ${outUser.name}.`)
                  }
                  className="camp-btn camp-btn-slate min-h-[44px] !py-2 !px-3.5 !text-xs font-bold"
                >
                  <X className="w-3.5 h-3.5" /> Cancel
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {challengingFriend && (
        <DynamicChallengeFriendModal
          friend={challengingFriend}
          onClose={handleCloseChallengeModal}
        />
      )}
    </main>
  );
}

export default function FriendsPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-amber-300 text-xs font-black uppercase tracking-wider">
          Loading Friends...
        </div>
      }
    >
      <FriendsContent />
    </Suspense>
  );
}
