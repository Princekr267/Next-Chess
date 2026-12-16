"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { http } from "@/lib/http";
import { Play } from "lucide-react";
import { Crystal } from "@/components/festive/Crystal";
import { useFestiveState } from "@/components/festive/useFestiveState";
import { SunDropLoader, SunTile } from "@/components/themes/SunTile";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { SlidingTabGroup } from "@/components/ui/SlidingTabGroup";
import { THEME_VOICES } from "@/lib/themes/voice";

interface Match {
  id: number;
  opponentType: "local" | "bot" | "friend";
  botDifficulty: string | null;
  playerColor: "white" | "black";
  player2Name: string | null;
  result: "win" | "loss" | "draw";
  ratingBefore: number | null;
  ratingAfter: number | null;
  openingName: string | null;
  moveCount: number | null;
  resultReason: string | null;
  hasPgn: boolean;
  createdAt: string;
}

function ResultBadge({ result }: { result: Match["result"] }) {
  const map = {
    win: { label: "Victory", cls: "bg-emerald-400 text-emerald-950 border-emerald-700", icon: "🏆" },
    loss: { label: "Defeat", cls: "bg-rose-500 text-white border-rose-800", icon: "💀" },
    draw: { label: "Draw", cls: "bg-amber-400 text-black border-amber-700", icon: "🤝" },
  } as const;
  const { label, cls, icon } = map[result];
  return (
    <span className={`camp-badge ${cls} text-[11px] px-3 py-1 shadow-[2px_2px_0px_#000000]`}>
      {icon} {label}
    </span>
  );
}

function ColorPip({ color }: { color: Match["playerColor"] }) {
  return (
    <span className="flex items-center gap-1.5 text-xs font-bold text-slate-300">
      <span
        className={`w-4 h-4 rounded-full ${
          color === "white" ? "bg-amber-200" : "bg-slate-700"
        }`}
        style={{ boxShadow: "1px 2px 4px rgba(28,18,6,0.3), inset -1px -1px 2px rgba(28,18,6,0.2), inset 1px 1px 2px rgba(255,215,140,0.35)" }}
      />
      {color === "white" ? "White" : "Black"}
    </span>
  );
}

function RatingDelta({ before, after }: { before: number; after: number }) {
  const delta = after - before;
  const positive = delta >= 0;
  return (
    <div className="flex items-center gap-1.5 text-xs font-black">
      <span className="text-slate-400">{before}</span>
      <span className="text-slate-600">→</span>
      <span className={positive ? "text-emerald-400" : "text-rose-400"}>{after}</span>
      <span
        className={`text-[11px] px-1.5 py-0.5 rounded-full border font-black ${
          positive
            ? "bg-emerald-900/60 border-emerald-700 text-emerald-400"
            : "bg-rose-900/60 border-rose-700 text-rose-400"
        }`}
      >
        {positive ? "+" : ""}
        {delta}
      </span>
    </div>
  );
}

