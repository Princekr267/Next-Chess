import {
  DEFAULT_PUZZLE_RATING,
  type PuzzleAttemptStatus,
  type PuzzleDifficulty,
  type PuzzleProgressRecord,
  type PuzzleSolvingMode,
  type ThemeStat,
  type UserPuzzleState,
} from "./types";
import { DIFFICULTY_META } from "./catalog";

const GUEST_STORAGE_KEY = "next_chess_puzzle_state_v2";
const PREFERRED_DIFFICULTY_KEY = "next_chess_puzzle_difficulty_v1";
const PREFERRED_MODE_KEY = "next_chess_puzzle_mode_v1";

export function createEmptyPuzzleState(initialRating = DEFAULT_PUZZLE_RATING): UserPuzzleState {
  return {
    puzzleRating: initialRating,
    solvedCount: 0,
    streak: 0,
    independentRating: initialRating,
    independentSolvedCount: 0,
    independentStreak: 0,
    coachRating: initialRating,
    coachSolvedCount: 0,
    coachStreak: 0,
    themeStats: {},
    savedIds: [],
    progressById: {},
  };
}

export function loadGuestPuzzleState(): UserPuzzleState {
  try {
    const raw =
      localStorage.getItem(GUEST_STORAGE_KEY) ??
      localStorage.getItem("next_chess_puzzle_state_v1");
    if (!raw) return createEmptyPuzzleState();
    const parsed = JSON.parse(raw) as Partial<UserPuzzleState>;
    const baseRating =
      typeof parsed.puzzleRating === "number" && Number.isFinite(parsed.puzzleRating)
        ? parsed.puzzleRating
        : DEFAULT_PUZZLE_RATING;

    return {
      puzzleRating: baseRating,
      solvedCount: typeof parsed.solvedCount === "number" ? parsed.solvedCount : 0,
      streak: typeof parsed.streak === "number" ? parsed.streak : 0,
      independentRating:
        typeof parsed.independentRating === "number" ? parsed.independentRating : baseRating,
      independentSolvedCount:
        typeof parsed.independentSolvedCount === "number" ? parsed.independentSolvedCount : 0,
      independentStreak:
        typeof parsed.independentStreak === "number" ? parsed.independentStreak : 0,
      coachRating:
        typeof parsed.coachRating === "number" ? parsed.coachRating : baseRating,
      coachSolvedCount:
        typeof parsed.coachSolvedCount === "number" ? parsed.coachSolvedCount : 0,
      coachStreak: typeof parsed.coachStreak === "number" ? parsed.coachStreak : 0,
      themeStats:
        parsed.themeStats && typeof parsed.themeStats === "object" ? parsed.themeStats : {},
      savedIds: Array.isArray(parsed.savedIds)
        ? parsed.savedIds.filter((id) => typeof id === "string")
        : [],
      progressById:
        parsed.progressById && typeof parsed.progressById === "object"
          ? parsed.progressById
          : {},
    };
  } catch {
    return createEmptyPuzzleState();
  }
}

export function saveGuestPuzzleState(state: UserPuzzleState): void {
  try {
    localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or incognito errors
  }
}

