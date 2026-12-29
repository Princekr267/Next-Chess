"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Bookmark, CheckCircle2, ChevronLeft, ChevronRight, Play } from "lucide-react";
import {
  DIFFICULTY_META,
  formatThemeLabel,
  getPuzzleById,
  getPuzzleCountsByDifficulty,
  getPuzzlesByDifficulty,
  getTacticThemes,
  isTacticTheme,
} from "@/lib/puzzles/catalog";
import { getWeakThemes, recommendNextPuzzle } from "@/lib/puzzles/recommender";
import { getRatingForMode, getStreakForMode } from "@/lib/puzzles/storage";
import {
  PUZZLE_DIFFICULTIES,
  type PuzzleDifficulty,
  type PuzzleItem,
} from "@/lib/puzzles/types";
import { ThemedRange } from "@/components/ui/ThemedRange";
import { ThemedSwitch } from "@/components/ui/ThemedSwitch";
import { PuzzleThumb } from "./PuzzleThumb";
import { usePuzzleState } from "./usePuzzleState";
import "./puzzle-panel.css";

type ListTab = "practice" | "saved";

/** Puzzles shown per page in each section. */
const PAGE_SIZE = 10;

/** The Puzzles tab of the Play page. */
export function PuzzlePanel() {
  const {
    state,
    loading,
    preferredDifficulty,
    setPreferredDifficulty,
    preferredMode,
    setPreferredMode,
    toggleSave,
  } = usePuzzleState();

  const [activeTab, setActiveTab] = useState<ListTab>("practice");
  const [themeFilter, setThemeFilter] = useState<string>("all");
  const [page, setPage] = useState(1);

  const activeRating = getRatingForMode(state, preferredMode);
  const activeStreak = getStreakForMode(state, preferredMode);
  const weakThemes = useMemo(
    () => Array.from(getWeakThemes(state.themeStats)).filter(isTacticTheme),
    [state.themeStats],
  );

  const counts = useMemo(() => getPuzzleCountsByDifficulty(), []);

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
      for (const t of p.themes.filter(isTacticTheme)) {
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
  const totalPages = Math.max(1, Math.ceil(listed.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const startIndex = (currentPage - 1) * PAGE_SIZE;
  const shown = listed.slice(startIndex, startIndex + PAGE_SIZE);
  const level = DIFFICULTY_META[preferredDifficulty];
  const themeIds = ["all", ...new Set([...weakThemes.slice(0, 3), ...availableThemes])];
  const solveHref = (puzzle: PuzzleItem, difficulty: PuzzleDifficulty) =>
    `/puzzles/${puzzle.id}?difficulty=${difficulty}&mode=${preferredMode}`;

  return (
    <>
      {recommendation && (
        <section aria-labelledby="next-puzzle" className="play-preview-well puzzle-next">
          <div className="w-full max-w-[232px] shrink-0">
            <PuzzleThumb puzzle={recommendation.puzzle} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[var(--ph-muted)]">Next for you</p>
            <h2 id="next-puzzle" className="mt-1 text-2xl font-black leading-tight text-[var(--ph-ink)]">
              {recommendation.puzzle.title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[var(--ph-muted)]">
              Rated {recommendation.puzzle.rating}, {getTacticThemes(recommendation.puzzle).slice(0, 3).map(formatThemeLabel).join(", ").toLowerCase()}.
              {recommendation.steppedUpFrom &&
                ` You are ready for ${DIFFICULTY_META[recommendation.effectiveDifficulty].label.toLowerCase()} puzzles.`}
            </p>
            <Link href={solveHref(recommendation.puzzle, preferredDifficulty)} className="play-start-btn mt-5">
              <Play className="h-4 w-4 fill-current" aria-hidden="true" />
              <span>Solve this puzzle</span>
            </Link>
          </div>
        </section>
      )}

      <section aria-label="Puzzle settings" className="play-well puzzle-settings">
        <div>
          <h3 className="puzzle-label">How you solve</h3>
          <ThemedSwitch
            label="How you solve"
            value={preferredMode}
            options={[
              { value: "coach", label: "With coach" },
              { value: "independent", label: "On my own" },
            ]}
            onChange={setPreferredMode}
          />
          <p className="puzzle-note">
            {preferredMode === "coach"
              ? "Each move gets feedback, with up to three hints."
              : "No help while you solve. The review comes at the end."}
          </p>
        </div>
        <div>
          <h3 className="puzzle-label">Difficulty</h3>
          <ThemedRange
            label="Difficulty"
            notches={PUZZLE_DIFFICULTIES.map((id) => ({ id, label: DIFFICULTY_META[id].label }))}
            value={PUZZLE_DIFFICULTIES.indexOf(preferredDifficulty)}
            valueText={`${level.label}, ${level.ratingRangeLabel}`}
            onChange={(index) => {
              setPreferredDifficulty(PUZZLE_DIFFICULTIES[index]);
              setThemeFilter("all");
              setPage(1);
            }}
          />
          <p className="puzzle-note !mt-0">
            {level.ratingRangeLabel}. {level.description}
          </p>
        </div>
        <dl className="puzzle-stats">
          <div>
            <dt>{preferredMode === "coach" ? "Coach" : "Solo"} rating</dt>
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

      <section aria-label="All puzzles" className="flex flex-col gap-4">
        <ThemedSwitch
          label="Puzzle list"
          value={activeTab}
          options={[
            { value: "practice", label: level.label },
            { value: "saved", label: `Saved (${savedPuzzles.length})` },
          ]}
          onChange={(tab) => {
            setActiveTab(tab);
            setPage(1);
          }}
          className="w-full sm:max-w-md"
        />

        {activeTab === "practice" && (
          <div role="group" aria-label="Filter by theme" className="flex flex-wrap gap-2">
            {themeIds.map((theme) => (
              <button
                key={theme}
                type="button"
                aria-pressed={themeFilter === theme}
                onClick={() => {
                  setThemeFilter(theme);
                  setPage(1);
                }}
                className="play-seg-btn"
              >
                {theme === "all" ? "All themes" : formatThemeLabel(theme)}
                {weakThemes.includes(theme) && " (needs practice)"}
              </button>
            ))}
          </div>
        )}

        {listed.length === 0 ? (
          <div className="play-well text-center">
            <h3 className="text-lg font-black text-[var(--ph-ink)]">
              {activeTab === "saved" ? "No saved puzzles yet" : "No puzzles for this theme"}
            </h3>
            <p className="mx-auto max-w-md text-sm text-[var(--ph-muted)]">
              {activeTab === "saved"
                ? "Save a puzzle with its bookmark and it waits for you here."
                : "Pick another theme, or move the difficulty slider."}
            </p>
          </div>
        ) : (
          <ul className="grid gap-2.5 lg:grid-cols-2">
            {shown.map((puzzle) => {
              const isSaved = state.savedIds.includes(puzzle.id);
              return (
                <li key={puzzle.id} className="puzzle-row">
                  <Link
                    href={solveHref(puzzle, activeTab === "saved" ? puzzle.difficulty : preferredDifficulty)}
                    className="puzzle-row-link"
                  >
                    <span className="w-11 shrink-0 text-lg font-black tabular-nums">{puzzle.rating}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-bold">{puzzle.title}</span>
                      <span className="block truncate text-xs text-[var(--ph-muted)]">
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
                    className="play-seg-btn !w-11 shrink-0 !p-0"
                  >
                    <Bookmark className={`h-4 w-4 ${isSaved ? "fill-current" : ""}`} aria-hidden="true" />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        {totalPages > 1 && (
          <nav aria-label="Puzzle pages" className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
              disabled={currentPage <= 1}
              className="play-seg-btn inline-flex items-center gap-1.5 !px-4 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Previous
            </button>
            <span className="text-sm font-bold tabular-nums text-[var(--ph-muted)]">
              Page {currentPage} of {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, Math.min(p, totalPages) + 1))}
              disabled={currentPage >= totalPages}
              className="play-seg-btn inline-flex items-center gap-1.5 !px-4 disabled:opacity-40"
            >
              Next
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </nav>
        )}
      </section>
    </>
  );
}
