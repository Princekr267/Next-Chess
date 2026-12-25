"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useParams } from "next/navigation";
import { http } from "@/lib/http";
import { ArrowLeft, BookOpen, Sparkles } from "lucide-react";
import { authClient } from "@/lib/auth-client";
import type { ReplayMatchData } from "@/components/chess/MatchReplayBoard";
import type { GameAnalysisResult } from "@/lib/analysis/types";
import type { CoachReportsMap } from "@/lib/coach/types";
import { formatResultReasonLabel } from "@/lib/match-replay";

interface LoadedReplayMatch extends ReplayMatchData {
  analysis: GameAnalysisResult | null;
  coachReports?: CoachReportsMap | null;
}

const DynamicMatchReplayBoard = dynamic(
  () =>
    import("@/components/chess/MatchReplayBoard").then((mod) => mod.MatchReplayBoard),
  {
    ssr: false,
    loading: () => (
      <div className="camp-card-dark rounded-2xl p-8 text-center text-sm font-bold text-amber-200/80">
        Loading interactive replay board…
      </div>
    ),
  },
);

const DynamicAnalysisView = dynamic(
  () =>
    import("@/components/chess/AnalysisView").then((mod) => mod.AnalysisView),
  {
    ssr: false,
    loading: () => (
      <div className="camp-card-dark rounded-2xl p-8 text-center text-sm font-bold text-amber-200/80">
        Loading post-game analysis…
      </div>
    ),
  },
);

function formatReplayDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MatchReplayPage() {
  const params = useParams<{ id: string }>();
  const matchId = params?.id ?? "";
  const { data: session } = authClient.useSession();

  const [match, setMatch] = useState<LoadedReplayMatch | null>(null);
  const [viewMode, setViewMode] = useState<"replay" | "analysis">("replay");
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<
    "not-signed-in" | "not-found" | "failed" | null
  >(null);

  useEffect(() => {
    let cancelled = false;
    async function loadMatch() {
      if (!matchId) return;
      setLoading(true);
      setErrorState(null);
      try {
        const { data } = await http.get<{ match: LoadedReplayMatch }>(
          `/api/matches/${encodeURIComponent(matchId)}`,
        );
        if (!cancelled) {
          const loaded = data.match ?? null;
          setMatch(loaded);
          if (loaded?.analysis && loaded.pgn) {
            setViewMode("analysis");
          } else {
            setViewMode("replay");
          }
        }
      } catch (err: unknown) {
        if (cancelled) return;
        const status =
          typeof err === "object" &&
          err !== null &&
          "response" in err &&
          typeof (err as { response?: { status?: number } }).response?.status === "number"
            ? (err as { response: { status: number } }).response.status
            : null;
        if (status === 401) {
          setErrorState("not-signed-in");
        } else if (status === 404) {
          setErrorState("not-found");
        } else {
          setErrorState("failed");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void loadMatch();
    return () => {
      cancelled = true;
    };
  }, [matchId]);

  const reasonLabel = formatResultReasonLabel(match?.resultReason);
  const opponentLabel =
    match?.player2Name ||
    (match?.opponentType === "bot"
      ? `Base Bot${match.botDifficulty ? ` (${match.botDifficulty})` : ""}`
      : match?.opponentType === "friend"
        ? "Friend"
        : "Opponent");

  return (
    <main className="min-h-[calc(100vh-130px)] px-3 sm:px-4 py-6 sm:py-8 max-w-5xl mx-auto w-full overflow-x-hidden">
      {/* Top Navigation */}
      <div className="mb-5 flex items-center justify-between gap-2 flex-wrap">
        <Link
          href="/history"
          className="camp-btn camp-btn-slate min-h-[44px] !py-2 !px-4 !text-xs font-black inline-flex items-center gap-1.5"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to History</span>
        </Link>

        {!loading && !errorState && match?.pgn && match.pgn.trim() && viewMode === "replay" && (
          <button
            type="button"
            onClick={() => setViewMode("analysis")}
            className="camp-btn camp-btn-yellow min-h-[44px] !py-2 !px-4 !text-xs font-black inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>{match.analysis ? "View Analysis" : "Analyze Game"}</span>
          </button>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <div className="camp-card-dark rounded-2xl p-10 text-center">
          <div className="text-sm font-black uppercase tracking-wider text-slate-300">
            Loading match replay…
          </div>
        </div>
      )}

      {/* Auth / Error States */}
      {!loading && errorState === "not-signed-in" && (
        <div className="camp-card-canvas p-8 text-center max-w-md mx-auto">
          <h1 className="text-xl font-black text-gray-900 mb-2">Sign In Required</h1>
          <p className="text-gray-700 text-sm font-medium mb-5">
            Sign in to view replays from your private match history.
          </p>
          <Link
            href="/sign-in"
            className="camp-btn camp-btn-yellow min-h-[44px] !py-2.5 !px-6 !text-sm font-black inline-flex items-center"
          >
            Sign In
          </Link>
        </div>
      )}

      {!loading && errorState === "not-found" && (
        <div className="camp-card-canvas p-8 text-center max-w-md mx-auto">
          <h1 className="text-xl font-black text-gray-900 mb-2">Match Not Found</h1>
          <p className="text-gray-700 text-sm font-medium mb-5">
            This match could not be found or belongs to another account.
          </p>
          <Link
            href="/history"
            className="camp-btn camp-btn-yellow min-h-[44px] !py-2.5 !px-6 !text-sm font-black inline-flex items-center"
          >
            Return to History
          </Link>
        </div>
      )}

      {!loading && errorState === "failed" && (
        <div className="camp-card-canvas p-8 text-center max-w-md mx-auto">
          <h1 className="text-xl font-black text-gray-900 mb-2">Unable to Load Match</h1>
          <p className="text-gray-700 text-sm font-medium">
            Something went wrong loading this replay. Try refreshing the page.
          </p>
        </div>
      )}

      {/* Loaded Match */}
      {!loading && !errorState && match && (
        <div className="flex flex-col gap-6">
          {/* Header Summary Card */}
          <header className="camp-card-dark rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-col gap-2 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className={`camp-badge text-xs px-3 py-1 ${
                    match.result === "win"
                      ? "camp-badge-teal"
                      : match.result === "loss"
                        ? "camp-badge-red"
                        : "camp-badge-yellow"
                  }`}
                >
                  {match.result === "win"
                    ? "Victory"
                    : match.result === "loss"
                      ? "Defeat"
                      : "Draw"}
                </span>

                <span
                  className={`camp-badge text-[11px] px-2.5 ${
                    match.opponentType === "bot"
                      ? "camp-badge-orange"
                      : match.opponentType === "friend"
                        ? "camp-badge-violet"
                        : "camp-badge-teal"
                  }`}
                >
                  {match.opponentType === "bot"
                    ? `🤖 Bot${match.botDifficulty ? ` · ${match.botDifficulty}` : ""}`
                    : match.opponentType === "friend"
                      ? "⚔️ Friend Duel"
                      : "🏠 Local"}
                </span>

                {reasonLabel && (
                  <span className="camp-badge camp-badge-slate text-[11px] px-2.5">
                    {reasonLabel}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 flex-wrap text-xs sm:text-sm text-amber-100 font-bold">
                <span>
                  Played as {match.playerColor === "white" ? "White" : "Black"}
                  {match.player2Name ? ` vs ${match.player2Name}` : ""}
                </span>
                <span className="text-slate-400 font-medium text-xs">
                  {formatReplayDate(match.createdAt)}
                </span>
              </div>

              {match.openingName && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="camp-badge camp-badge-yellow !text-xs !py-0.5 !px-2.5 inline-flex items-center gap-1.5 max-w-full">
                    <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {match.openingName}
                      {match.openingEco ? ` · ${match.openingEco}` : ""}
                    </span>
                  </span>
                </div>
              )}
            </div>

            {/* Rating Delta / Unrated */}
            <div className="shrink-0 sm:text-right">
              {match.ratingBefore != null && match.ratingAfter != null ? (
                <div className="inline-flex items-center gap-1.5 text-sm font-black mk-row px-3 py-1.5 tabular-nums">
                  <span className="text-[var(--ink-dark-muted)]">{match.ratingBefore}</span>
                  <span className="text-[var(--ink-dark-muted)]">→</span>
                  <span
                    className={
                      match.ratingAfter >= match.ratingBefore
                        ? "mk-on-dark-good"
                        : "mk-on-dark-bad"
                    }
                  >
                    {match.ratingAfter}
                  </span>
                  <span className="text-xs text-[var(--ink-dark-muted)]">
                    ({match.ratingAfter >= match.ratingBefore ? "+" : ""}
                    {match.ratingAfter - match.ratingBefore})
                  </span>
                </div>
              ) : (
                <span className="text-xs font-bold text-slate-400 italic">Unrated</span>
              )}
            </div>
          </header>

          {/* Missing PGN Friendly State OR Active View (Analysis / Replay) */}
          {!match.pgn || !match.pgn.trim() ? (
            <div className="camp-card-canvas p-8 text-center max-w-lg mx-auto w-full">
              <h2 className="text-lg font-black text-gray-900 mb-2">
                Moves weren&apos;t saved for this game
              </h2>
              <p className="text-sm text-gray-700 font-medium mb-5">
                This match was recorded without move notation, so replay and computer analysis are unavailable.
              </p>
              <Link
                href="/history"
                className="camp-btn camp-btn-yellow min-h-[44px] !py-2.5 !px-5 !text-xs font-black inline-flex items-center"
              >
                Back to History
              </Link>
            </div>
          ) : viewMode === "analysis" ? (
            <DynamicAnalysisView
              pgn={match.pgn}
              playerColor={match.playerColor}
              playerName={session?.user?.name}
              opponentName={opponentLabel}
              initialAnalysis={match.analysis}
              matchId={match.id}
              canPersist={Boolean(session?.user)}
              result={match.result}
              resultReason={match.resultReason}
              openingEco={match.openingEco}
              openingName={match.openingName}
              initialCoachReports={match.coachReports ?? null}
              onCoachReportSaved={(savedReport) =>
                setMatch((prev) =>
                  prev
                    ? {
                        ...prev,
                        coachReports: {
                          ...(prev.coachReports ?? {}),
                          [savedReport.cacheKey]: savedReport,
                        },
                      }
                    : prev,
                )
              }
              onAnalysisSaved={(saved) =>
                setMatch((prev) => (prev ? { ...prev, analysis: saved } : prev))
              }
              onSwitchToReplay={() => setViewMode("replay")}
            />
          ) : (
            <DynamicMatchReplayBoard
              match={match}
              playerName={session?.user?.name}
            />
          )}
        </div>
      )}
    </main>
  );
}