export function loadPreferredDifficulty(): PuzzleDifficulty {
  try {
    const raw = localStorage.getItem(PREFERRED_DIFFICULTY_KEY);
    if (raw === "beginner" || raw === "intermediate" || raw === "advanced") {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return "beginner";
}

export function savePreferredDifficulty(difficulty: PuzzleDifficulty): void {
  try {
    localStorage.setItem(PREFERRED_DIFFICULTY_KEY, difficulty);
  } catch {
    // Ignore storage errors
  }
}

export function loadPreferredMode(): PuzzleSolvingMode {
  try {
    const raw = localStorage.getItem(PREFERRED_MODE_KEY);
    if (raw === "independent" || raw === "coach") {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return "coach";
}

export function savePreferredMode(mode: PuzzleSolvingMode): void {
  try {
    localStorage.setItem(PREFERRED_MODE_KEY, mode);
  } catch {
    // Ignore storage errors
  }
}

export function getInitialRatingForDifficulty(difficulty: PuzzleDifficulty): number {
  return DIFFICULTY_META[difficulty].startingRating;
}

export function getRatingForMode(
  state: UserPuzzleState,
  mode: PuzzleSolvingMode,
): number {
  return mode === "independent" ? state.independentRating : state.coachRating;
}

export function getStreakForMode(
  state: UserPuzzleState,
  mode: PuzzleSolvingMode,
): number {
  return mode === "independent" ? state.independentStreak : state.coachStreak;
}

export function updateThemeStats(
  prevStats: Record<string, ThemeStat>,
  themes: readonly string[],
  solved: boolean,
  cleanSolve: boolean,
): Record<string, ThemeStat> {
  const next = { ...prevStats };
  for (const theme of themes) {
    const cur = next[theme] ?? { solved: 0, attempts: 0, cleanSolves: 0 };
    next[theme] = {
      attempts: cur.attempts + 1,
      solved: cur.solved + (solved ? 1 : 0),
      cleanSolves: cur.cleanSolves + (solved && cleanSolve ? 1 : 0),
    };
  }
  return next;
}

export function applyPuzzleProgressToState(
  prev: UserPuzzleState,
  params: {
    puzzleId: string;
    themes: readonly string[];
    mode: PuzzleSolvingMode;
    status: PuzzleAttemptStatus;
    nextRating: number;
    cleanSolve: boolean;
    hintsUsed: number;
    timeTakenMs: number | null;
  },
): UserPuzzleState {
  const now = new Date().toISOString();
  const existing = prev.progressById[params.puzzleId];
  const wasSolved = existing?.status === "solved";
  const nextStatus: PuzzleAttemptStatus =
    wasSolved || params.status === "solved" ? "solved" : "failed";

  const nextRecord: PuzzleProgressRecord = {
    puzzleId: params.puzzleId,
    status: nextStatus,
    // The solve was counted under this mode, so a replay must not move it.
    mode: wasSolved ? existing.mode : params.mode,
    attempts: (existing?.attempts ?? 0) + 1,
    hintsUsed: params.hintsUsed,
    timeTakenMs: params.timeTakenMs,
    solvedAt:
      nextStatus === "solved"
        ? existing?.solvedAt ?? now
        : existing?.solvedAt ?? null,
    updatedAt: now,
  };

  const newlySolved = !wasSolved && nextStatus === "solved";
  const nextThemeStats = updateThemeStats(
    prev.themeStats,
    params.themes,
    params.status === "solved",
    params.cleanSolve,
  );

  // Replaying a solved puzzle is practice: the answer is known, so it earns nothing.
  if (wasSolved) {
    return {
      ...prev,
      themeStats: nextThemeStats,
      progressById: { ...prev.progressById, [params.puzzleId]: nextRecord },
    };
  }

  if (params.mode === "independent") {
    const nextIndStreak =
      params.status === "solved" && params.cleanSolve
        ? prev.independentStreak + 1
        : params.status === "failed"
          ? 0
          : prev.independentStreak;
    return {
      ...prev,
      puzzleRating: params.nextRating,
      solvedCount: newlySolved ? prev.solvedCount + 1 : prev.solvedCount,
      streak: nextIndStreak,
      independentRating: params.nextRating,
      independentSolvedCount: newlySolved
        ? prev.independentSolvedCount + 1
        : prev.independentSolvedCount,
      independentStreak: nextIndStreak,
      themeStats: nextThemeStats,
      progressById: {
        ...prev.progressById,
        [params.puzzleId]: nextRecord,
      },
    };
  }

  const nextCoachStreak =
    params.status === "solved" && params.cleanSolve
      ? prev.coachStreak + 1
      : params.status === "failed"
        ? 0
        : prev.coachStreak;

  return {
    ...prev,
    coachRating: params.nextRating,
    coachSolvedCount: newlySolved ? prev.coachSolvedCount + 1 : prev.coachSolvedCount,
    coachStreak: nextCoachStreak,
    themeStats: nextThemeStats,
    progressById: {
      ...prev.progressById,
      [params.puzzleId]: nextRecord,
    },
  };
}
