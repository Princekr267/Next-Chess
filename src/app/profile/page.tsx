"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Calendar, Check, Loader2, UserRound } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import { useToast } from "@/components/ui/toast";
import { ThemeCard, ThemeCardPage, ThemeCardScenery } from "@/components/themes/forms/ThemeCard";
import { ChessPieceGlyph, resolveChessPieceKind } from "@/components/nav/NavIcons";
import { FormHeader } from "@/components/ui/form-kit";
import { validateRequiredText } from "@/lib/form-validation";
import { RatingHistoryChart, RatingPoint } from "@/components/profile/RatingHistoryChart";
import {
  parseAvatar,
  serializeAvatar,
  CHESS_PIECE_OPTIONS,
  AVATAR_COLOR_PALETTES,
  AvatarData,
  DEFAULT_AVATAR,
} from "@/lib/avatar";

interface UserProfileData {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
    rating: number;
    createdAt: string;
  };
  stats: {
    totalGames: number;
    wins: number;
    losses: number;
    draws: number;
    winRate: number;
    peakRating: number;
    lowestRating: number;
    ratedGamesCount: number;
  };
  ratingHistory: RatingPoint[];
  recentMatches: Array<{
    id: number;
    opponentType: string;
    botDifficulty: string | null;
    playerColor: string;
    player2Name: string | null;
    result: string;
    ratingBefore: number | null;
    ratingAfter: number | null;
    createdAt: string;
  }>;
}

// Tactical Chess Tier based on Elo
function getChessTier(rating: number) {
  if (rating >= 1800) {
    return { name: "Grandmaster Tactician", badgeColor: "camp-badge-yellow", desc: "Elite tactical command" };
  }
  if (rating >= 1600) {
    return { name: "Commander", badgeColor: "camp-badge-violet", desc: "Advanced strategist" };
  }
  if (rating >= 1400) {
    return { name: "Tactician", badgeColor: "camp-badge-teal", desc: "Experienced club player" };
  }
  if (rating >= 1200) {
    return { name: "Knight Fighter", badgeColor: "camp-badge-orange", desc: "Standard rated player" };
  }
  return { name: "Apprentice", badgeColor: "camp-badge-slate", desc: "Learning the craft" };
}

/** Drawn piece for stored avatars; falls back to the player's initial. */
function AvatarGlyph({ piece, label, className }: { piece: string; label: string; className: string }) {
  const kind = resolveChessPieceKind(piece, label);
  return kind ? <ChessPieceGlyph kind={kind} className={className} /> : <>{piece}</>;
}

const messageTone = (type: "success" | "error") =>
  type === "success" ? "text-[var(--mk-good)]" : "text-[var(--mk-bad)]";