function formatDate(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function HistoryPage() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const requestIdRef = useRef(0);
  const { isMounted, isActive } = useFestiveState();
  const winterActive = isMounted && isActive;
  const themeCtx = useThemeOptional();
  const summerActive = Boolean(themeCtx?.isMounted && themeCtx.themeId === "summer");

  const fetchHistory = useCallback(async (signal?: AbortSignal) => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setError(null);
    try {
      const { data } = await http.get<{ matches?: Match[] }>("/api/matches", {
        timeoutMs: 10_000,
        signal,
      });
      if (reqId !== requestIdRef.current) return;
      setMatches(data.matches ?? []);
      setLoading(false);
    } catch (err: unknown) {
      if (reqId !== requestIdRef.current) return;
      if (err instanceof DOMException && err.name === "AbortError") {
        // Explicit user navigation / unmount abort only
        return;
      }
      const status =
        typeof err === "object" &&
        err !== null &&
        "response" in err &&
        typeof (err as { response?: { status?: number } }).response?.status === "number"
          ? (err as { response: { status: number } }).response.status
          : null;
      setError(status === 401 ? "not-signed-in" : "failed");
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    queueMicrotask(() => {
      void fetchHistory(controller.signal);
    });
    return () => controller.abort();
  }, [fetchHistory]);

  // ---- Filters and pagination ----
  const [resultFilter, setResultFilter] = useState<"all" | "win" | "loss" | "draw">("all");
  const [opponentFilter, setOpponentFilter] = useState<"all" | "local" | "bot" | "friend">("all");
  const [currentPage, setCurrentPage] = useState(1);
  const PAGE_SIZE = 8;

  // Filter matches
  const filteredMatches = matches.filter((m) => {
    if (resultFilter !== "all" && m.result !== resultFilter) return false;
    if (opponentFilter !== "all" && m.opponentType !== opponentFilter) return false;
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filteredMatches.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedMatches = filteredMatches.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const handleResultFilterChange = (filter: "all" | "win" | "loss" | "draw") => {
    setResultFilter(filter);
    setCurrentPage(1);
  };

  const handleOpponentFilterChange = (filter: "all" | "local" | "bot" | "friend") => {
    setOpponentFilter(filter);
    setCurrentPage(1);
  };

  // ---- Derived stats ----
  const wins = matches.filter((m) => m.result === "win").length;
  const losses = matches.filter((m) => m.result === "loss").length;
  const draws = matches.filter((m) => m.result === "draw").length;
  const total = matches.length;
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
  const latestRatedMatch = matches.find(
    (m) => m.ratingAfter != null || m.ratingBefore != null,
  );
  const latestRating =
    latestRatedMatch?.ratingAfter ?? latestRatedMatch?.ratingBefore ?? null;

  return (
    <main className="min-h-[calc(100vh-130px)] px-4 py-10 max-w-4xl mx-auto w-full">

      {/* ── Page Header ── */}
      <div className="mb-8 text-center">
        <span className="camp-badge camp-badge-yellow mb-3 shadow-[2px_2px_0px_#000000]">
          📜 MATCH RECORDS
        </span>
        <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white mt-2 clay-fade-in motion-reduce:animate-none">
          Your Battle History
        </h1>
        <p className="text-slate-400 text-sm mt-1.5 font-medium">
          Every game recorded, every rating point tracked.
        </p>
      </div>

      {/* ── Loading ── */}
      {loading && (
        <div className="flex flex-col items-center justify-center py-20 gap-4">
          {summerActive ? (
            <div className="w-12 h-12 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--surface-panel-border)] flex items-center justify-center">
              <SunDropLoader size={34} />
            </div>
          ) : winterActive ? (
            <div className="w-12 h-12 rounded-2xl bg-[#2F3A42] border border-[#DCE8F0]/30 flex items-center justify-center text-[#DCE8F0]">
              <Crystal seed="history-loading" spin size={32} />
            </div>
          ) : (
            <div
              className="w-12 h-12 rounded-2xl bg-amber-200 flex items-center justify-center text-2xl animate-bounce motion-reduce:animate-none"
              style={{ boxShadow: "4px 4px 10px rgba(28,18,6,0.4), inset -3px -3px 7px rgba(28,18,6,0.25), inset 3px 3px 7px rgba(255,215,140,0.5)" }}
            >
              ♟
            </div>
          )}
          <span className="text-slate-300 text-sm font-bold uppercase tracking-wider">
            {summerActive ? THEME_VOICES.summer.loadingHistory : "Loading matches…"}
          </span>
        </div>
      )}

      {/* ── Not signed in ── */}
      {!loading && error === "not-signed-in" && (
        <div className="camp-card-canvas p-8 text-center max-w-md mx-auto">
          <div className="text-4xl mb-3">🔐</div>
          <h2 className="text-xl font-black text-gray-900 mb-2">Sign In to View History</h2>
          <p className="text-gray-600 text-sm mb-5 font-medium">
            Your match history is private. Sign in to access your records.
          </p>
          <Link href="/sign-in" className="camp-btn camp-btn-yellow text-sm py-2 px-6 font-black shadow-[3px_3px_0px_#000]">
            Sign In
          </Link>
        </div>
      )}

      {/* ── Generic error ── */}
      {!loading && error === "failed" && (
        <div className="camp-card-canvas p-8 text-center max-w-md mx-auto">
          <div className="text-4xl mb-3">⚠️</div>
          <h2 className="text-xl font-black text-gray-900 mb-2">Failed to Load</h2>
          <p className="text-gray-600 text-sm font-medium mb-5">
            Couldn&apos;t fetch your match history within 10 seconds. Check your connection and try again.
          </p>
          <button
            type="button"
            onClick={() => void fetchHistory()}
            className="camp-btn camp-btn-yellow min-h-[44px] text-sm py-2 px-6 font-black"
          >
            Retry
          </button>
        </div>
      )}

      {/* ── Loaded ── */}
      {!loading && !error && (
        <>
          {/* Stats Bar */}
          {total > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8 clay-fade-in motion-reduce:animate-none">
              {[
                { label: "Matches", value: total, cls: "text-white" },
                { label: "Wins", value: wins, cls: "text-emerald-400" },
                { label: "Losses", value: losses, cls: "text-rose-400" },
                { label: "Win Rate", value: `${winRate}%`, cls: "text-amber-400" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="camp-card-dark rounded-2xl px-4 py-3 text-center"
                >
                  <div className={`text-2xl font-black ${stat.cls}`}>{stat.value}</div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Current Rating */}
          {latestRating != null && (
            <div
              className="flex items-center gap-3 mb-6 px-4 py-3 rounded-2xl bg-amber-950/40 clay-fade-in motion-reduce:animate-none"
              style={{ boxShadow: "4px 4px 12px rgba(28,18,6,0.45), inset -3px -3px 8px rgba(28,18,6,0.3), inset 3px 3px 8px rgba(255,210,130,0.08)" }}
            >
              <span className="w-9 h-9 rounded-xl bg-amber-200 flex items-center justify-center text-amber-900 font-black text-sm shrink-0"
                style={{ boxShadow: "3px 3px 8px rgba(28,18,6,0.4), inset -2px -2px 5px rgba(28,18,6,0.25), inset 2px 2px 5px rgba(255,215,140,0.5)" }}
              >
                ⭐
              </span>
              <div>
                <div className="text-[11px] font-black uppercase tracking-wider text-slate-400">
                  Current Elo Rating
                </div>
                <div className="text-xl font-black text-amber-300">{latestRating}</div>
              </div>
            </div>
          )}

          {/* Empty state */}
          {matches.length === 0 && (
            <div className="camp-card-canvas p-10 text-center max-w-md mx-auto">
              {summerActive ? (
                <div className="w-14 h-14 rounded-2xl bg-[var(--surface-well)] flex items-center justify-center mx-auto mb-3 text-[var(--ink-warm-accent)]">
                  <SunTile size={34} />
                </div>
              ) : winterActive ? (
                <Crystal
                  seed="history-empty"
                  depth={2}
                  size={44}
                  className="text-[#2B4657] mx-auto mb-3"
                />
              ) : (
                <div className="text-5xl mb-4">♟</div>
              )}
              <h2 className="text-xl font-black text-gray-900 mb-2">
                {summerActive ? THEME_VOICES.summer.emptyHistory : "No Matches Yet"}
              </h2>
              <p className="text-gray-600 text-sm mb-5 font-medium leading-relaxed">
                Play your first game to start building your match record.
              </p>
              <Link
                href="/modes"
                className="camp-btn camp-btn-ember text-sm py-2 px-6 font-black shadow-[3px_3px_0px_#000]"
              >
                Play Now →
              </Link>
            </div>
          )}

          {/* Filters & Match List */}
          {matches.length > 0 && (
            <div>
              {/* ── Filters Bar ── */}
              <div
                className="mb-6 p-4 rounded-2xl bg-amber-950/40 border border-amber-900/30 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                style={{
                  boxShadow:
                    "4px 4px 12px rgba(28,18,6,0.35), inset -2px -2px 6px rgba(28,18,6,0.2), inset 2px 2px 6px rgba(255,210,130,0.06)",
                }}
              >
                {/* Result Filter Tabs */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Result:
                  </span>
                  <SlidingTabGroup
                    activeKey={resultFilter}
                    layoutKey={matches.length}
                    variant="chips"
                    role="group"
                    aria-label="Filter matches by result"
                    className="flex items-center gap-1.5 flex-wrap"
                  >
                    {(
                      [
                        { id: "all", label: `All (${matches.length})` },
                        { id: "win", label: `Wins (${wins})` },
                        { id: "loss", label: `Losses (${losses})` },
                        { id: "draw", label: `Draws (${draws})` },
                      ] as const
                    ).map((tab) => {
                      const isActive = resultFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          data-slide-key={tab.id}
                          data-slide-active={isActive ? "true" : "false"}
                          aria-pressed={isActive}
                          onClick={() => handleResultFilterChange(tab.id)}
                          className={`text-xs font-black px-3 py-1.5 min-h-[36px] rounded-xl transition-colors ${
                            isActive
                              ? "bg-amber-300 text-amber-950 shadow-[2px_2px_0px_#000]"
                              : "bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </SlidingTabGroup>
                </div>

                {/* Opponent Filter Tabs */}
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                    Mode:
                  </span>
                  <SlidingTabGroup
                    activeKey={opponentFilter}
                    variant="chips"
                    role="group"
                    aria-label="Filter matches by mode"
                    className="flex items-center gap-1.5 flex-wrap"
                  >
                    {(
                      [
                        { id: "all", label: "All Modes" },
                        { id: "local", label: "Local" },
                        { id: "bot", label: "Bot" },
                        { id: "friend", label: "Friend" },
                      ] as const
                    ).map((tab) => {
                      const isActive = opponentFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          data-slide-key={tab.id}
                          data-slide-active={isActive ? "true" : "false"}
                          aria-pressed={isActive}
                          onClick={() => handleOpponentFilterChange(tab.id)}
                          className={`text-xs font-black px-3 py-1.5 min-h-[36px] rounded-xl transition-colors ${
                            isActive
                              ? "bg-amber-300 text-amber-950 shadow-[2px_2px_0px_#000]"
                              : "bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700"
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </SlidingTabGroup>
                </div>
              </div>

              {/* Match Count Indicator */}
              <div className="flex items-center justify-between text-xs text-slate-400 font-bold mb-3 px-1">
                <span>
                  Showing{" "}
                  <strong className="text-amber-300">
                    {filteredMatches.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                    {Math.min(safePage * PAGE_SIZE, filteredMatches.length)}
                  </strong>{" "}
                  of <strong className="text-white">{filteredMatches.length}</strong> matches
                  {(resultFilter !== "all" || opponentFilter !== "all") && (
                    <span className="text-amber-400/80 ml-1.5 font-medium">(Filtered)</span>
                  )}
                </span>

                {(resultFilter !== "all" || opponentFilter !== "all") && (
                  <button
                    type="button"
                    onClick={() => {
                      setResultFilter("all");
                      setOpponentFilter("all");
                      setCurrentPage(1);
                    }}
                    className="text-[11px] text-amber-400 hover:text-amber-200 underline font-extrabold"
                  >
                    Reset Filters
                  </button>
                )}
              </div>

              {/* Zero Filtered Results */}
              {filteredMatches.length === 0 && (
                <div className="camp-card-dark p-8 text-center rounded-2xl my-4">
                  {winterActive ? (
                    <Crystal
                      seed="history-filter-empty"
                      depth={2}
                      size={36}
                      className="text-[#DCE8F0] mx-auto mb-2"
                    />
                  ) : (
                    <div className="text-3xl mb-2">🔍</div>
                  )}
                  <h3 className="text-base font-black text-white mb-1">No Matches Found</h3>
                  <p className="text-xs text-slate-400 mb-4">
                    No games match the current filter criteria.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setResultFilter("all");
                      setOpponentFilter("all");
                      setCurrentPage(1);
                    }}
                    className="camp-btn camp-btn-yellow text-xs py-1.5 px-4 font-black"
                  >
                    Clear Filters
                  </button>
                </div>
              )}

              {/* Paginated Match List */}
              {paginatedMatches.length > 0 && (
                <div className="flex flex-col gap-3">
                  {paginatedMatches.map((match, i) => (
                    <div
                      key={match.id}
                      style={{
                        animationDelay: `${i * 30}ms`,
                        boxShadow:
                          "4px 4px 12px rgba(28,18,6,0.45), inset -3px -3px 8px rgba(28,18,6,0.3), inset 3px 3px 8px rgba(255,210,130,0.06)",
                      }}
                      className={`clay-fade-in motion-reduce:animate-none relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl px-4 py-3.5 transition-transform hover:-translate-y-0.5 ${
                        match.result === "win"
                          ? "bg-emerald-950/40"
                          : match.result === "loss"
                          ? "bg-rose-950/40"
                          : "bg-slate-800/60"
                      }`}
                    >
                      {/* Left: result + opponent */}
                      <div className="flex items-center gap-3 min-w-0">
                        {/* Result icon */}
                        <div
                          className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center text-xl ${
                            match.result === "win"
                              ? "bg-emerald-400"
                              : match.result === "loss"
                              ? "bg-rose-500"
                              : "bg-amber-300"
                          }`}
                          style={{
                            boxShadow:
                              "3px 3px 8px rgba(28,18,6,0.4), inset -2px -2px 5px rgba(28,18,6,0.25), inset 2px 2px 5px rgba(255,215,140,0.4)",
                          }}
                        >
                          {match.result === "win" ? "🏆" : match.result === "loss" ? "💀" : "🤝"}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <ResultBadge result={match.result} />
                            {match.opponentType === "bot" && (
                              <span className="camp-badge camp-badge-orange text-[10px] px-2">
                                🤖 Bot{match.botDifficulty ? ` · ${match.botDifficulty}` : ""}
                              </span>
                            )}
                            {match.opponentType === "local" && (
                              <span className="camp-badge camp-badge-teal text-[10px] px-2">
                                🏠 Local
                              </span>
                            )}
                            {match.opponentType === "friend" && (
                              <span className="camp-badge camp-badge-violet text-[10px] px-2">
                                ⚔️ Friend Duel
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                            <ColorPip color={match.playerColor} />
                            {match.player2Name && (
                              <span className="text-xs text-slate-400 font-medium truncate max-w-[120px]">
                                vs {match.player2Name}
                              </span>
                            )}
                            <span className="text-[10px] text-slate-500 font-medium">
                              {formatDate(match.createdAt)}
                            </span>
                          </div>

                          {(match.openingName || match.moveCount != null) && (
                            <div className="flex items-center gap-2 mt-1.5 flex-wrap text-[11px] font-bold">
                              {match.openingName && (
                                <span className="camp-badge camp-badge-yellow !text-[10px] !py-0.5 !px-2 max-w-[240px] truncate">
                                  {match.openingName}
                                </span>
                              )}
                              {match.moveCount != null && match.moveCount > 0 && (
                                <span className="text-slate-300/80 font-mono text-[11px]">
                                  {Math.ceil(match.moveCount / 2)}{" "}
                                  {Math.ceil(match.moveCount / 2) === 1 ? "move" : "moves"}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Right: Rating change + optional Replay CTA */}
                      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <div className="sm:text-right">
                          {match.ratingBefore != null && match.ratingAfter != null ? (
                            <RatingDelta before={match.ratingBefore} after={match.ratingAfter} />
                          ) : (
                            <span className="text-[10px] text-slate-600 font-medium italic">
                              Unrated
                            </span>
                          )}
                        </div>
                        {match.hasPgn && (
                          <Link
                            href={`/history/${match.id}`}
                            className="camp-btn camp-btn-yellow min-h-[44px] !py-2 !px-3.5 !text-xs font-black inline-flex items-center gap-1.5 shrink-0"
                          >
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Replay</span>
                          </Link>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* ── Pagination Bar ── */}
              {totalPages > 1 && (
                <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="camp-btn camp-btn-slate text-xs py-1.5 px-3 font-black disabled:opacity-40"
                  >
                    ← Prev
                  </button>

                  {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => {
                    const isActive = pageNum === safePage;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`w-8 h-8 rounded-xl text-xs font-black transition-all ${
                          isActive
                            ? "camp-btn camp-btn-yellow scale-105"
                            : "camp-btn camp-btn-slate opacity-80 hover:opacity-100"
                        }`}
                        style={{ padding: 0 }}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="camp-btn camp-btn-slate text-xs py-1.5 px-3 font-black disabled:opacity-40"
                  >
                    Next →
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Footer CTA */}
          {matches.length > 0 && (
            <div className="mt-10 text-center">
              <Link
                href="/modes"
                className="text-xs font-black text-amber-300 hover:text-white transition-colors inline-flex items-center gap-1.5 uppercase tracking-wider"
              >
                <span>♟</span>
                <span>Play Another Match</span>
              </Link>
            </div>
          )}
        </>
      )}
    </main>
  );
}