"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, CheckCircle2, Play } from "lucide-react";
import {
  DIFFICULTY_META,
  formatThemeLabel,
  getAllPuzzles,
  getPuzzleById,
  getPuzzleCountsByDifficulty,
  getPuzzlesByDifficulty,
  getTacticThemes,
} from "@/lib/puzzles/catalog";
import { getWeakThemes, recommendNextPuzzle } from "@/lib/puzzles/recommender";
import { getRatingForMode, getStreakForMode } from "@/lib/puzzles/storage";
import {
  PUZZLE_DIFFICULTIES,
  type PuzzleDifficulty,
  type PuzzleItem,
} from "@/lib/puzzles/types";
import { SlidingTabGroup } from "@/components/ui/SlidingTabGroup";
import { PuzzleThumb } from "./PuzzleThumb";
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
      for (const t of getTacticThemes(p)) {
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

  const listed = activeTab === "saved" ? savedPuzzles : filteredTierPuzzles;
  const modeName = preferredMode === "coach" ? "Coach" : "Solo";
  const solveHref = (puzzle: PuzzleItem, difficulty: PuzzleDifficulty) =>
    `/puzzles/${puzzle.id}?difficulty=${difficulty}&mode=${preferredMode}`;

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:py-10">
      <header className="mb-7">
        <h1 className="text-3xl font-black tracking-tight text-[var(--ink-light)] sm:text-4xl">Puzzles</h1>
        <p className="mt-2 max-w-[56ch] text-base leading-relaxed text-[var(--ink-dark-muted)]">
          {totalPuzzles} positions from real Lichess games. Find the winning move, and the next puzzle adjusts to how you did.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)]">
        {recommendation && (
          <section
            aria-labelledby="next-puzzle"
            className="camp-card-canvas grid items-center gap-6 rounded-3xl p-5 sm:grid-cols-[minmax(0,18.5rem)_minmax(0,1fr)] sm:p-7"
          >
            <PuzzleThumb puzzle={recommendation.puzzle} />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[var(--mk-ink-soft)]">Next for you</p>
              <h2 id="next-puzzle" className="mt-1 text-2xl font-black leading-tight text-[var(--mk-ink)]">
                {recommendation.puzzle.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[var(--mk-ink-soft)]">
                Rated {recommendation.puzzle.rating}, {getTacticThemes(recommendation.puzzle).slice(0, 3).map(formatThemeLabel).join(", ").toLowerCase()}.
              </p>
              {recommendation.steppedUpFrom && (
                <p className="mt-2 text-sm font-semibold text-[var(--mk-good)]">
                  You are ready for {DIFFICULTY_META[recommendation.effectiveDifficulty].label.toLowerCase()} puzzles.
                </p>
              )}
              <Link
                href={solveHref(recommendation.puzzle, preferredDifficulty)}
                className="camp-btn camp-btn-yellow mt-5 min-h-[52px] w-full sm:w-auto"
              >
                <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                Solve this puzzle
              </Link>
            </div>
          </section>
        )}

        <section aria-label="Puzzle settings" className="camp-card-dark flex flex-col gap-5 rounded-3xl p-5 sm:p-6">
          <ChoiceGroup
            label="How you solve"
            value={preferredMode}
            options={[
              { id: "coach", label: "With coach" },
              { id: "independent", label: "On my own" },
            ]}
            note={
              preferredMode === "coach"
                ? "Each move gets feedback, with up to three hints."
                : "No help while you solve. The review comes at the end."
            }
            onChange={setPreferredMode}
          />
          <ChoiceGroup
            label="Difficulty"
            value={preferredDifficulty}
            options={PUZZLE_DIFFICULTIES.map((id) => ({ id, label: DIFFICULTY_META[id].label }))}
            note={`${DIFFICULTY_META[preferredDifficulty].ratingRangeLabel}. ${DIFFICULTY_META[preferredDifficulty].description}`}
            onChange={(next) => {
              setPreferredDifficulty(next);
              setThemeFilter("all");
            }}
          />
          <dl className="mk-ledger">
            <div>
              <dt>{modeName} rating</dt>
              <dd>{loading ? "…" : activeRating}</dd>
            </div>
            <div>
              <dt>Solved at this level</dt>
              <dd>{loading ? "…" : `${solvedByDifficulty[preferredDifficulty]} of ${counts[preferredDifficulty]}`}</dd>
            </div>
            <div>
              <dt>Streak</dt>
              <dd>{loading ? "…" : activeStreak}</dd>
            </div>
          </dl>
        </section>
      </div>

      <section aria-label="All puzzles" className="mt-10">
        <SlidingTabGroup activeKey={activeTab} variant="clay" className="clay-inset relative mb-5 inline-flex gap-1 p-1.5">
          {(["practice", "saved"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              data-slide-key={tab}
              aria-pressed={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className="clay-segment min-h-[44px] px-5 text-sm"
            >
              {tab === "practice" ? DIFFICULTY_META[preferredDifficulty].label : `Saved (${savedPuzzles.length})`}
            </button>
          ))}
        </SlidingTabGroup>

        {activeTab === "practice" && (
          <div role="group" aria-label="Filter by theme" className="mb-5 flex flex-wrap gap-2.5">
            {["all", ...new Set([...weakThemes.slice(0, 3), ...availableThemes])].map((theme) => (
              <button
                key={theme}
                type="button"
                aria-pressed={themeFilter === theme}
                onClick={() => setThemeFilter(theme)}
                className="clay-chip min-h-[44px] px-4 text-sm font-bold"
              >
                {theme === "all" ? "All themes" : formatThemeLabel(theme)}
                {weakThemes.includes(theme) && <span className="font-semibold"> (needs practice)</span>}
              </button>
            ))}
          </div>
        )}

        {listed.length === 0 ? (
          <div className="camp-card-dark rounded-3xl px-6 py-10 text-center">
            <h2 className="text-xl font-black text-[var(--ink-light)]">
              {activeTab === "saved" ? "No saved puzzles yet" : "No puzzles for this theme"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--ink-dark-muted)]">
              {activeTab === "saved"
                ? "Save a puzzle with its bookmark and it waits for you here."
                : "Pick another theme, or change the difficulty above."}
            </p>
          </div>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {listed.map((puzzle) => {
              const isSaved = state.savedIds.includes(puzzle.id);
              return (
                <li key={puzzle.id} className="mk-row flex items-center gap-2 py-2 pl-4 pr-2">
                  <Link
                    href={solveHref(puzzle, activeTab === "saved" ? puzzle.difficulty : preferredDifficulty)}
                    className="flex min-h-[52px] min-w-0 flex-1 items-center gap-3 rounded-xl"
                  >
                    <span className="w-11 shrink-0 text-lg font-black tabular-nums text-[var(--mk-on-dark)]">{puzzle.rating}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold text-[var(--ink-light)]">{puzzle.title}</span>
                      <span className="block truncate text-xs text-[var(--ink-dark-muted)]">
                        {getTacticThemes(puzzle).slice(0, 3).map(formatThemeLabel).join(", ")}
                      </span>
                    </span>
                    {solvedIds.has(puzzle.id) && (
                      <span className="mk-on-dark-good inline-flex shrink-0 items-center gap-1 text-xs font-bold">
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        Solved
                      </span>
                    )}
                  </Link>
                  <button
                    type="button"
                    aria-pressed={isSaved}
                    aria-label={`Save ${puzzle.title}, rated ${puzzle.rating}`}
                    onClick={() => void toggleSave(puzzle.id)}
                    className="clay-chip flex h-11 w-11 shrink-0 items-center justify-center"
                  >
                    <Bookmark className={`h-4 w-4 ${isSaved ? "fill-current" : ""}`} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </main>
  );
}

function ChoiceGroup<T extends string>({
  label,
  value,
  options,
  note,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  note: string;
  onChange: (next: T) => void;
}) {
  return (
    <div>
      <h2 className="mb-2 text-sm font-bold text-[var(--ink-light)]">{label}</h2>
      <div role="group" aria-label={label} className="clay-inset flex gap-1 p-1.5">
        {options.map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={value === option.id}
            onClick={() => onChange(option.id)}
            className="clay-segment min-h-[44px] min-w-0 flex-1 px-2 text-xs sm:text-sm"
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[var(--ink-dark-muted)]">{note}</p>
    </div>
  );
}