export default function ProfilePage() {
  const toast = useToast();
  const { data: session, isPending: sessionLoading } = authClient.useSession();
  const [profileData, setProfileData] = useState<UserProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [editName, setEditName] = useState("");
  const [updatingName, setUpdatingName] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [verifyStatus, setVerifyStatus] = useState<string | null>(null);

  // Avatar customization state
  const [avatar, setAvatar] = useState<AvatarData>(DEFAULT_AVATAR);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Fetch full profile and rating history from the backend
  useEffect(() => {
    async function fetchProfile() {
      if (!session?.user) {
        setLoading(false);
        return;
      }
      try {
        const res = await fetch("/api/user/profile");
        if (res.ok) {
          const data: UserProfileData = await res.json();
          setProfileData(data);
          setEditName(data.user.name);
          setAvatar(parseAvatar(data.user.image, data.user.name));
        }
      } catch (err) {
        console.error("Failed to fetch profile data:", err);
      } finally {
        setLoading(false);
      }
    }

    if (!sessionLoading) {
      fetchProfile();
    }
  }, [session, sessionLoading]);

  // Handle Avatar Save
  const handleSaveAvatar = async () => {
    setSavingAvatar(true);
    setAvatarMsg(null);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: serializeAvatar(avatar) }),
      });
      const json = await res.json();
      if (res.ok) {
        setAvatarMsg({ type: "success", text: "Chess avatar saved!" });
        toast.success("Chess avatar saved!");
        if (profileData) {
          setProfileData({
            ...profileData,
            user: { ...profileData.user, image: json.user.image },
          });
        }
        setTimeout(() => setAvatarMsg(null), 3000);
      } else {
        const msg = json.error || "Failed to save avatar.";
        setAvatarMsg({ type: "error", text: msg });
        toast.error("Failed to save avatar", { description: msg });
      }
    } catch {
      setAvatarMsg({ type: "error", text: "Network error. Try again." });
      toast.error("Network error", { description: "Could not save avatar." });
    } finally {
      setSavingAvatar(false);
    }
  };

  // Handle Display Name Update
  const handleUpdateName = async (e: React.FormEvent) => {
    e.preventDefault();
    const nameErr = validateRequiredText(editName, "Display name", 2);
    if (nameErr) {
      setUpdateMessage({ type: "error", text: nameErr });
      return;
    }
    if (editName.trim() === profileData?.user.name) return;

    setUpdatingName(true);
    setUpdateMessage(null);

    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim() }),
      });

      const json = await res.json();

      if (res.ok) {
        setUpdateMessage({ type: "success", text: "Display name updated successfully!" });
        toast.success("Display name updated!");
        if (profileData) {
          setProfileData({
            ...profileData,
            user: { ...profileData.user, name: json.user.name },
          });
        }
      } else {
        const msg = json.error || "Failed to update name.";
        setUpdateMessage({ type: "error", text: msg });
        toast.error("Could not update name", { description: msg });
      }
    } catch {
      setUpdateMessage({ type: "error", text: "Network error. Please try again." });
      toast.error("Network error", { description: "Could not update display name." });
    } finally {
      setUpdatingName(false);
    }
  };

  // Trigger Email Verification
  const handleVerifyEmail = async () => {
    setVerifyStatus("sending");
    try {
      if (session?.user.email) {
        const { error } = await authClient.sendVerificationEmail({
          email: session.user.email,
          callbackURL: "/profile",
        });
        if (error) {
          setVerifyStatus("error");
          toast.error("Could not send verification email");
          return;
        }
        setVerifyStatus("sent");
        toast.success("Verification email sent!", {
          description: "Check your inbox for the confirmation link.",
        });
      }
    } catch {
      setVerifyStatus("error");
      toast.error("Could not send verification email");
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("checkEmail") === "1") {
        queueMicrotask(() => setVerifyStatus("sent"));
      }
    }
  }, []);

  // ── Not Signed In State ──
  if (!sessionLoading && !session) {
    return (
      <ThemeCardPage>
        <ThemeCard>
          <FormHeader icon={UserRound} title="Your player profile">
            Sign in to see your rating, review its history, and edit your profile.
          </FormHeader>
          <div className="flex flex-col gap-3.5">
            <Link href="/sign-in" className="camp-btn camp-btn-yellow min-h-[50px] w-full">
              Sign in
            </Link>
            <Link href="/sign-up" className="camp-btn camp-btn-white min-h-[46px] w-full text-sm">
              Create an account
            </Link>
          </div>
        </ThemeCard>
      </ThemeCardPage>
    );
  }

  // ── Loading Skeleton State ──
  if (sessionLoading || loading) {
    return (
      <div role="status" className="min-h-[calc(100vh-140px)] flex flex-col items-center justify-center gap-3 py-20">
        <Loader2 aria-hidden="true" className="w-8 h-8 animate-spin motion-reduce:animate-none text-[var(--mk-on-dark)]" />
        <span className="text-sm font-bold text-[var(--ink-light)]">Loading your profile</span>
      </div>
    );
  }

  const user = profileData?.user ?? {
    id: session?.user.id ?? "",
    name: session?.user.name ?? "Player",
    email: session?.user.email ?? "",
    emailVerified: session?.user.emailVerified ?? false,
    image: null,
    rating: 1200,
    createdAt: new Date().toISOString(),
  };

  const stats = profileData?.stats ?? {
    totalGames: 0,
    wins: 0,
    losses: 0,
    draws: 0,
    winRate: 0,
    peakRating: user.rating,
    lowestRating: user.rating,
    ratedGamesCount: 0,
  };

  const ratingHistory = profileData?.ratingHistory ?? [
    {
      id: 0,
      rating: user.rating,
      date: user.createdAt,
      result: "start" as const,
      opponent: "Initial Calibration",
    },
  ];

  const tier = getChessTier(user.rating);

  const memberSince = new Date(user.createdAt).toLocaleDateString("en-IN", {
    month: "long",
    year: "numeric",
  });

  const tally: Array<{ label: string; value: string | number; tone?: string }> = [
    { label: "Matches", value: stats.totalGames },
    { label: "Won", value: stats.wins, tone: "mk-on-dark-good" },
    { label: "Lost", value: stats.losses, tone: "mk-on-dark-bad" },
    { label: "Win rate", value: `${stats.winRate}%` },
  ];

  return (
    <div className="min-h-[calc(100vh-130px)] px-4 py-8 max-w-5xl mx-auto w-full">
      <header className="mb-10">
        <h1 className="text-3xl sm:text-4xl font-black text-[var(--ink-light)] tracking-tight clay-fade-in motion-reduce:animate-none">
          Your profile
        </h1>
        <p className="text-sm text-[var(--ink-dark-muted)] mt-1.5 font-medium">
          Your rating, how it moved, and the piece other players see beside your name.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Identity */}
        <div className="theme-card-frame lg:col-span-2">
        <ThemeCardScenery size="console">
          <section aria-label="Your details" className="camp-card-canvas h-full p-6 sm:p-8 clay-fade-in motion-reduce:animate-none">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <div
                aria-hidden="true"
                className="mk-avatar w-20 h-20 rounded-3xl flex items-center justify-center text-4xl font-black shrink-0 select-none"
                style={{ backgroundColor: avatar.bg, color: avatar.textColor }}
              >
                <AvatarGlyph piece={avatar.piece} label={avatar.label} className="w-11 h-11" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h2 className="text-2xl font-black text-[var(--mk-ink)] tracking-tight truncate">{user.name}</h2>
                  <span className={`camp-badge ${tier.badgeColor}`}>{tier.name}</span>
                </div>
                <p className="text-sm text-[var(--mk-ink-soft)] font-semibold truncate mb-2">{user.email}</p>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-bold text-[var(--mk-ink-soft)]">
                  <span className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Member since {memberSince}
                  </span>
                  {user.emailVerified ? (
                    <span className="flex items-center gap-1.5 text-[var(--mk-good)]">
                      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Email verified
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-[var(--mk-link)]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Email not verified
                    </span>
                  )}
                </div>
              </div>
            </div>

            <form onSubmit={handleUpdateName} noValidate className="mk-rule mt-6 pt-5">
              <label htmlFor="displayName" className="mk-label mb-1.5">Display name</label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="displayName"
                  type="text"
                  autoComplete="nickname"
                  value={editName}
                  onChange={(e) => {
                    setEditName(e.target.value);
                    if (updateMessage?.type === "error") setUpdateMessage(null);
                  }}
                  maxLength={50}
                  aria-invalid={updateMessage?.type === "error"}
                  aria-describedby={updateMessage ? "display-name-message" : undefined}
                  className="min-h-[46px] min-w-0 flex-1 px-4 font-bold text-sm"
                />
                <button
                  type="submit"
                  disabled={updatingName || editName.trim() === user.name}
                  className="camp-btn camp-btn-yellow min-h-[46px] px-5 text-sm shrink-0 disabled:opacity-50"
                >
                  {updatingName ? "Saving…" : "Update name"}
                </button>
              </div>
              {updateMessage && (
                <p id="display-name-message" role="status" className={`text-xs font-bold mt-2 ${messageTone(updateMessage.type)}`}>
                  {updateMessage.text}
                </p>
              )}
            </form>

            <div className="mk-rule mt-6 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                <h3 className="text-sm font-black text-[var(--mk-ink)]">Your piece</h3>
                <button
                  type="button"
                  onClick={handleSaveAvatar}
                  disabled={savingAvatar}
                  className="camp-btn camp-btn-white min-h-[44px] px-4 text-sm disabled:opacity-50"
                >
                  {savingAvatar ? "Saving…" : "Save piece"}
                </button>
              </div>
              <div role="group" aria-label="Piece" className="flex flex-wrap gap-2 mb-4">
                {CHESS_PIECE_OPTIONS.map((p) => (
                  <button
                    key={p.piece}
                    type="button"
                    aria-pressed={avatar.piece === p.piece}
                    onClick={() => setAvatar((prev) => ({ ...prev, piece: p.piece, label: p.label }))}
                    className="clay-chip min-h-[44px] px-3.5 inline-flex items-center gap-2 text-xs font-black cursor-pointer"
                  >
                    <AvatarGlyph piece={p.piece} label={p.label} className="w-4 h-4" />
                    {p.label}
                  </button>
                ))}
              </div>
              <div role="group" aria-label="Clay colour" className="flex flex-wrap gap-2">
                {AVATAR_COLOR_PALETTES.map((c) => {
                  const isSelected = avatar.bg === c.bg;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-label={c.label}
                      aria-pressed={isSelected}
                      title={c.label}
                      onClick={() => setAvatar((prev) => ({ ...prev, bg: c.bg, textColor: c.textColor }))}
                      className="mk-swatch w-11 h-11 rounded-full flex items-center justify-center cursor-pointer"
                      style={{ backgroundColor: c.bg, color: c.textColor }}
                    >
                      {isSelected && <Check aria-hidden="true" className="w-4 h-4" strokeWidth={3} />}
                    </button>
                  );
                })}
              </div>
              {avatarMsg && (
                <p role="status" className={`text-xs font-bold mt-2.5 ${messageTone(avatarMsg.type)}`}>
                  {avatarMsg.text}
                </p>
              )}
            </div>
          </section>
        </ThemeCardScenery>
        </div>

        {/* Rating and record */}
        <section
          aria-label="Rating"
          style={{ animationDelay: "80ms" }}
          className="clay-fade-in motion-reduce:animate-none camp-card-dark p-6 sm:p-8 flex flex-col"
        >
          <h2 className="text-sm font-bold text-[var(--ink-dark-muted)]">Rating</h2>
          <p className="mt-1 text-6xl font-black tracking-tight tabular-nums text-[var(--mk-on-dark)]">{user.rating}</p>
          <p className="mt-2 text-sm font-medium text-[var(--ink-dark-muted)]">
            {tier.desc}. Peak {stats.peakRating} over {stats.ratedGamesCount} rated{" "}
            {stats.ratedGamesCount === 1 ? "game" : "games"}.
          </p>
          <dl className="mk-ledger mt-auto pt-6">
            {tally.map((row) => (
              <div key={row.label}>
                <dt>{row.label}</dt>
                <dd className={row.tone}>{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      <section
        style={{ animationDelay: "120ms" }}
        className="clay-fade-in motion-reduce:animate-none camp-card-dark p-6 sm:p-8 mb-8"
      >
        <div className="mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-[var(--ink-light)]">Rating history</h2>
            <p className="text-sm text-[var(--ink-dark-muted)] mt-0.5">One point for each rated game.</p>
          </div>
          <Link href="/play" className="camp-btn camp-btn-yellow min-h-[44px] px-5 text-sm self-start sm:self-auto">
            Play a rated game
          </Link>
        </div>
        <RatingHistoryChart data={ratingHistory} currentRating={user.rating} peakRating={stats.peakRating} />
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 camp-card-canvas p-6 sm:p-7">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h2 className="text-lg font-black text-[var(--mk-ink)]">Recent games</h2>
            <Link href="/history" className="mk-link inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold">
              Full history <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
            </Link>
          </div>

          {profileData?.recentMatches && profileData.recentMatches.length > 0 ? (
            <ul>
              {profileData.recentMatches.map((m) => {
                const delta =
                  m.ratingAfter !== null && m.ratingBefore !== null ? m.ratingAfter - m.ratingBefore : null;
                const outcome = m.result === "win" ? "Won" : m.result === "loss" ? "Lost" : "Drew";
                return (
                  <li key={m.id} className="mk-rule flex items-center justify-between gap-3 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-black text-[var(--mk-ink)] truncate">
                        <span className={m.result === "win" ? "text-[var(--mk-good)]" : m.result === "loss" ? "text-[var(--mk-bad)]" : undefined}>
                          {outcome}
                        </span>{" "}
                        {m.opponentType === "friend"
                          ? `vs ${m.player2Name || "Friend"} (friend duel)`
                          : m.opponentType === "local"
                            ? `vs ${m.player2Name || "Local player"}`
                            : `vs Base Bot (${m.botDifficulty || "Normal"})`}
                      </p>
                      <p className="text-xs text-[var(--mk-ink-soft)] font-medium">
                        {`Played ${m.playerColor}, `}
                        {new Date(m.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                      </p>
                    </div>
                    <p className="shrink-0 text-right text-sm font-black tabular-nums text-[var(--mk-ink)]">
                      {m.ratingAfter ?? <span className="text-xs font-bold text-[var(--mk-ink-soft)]">Unrated</span>}
                      {delta !== null && (
                        <span className={`ml-2 text-xs ${delta >= 0 ? "text-[var(--mk-good)]" : "text-[var(--mk-bad)]"}`}>
                          {delta >= 0 ? `+${delta}` : delta}
                        </span>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="py-8 text-sm font-medium text-[var(--mk-ink-soft)]">
              No games recorded yet. <Link href="/play" className="mk-link font-bold">Play your first one</Link>.
            </p>
          )}
        </section>

        <section className="camp-card-canvas p-6 sm:p-7">
          <h2 className="text-lg font-black text-[var(--mk-ink)] mb-1.5">Account email</h2>
          <p className="text-sm text-[var(--mk-ink-soft)] font-medium mb-4">
            A verified address lets you recover the account if you forget your password.
          </p>
          <p className="text-sm font-black text-[var(--mk-ink)] break-words">{user.email}</p>
          <p className={`mt-0.5 text-xs font-bold ${user.emailVerified ? "text-[var(--mk-good)]" : "text-[var(--mk-link)]"}`}>
            {user.emailVerified ? "Verified" : "Not verified yet"}
          </p>

          {!user.emailVerified && (
            <div className="mt-5" aria-live="polite">
              <button
                type="button"
                onClick={handleVerifyEmail}
                disabled={verifyStatus === "sending" || verifyStatus === "sent"}
                className="w-full camp-btn camp-btn-yellow min-h-[46px] text-sm"
              >
                {verifyStatus === "sending" ? "Sending link…" : verifyStatus === "sent" ? "Link sent" : "Send verification email"}
              </button>
              {verifyStatus === "sent" && (
                <p className="text-xs text-[var(--mk-good)] font-bold mt-2">Check your inbox for the confirmation link.</p>
              )}
              {verifyStatus === "error" && (
                <p className="text-xs text-[var(--mk-bad)] font-bold mt-2">
                  Could not send the email. Please try again shortly.
                </p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
