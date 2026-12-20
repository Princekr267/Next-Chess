"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  Brain,
  CheckCircle2,
  Flame,
  GraduationCap,
  Play,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
} from "lucide-react";
import {
  DIFFICULTY_META,
  formatThemeLabel,
  getAllPuzzles,
  getPuzzleById,
  getPuzzleCountsByDifficulty,
  getPuzzlesByDifficulty,
} from "@/lib/puzzles/catalog";
import { getWeakThemes, recommendNextPuzzle } from "@/lib/puzzles/recommender";
import { getRatingForMode, getStreakForMode } from "@/lib/puzzles/storage";
import {
  PUZZLE_DIFFICULTIES,
  type PuzzleDifficulty,
  type PuzzleItem,
} from "@/lib/puzzles/types";
import { SlidingTabGroup } from "@/components/ui/SlidingTabGroup";
import { usePuzzleState } from "./usePuzzleState";

type HubTab = "practice" | "saved";

export function PuzzleHubClient() {
  const {
    state,
    loading,
    preferredDifficulty,
    setPreferredDifficulty,
    preferredMode,
    setPreferredMode,
    toggleSave,
  } = usePuzzleState();

  const [activeTab, setActiveTab] = useState<HubTab>("practice");
  const [themeFilter, setThemeFilter] = useState<string>("all");

  const activeRating = getRatingForMode(state, preferredMode);
  const activeStreak = getStreakForMode(state, preferredMode);
  const activeSolvedCount =
    preferredMode === "independent"
      ? state.independentSolvedCount
      : state.coachSolvedCount;
  const weakThemes = useMemo(
    () => Array.from(getWeakThemes(state.themeStats)),
    [state.themeStats],
  );

  const counts = useMemo(() => getPuzzleCountsByDifficulty(), []);
  const totalPuzzles = useMemo(() => getAllPuzzles().length, []);

  const solvedIds = useMemo(() => {
    const set = new Set<string>();
    for (const [id, rec] of Object.entries(state.progressById)) {
      if (rec.status === "solved") set.add(id);
    }
    return set;
  }, [state.progressById]);

  const solvedByDifficulty = useMemo(() => {
    const result: Record<PuzzleDifficulty, number> = {
      beginner: 0,
      intermediate: 0,
      advanced: 0,
    };
    for (const id of solvedIds) {
      const p = getPuzzleById(id);
      if (p) result[p.difficulty] += 1;
    }
    return result;
  }, [solvedIds]);

  const recommendation = useMemo(
    () =>
      recommendNextPuzzle({
        preferredDifficulty,
        userPuzzleRating: activeRating,
        streak: activeStreak,
        solvedIds,
        themeStats: state.themeStats,
      }),
    [preferredDifficulty, activeRating, activeStreak, solvedIds, state.themeStats],
  );

  const tierPuzzles = useMemo(
    () => getPuzzlesByDifficulty(preferredDifficulty),
    [preferredDifficulty],
  );

  const availableThemes = useMemo(() => {
    const freq = new Map<string, number>();
    for (const p of tierPuzzles) {
      for (const t of p.themes) {
        freq.set(t, (freq.get(t) ?? 0) + 1);
      }
    }
    return Array.from(freq.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([t]) => t);
  }, [tierPuzzles]);

  const filteredTierPuzzles = useMemo(() => {
    if (themeFilter === "all") return tierPuzzles;
    return tierPuzzles.filter((p) => p.themes.includes(themeFilter));
  }, [tierPuzzles, themeFilter]);

  const savedPuzzles = useMemo(() => {
    const list: PuzzleItem[] = [];
    for (const id of state.savedIds) {
      const p = getPuzzleById(id);
      if (p) list.push(p);
    }
    return list;
  }, [state.savedIds]);

  return (
    <main className="min-h-[calc(100vh-130px)] w-full max-w-6xl mx-auto px-4 py-8 sm:py-10">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
        <div>
          <span className="camp-badge camp-badge-yellow mb-3">
            Lichess Curated Tactics
          </span>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-[var(--ink-light)]">
            Puzzle Hub
          </h1>
          <p className="text-sm sm:text-base text-[var(--ink-dark-muted)] mt-1.5 max-w-xl font-medium">
            Sharpen your tactical vision with {totalPuzzles} curated puzzles from the Lichess database, organized by rating and adapted to your progress.
          </p>
        </div>

        {/* Performance Stats Strip */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="px-4 py-2.5 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 flex items-center gap-2.5 shadow-sm">
            <TrendingUp className="w-4 h-4 text-[var(--ink-gold)]" aria-hidden="true" />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-dark-muted)]">
                {preferredMode === "coach" ? "Coach Rating" : "Independent Rating"}
              </div>
              <div className="text-base font-black text-[var(--ink-light)]">
                {loading ? "—" : activeRating}
              </div>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 flex items-center gap-2.5 shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-dark-muted)]">
                Solved ({preferredMode === "coach" ? "Coach" : "Solo"})
              </div>
              <div className="text-base font-black text-[var(--ink-light)]">
                {loading ? "—" : `${activeSolvedCount} / ${totalPuzzles}`}
              </div>
            </div>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 flex items-center gap-2.5 shadow-sm">
            <Flame className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--ink-dark-muted)]">
                Streak
              </div>
              <div className="text-base font-black text-[var(--ink-light)]">
                {loading ? "—" : activeStreak}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Hub Tabs: Practice Puzzles | Saved Puzzles */}
      <div className="mb-8 flex items-center justify-between flex-wrap gap-4">
        <SlidingTabGroup
          activeKey={activeTab}
          variant="clay"
          className="inline-flex p-1 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40"
        >
          <button
            type="button"
            data-slide-key="practice"
            onClick={() => setActiveTab("practice")}
            className={`relative z-10 px-5 py-2 rounded-xl text-sm font-black transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === "practice"
                ? "text-[var(--ink-warm-accent)]"
                : "text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)]"
            }`}
          >
            <Target className="w-4 h-4" aria-hidden="true" />
            <span>Practice Puzzles</span>
          </button>
          <button
            type="button"
            data-slide-key="saved"
            onClick={() => setActiveTab("saved")}
            className={`relative z-10 px-5 py-2 rounded-xl text-sm font-black transition-colors cursor-pointer flex items-center gap-2 ${
              activeTab === "saved"
                ? "text-[var(--ink-warm-accent)]"
                : "text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)]"
            }`}
          >
            <Bookmark className="w-4 h-4" aria-hidden="true" />
            <span>Saved Puzzles ({savedPuzzles.length})</span>
          </button>
        </SlidingTabGroup>
      </div>

      {activeTab === "practice" ? (
        <div className="space-y-8">
          {/* Step 1: Solving Mode (Independent vs Coach Mode) */}
          <section aria-labelledby="mode-heading">
            <div className="flex items-center justify-between mb-3">
              <h2
                id="mode-heading"
                className="text-lg font-black text-[var(--ink-light)]"
              >
                1. Choose Solving Mode
              </h2>
              <span className="text-xs font-bold text-[var(--ink-dark-muted)]">
                Independent & Coach ratings are tracked separately
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setPreferredMode("coach")}
                className={`text-left p-5 rounded-2xl border transition-all cursor-pointer flex items-start gap-4 ${
                  preferredMode === "coach"
                    ? "bg-[var(--clay-bg-raised)] border-[var(--ink-gold)] ring-2 ring-[var(--ink-gold)]/40 shadow-lg"
                    : "bg-[var(--clay-bg-surface)] border-[var(--base-dark-border)]/40 hover:border-[var(--ink-gold)]/50"
                }`}
              >
                <span className="w-11 h-11 rounded-xl bg-[var(--ink-gold)] text-[var(--ink-warm-accent)] flex items-center justify-center shrink-0">
                  <GraduationCap className="w-6 h-6" aria-hidden="true" />
                </span>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-base font-black text-[var(--ink-light)]">
                      Coach Mode
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-950/70 text-emerald-300 border border-emerald-700/50">
                      Stockfish + AI Mentor
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-dark-muted)] leading-relaxed font-medium">
                    Get real-time move feedback, recognition of valid alternative strategies, mistake explanations, and 3-level progressive hints.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setPreferredMode("independent")}
                className={`text-left p-5 rounded-2xl border transition-all cursor-pointer flex items-start gap-4 ${
                  preferredMode === "independent"
                    ? "bg-[var(--clay-bg-raised)] border-[var(--ink-gold)] ring-2 ring-[var(--ink-gold)]/40 shadow-lg"
                    : "bg-[var(--clay-bg-surface)] border-[var(--base-dark-border)]/40 hover:border-[var(--ink-gold)]/50"
                }`}
              >
                <span className="w-11 h-11 rounded-xl bg-[var(--clay-bg)] text-[var(--ink-gold)] border border-[var(--base-dark-border)]/40 flex items-center justify-center shrink-0">
                  <Brain className="w-6 h-6" aria-hidden="true" />
                </span>
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-base font-black text-[var(--ink-light)]">
                      Independent Mode
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-[var(--clay-bg)] text-[var(--ink-dark-muted)] border border-[var(--base-dark-border)]/40">
                      Unassisted
                    </span>
                  </div>
                  <p className="text-xs text-[var(--ink-dark-muted)] leading-relaxed font-medium">
                    Solve on your own without live coaching. Every move is recorded and reviewed in a full post-puzzle analysis screen upon completion.
                  </p>
                </div>
              </button>
            </div>
          </section>

          {/* Step 2: Select Preferred Difficulty */}
          <section aria-labelledby="difficulty-heading">
            <div className="flex items-center justify-between mb-3">
              <h2
                id="difficulty-heading"
                className="text-lg font-black text-[var(--ink-light)]"
              >
                2. Choose Your Difficulty
              </h2>
              <span className="text-xs font-bold text-[var(--ink-dark-muted)]">
                Categorized by Lichess Puzzle Rating
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {PUZZLE_DIFFICULTIES.map((diff) => {
                const meta = DIFFICULTY_META[diff];
                const selected = preferredDifficulty === diff;
                const tierSolved = solvedByDifficulty[diff];
                const tierTotal = counts[diff];

                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => {
                      setPreferredDifficulty(diff);
                      setThemeFilter("all");
                    }}
                    className={`text-left p-5 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      selected
                        ? "bg-[var(--clay-bg-raised)] border-[var(--ink-gold)] ring-2 ring-[var(--ink-gold)]/40 shadow-lg"
                        : "bg-[var(--clay-bg-surface)] border-[var(--base-dark-border)]/40 hover:border-[var(--ink-gold)]/50"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-lg font-black text-[var(--ink-light)]">
                          {meta.label}
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[var(--clay-bg)] text-[var(--ink-gold)] border border-[var(--base-dark-border)]/40">
                          {meta.ratingRangeLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--ink-dark-muted)] leading-relaxed font-medium">
                        {meta.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-[var(--base-dark-border)]/30 flex items-center justify-between text-xs font-bold text-[var(--ink-dark-muted)]">
                      <span>{tierTotal} puzzles</span>
                      <span className="text-emerald-400">
                        {tierSolved} / {tierTotal} solved
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Adaptive Recommendation CTA */}
          {recommendation && (
            <section className="p-6 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--ink-gold)]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-5 shadow-md">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-[var(--ink-gold)] text-[var(--ink-warm-accent)]">
                    <Sparkles className="w-3 h-3" aria-hidden="true" />
                    Recommended Next
                  </span>
                  {recommendation.steppedUpFrom && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-950/70 text-emerald-300 border border-emerald-700/50">
                      Stepped up to {DIFFICULTY_META[recommendation.effectiveDifficulty].label} based on your rating
                    </span>
                  )}
                </div>
                <h3 className="text-xl font-black text-[var(--ink-light)]">
                  {recommendation.puzzle.title}
                </h3>
                <div className="text-xs font-bold text-[var(--ink-dark-muted)]">
                  Rating {recommendation.puzzle.rating} · #{recommendation.puzzle.id}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recommendation.puzzle.themes.slice(0, 4).map((t) => (
                    <span
                      key={t}
                      className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--clay-bg)] text-[var(--ink-dark-muted)] border border-[var(--base-dark-border)]/30"
                    >
                      {formatThemeLabel(t)}
                    </span>
                  ))}
                </div>
              </div>

              <Link
                href={`/puzzles/${recommendation.puzzle.id}?difficulty=${preferredDifficulty}&mode=${preferredMode}`}
                className="camp-btn camp-btn-yellow px-6 py-3 text-sm font-black inline-flex items-center justify-center gap-2 shrink-0"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Start Practice ({preferredMode === "coach" ? "Coach" : "Independent"})</span>
              </Link>
            </section>
          )}

          {weakThemes.length > 0 && (
            <section className="p-4 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs font-bold text-[var(--ink-dark-muted)]">
                Focus areas detected from your recent puzzles:
              </div>
              <div className="flex flex-wrap gap-1.5">
                {weakThemes.slice(0, 5).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setThemeFilter(t)}
                    className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[var(--clay-bg)] text-[var(--ink-gold)] border border-[var(--ink-gold)]/40 cursor-pointer hover:brightness-110"
                  >
                    Practice {formatThemeLabel(t)}
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Step 3: Browse Selected Tier */}
          <section aria-labelledby="browse-heading">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
              <h2
                id="browse-heading"
                className="text-lg font-black text-[var(--ink-light)]"
              >
                {DIFFICULTY_META[preferredDifficulty].label} Collection ({filteredTierPuzzles.length})
              </h2>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setThemeFilter("all")}
                  className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                    themeFilter === "all"
                      ? "bg-[var(--ink-gold)] text-[var(--ink-warm-accent)]"
                      : "bg-[var(--clay-bg-surface)] text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)]"
                  }`}
                >
                  All Themes
                </button>
                {availableThemes.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setThemeFilter(t)}
                    className={`px-3 py-1 rounded-full text-xs font-bold cursor-pointer transition-colors ${
                      themeFilter === t
                        ? "bg-[var(--ink-gold)] text-[var(--ink-warm-accent)]"
                        : "bg-[var(--clay-bg-surface)] text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)]"
                    }`}
                  >
                    {formatThemeLabel(t)}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredTierPuzzles.map((puzzle) => {
                const progress = state.progressById[puzzle.id];
                const isSolved = progress?.status === "solved";
                const isSaved = state.savedIds.includes(puzzle.id);

                return (
                  <div
                    key={puzzle.id}
                    className="p-4 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-sm font-black text-[var(--ink-light)] truncate">
                          {puzzle.title}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {isSolved && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Solved
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[var(--clay-bg)] text-[var(--ink-gold)]">
                            {puzzle.rating}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {puzzle.themes.slice(0, 3).map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--clay-bg)] text-[var(--ink-dark-muted)]"
                          >
                            {formatThemeLabel(t)}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--base-dark-border)]/30">
                      <button
                        type="button"
                        onClick={() => void toggleSave(puzzle.id)}
                        className={`px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                          isSaved
                            ? "bg-[var(--ink-gold)]/20 text-[var(--ink-gold)]"
                            : "bg-[var(--clay-bg)] text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)]"
                        }`}
                        aria-label={isSaved ? "Unsave puzzle" : "Save puzzle"}
                      >
                        <Bookmark
                          className={`w-3.5 h-3.5 ${isSaved ? "fill-current" : ""}`}
                          aria-hidden="true"
                        />
                        <span>{isSaved ? "Saved" : "Save"}</span>
                      </button>

                      <Link
                        href={`/puzzles/${puzzle.id}?difficulty=${preferredDifficulty}&mode=${preferredMode}`}
                        className="px-3.5 py-1.5 rounded-xl bg-[var(--clay-bg-raised)] hover:brightness-110 text-[var(--ink-gold)] text-xs font-black inline-flex items-center gap-1.5 transition"
                      >
                        <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>Solve</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        /* Saved Puzzles Tab */
        <section aria-label="Saved Puzzles">
          {savedPuzzles.length === 0 ? (
            <div className="p-10 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 text-center">
              <Bookmark
                className="w-10 h-10 text-[var(--ink-gold)] mx-auto mb-3 opacity-80"
                aria-hidden="true"
              />
              <h2 className="text-xl font-black text-[var(--ink-light)] mb-1">
                No Saved Puzzles Yet
              </h2>
              <p className="text-sm text-[var(--ink-dark-muted)] max-w-md mx-auto mb-5">
                Bookmark any puzzle from Practice Puzzles or while solving on the board to revisit it here later.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab("practice")}
                className="camp-btn camp-btn-yellow px-5 py-2.5 text-sm font-black cursor-pointer"
              >
                Browse Practice Puzzles
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {savedPuzzles.map((puzzle) => {
                const isSolved = state.progressById[puzzle.id]?.status === "solved";
                return (
                  <div
                    key={puzzle.id}
                    className="p-4 rounded-2xl bg-[var(--clay-bg-surface)] border border-[var(--base-dark-border)]/40 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-sm font-black text-[var(--ink-light)] truncate">
                          {puzzle.title}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-[var(--clay-bg)] text-[var(--ink-dark-muted)]">
                            {DIFFICULTY_META[puzzle.difficulty].label}
                          </span>
                          <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[var(--clay-bg)] text-[var(--ink-gold)]">
                            {puzzle.rating}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {puzzle.themes.slice(0, 4).map((t) => (
                          <span
                            key={t}
                            className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-[var(--clay-bg)] text-[var(--ink-dark-muted)]"
                          >
                            {formatThemeLabel(t)}
                          </span>
                        ))}
                      </div>

                      {isSolved && (
                        <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Solved
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--base-dark-border)]/30">
                      <button
                        type="button"
                        onClick={() => void toggleSave(puzzle.id)}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 bg-[var(--clay-bg)] text-rose-300 hover:text-rose-200 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Remove</span>
                      </button>

                      <Link
                        href={`/puzzles/${puzzle.id}?difficulty=${puzzle.difficulty}&mode=${preferredMode}`}
                        className="px-3.5 py-1.5 rounded-xl bg-[var(--ink-gold)] text-[var(--ink-warm-accent)] text-xs font-black inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3 h-3 fill-current" aria-hidden="true" />
                        <span>Solve Puzzle</span>
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
