import { expectedScore, getKFactor, MIN_RATING } from "@/lib/elo";
import { DIFFICULTY_META, getAllPuzzles } from "./catalog";
import type { PuzzleDifficulty, PuzzleItem, ThemeStat } from "./types";

const MAX_PUZZLE_RATING = 2900;

export function clampPuzzleRating(rating: number): number {
  return Math.max(MIN_RATING, Math.min(MAX_PUZZLE_RATING, Math.round(rating)));
}

/**
 * Updates the user's adaptive puzzle rating using Chess.com-aligned Elo:
 * - Expected score from `expectedScore(currentRating, puzzleRating)`
 * - Dynamic K-factor via `getKFactor` (K=40 provisional <30 solves, K=20 established, K=10 at 2400+)
 * - Clean solves get full Elo gain; retries get 40% partial credit; failures drop by `K * expected`
 * - Clamped to [100, 2900]
 */
export function computeNextPuzzleRating(params: {
  currentRating: number;
  puzzleRating: number;
  outcome: "solved_clean" | "solved_retry" | "failed";
  solvedCount?: number;
}): number {
  const { currentRating, puzzleRating, outcome, solvedCount } = params;
  const k = getKFactor({ rating: currentRating, gamesPlayed: solvedCount });
  const expected = expectedScore(currentRating, puzzleRating);

  if (outcome === "solved_clean") {
    const gain = Math.max(1, Math.round(k * (1 - expected)));
    return clampPuzzleRating(currentRating + gain);
  }

  if (outcome === "solved_retry") {
    const gain = Math.max(1, Math.round(k * 0.4 * (1 - expected)));
    return clampPuzzleRating(currentRating + gain);
  }

  const drop = Math.max(1, Math.round(k * expected));
  return clampPuzzleRating(currentRating - drop);
}

export interface RecommendationResult {
  puzzle: PuzzleItem;
  effectiveDifficulty: PuzzleDifficulty;
  steppedUpFrom: PuzzleDifficulty | null;
}

function getNextDifficulty(difficulty: PuzzleDifficulty): PuzzleDifficulty | null {
  if (difficulty === "beginner") return "intermediate";
  if (difficulty === "intermediate") return "advanced";
  return null;
}

export function getWeakThemes(
  themeStats?: Record<string, ThemeStat>,
): Set<string> {
  const weak = new Set<string>();
  if (!themeStats) return weak;
  for (const [theme, stat] of Object.entries(themeStats)) {
    if (stat.attempts >= 2) {
      const rate = stat.cleanSolves / stat.attempts;
      if (rate < 0.65) {
        weak.add(theme);
      }
    }
  }
  return weak;
}

/**
 * Recommends the next puzzle for the user, gradually increasing challenge as
 * their puzzle rating climbs, stepping up to the next tier when ready, and
 * prioritizing weaker tactical themes when `themeStats` are available.
 */
export function recommendNextPuzzle(params: {
  preferredDifficulty: PuzzleDifficulty;
  userPuzzleRating: number;
  streak: number;
  solvedIds: ReadonlySet<string>;
  themeStats?: Record<string, ThemeStat>;
  excludeId?: string;
}): RecommendationResult | null {
  const all = getAllPuzzles();
  if (all.length === 0) return null;

  const {
    preferredDifficulty,
    userPuzzleRating,
    streak,
    solvedIds,
    themeStats,
    excludeId,
  } = params;

  const weakThemes = getWeakThemes(themeStats);

  // Target rating nudges slightly upward when on a streak
  const streakBonus = Math.min(streak, 5) * 25;
  const targetRating = clampPuzzleRating(userPuzzleRating + streakBonus);

  // If user's rating has surpassed their selected tier's ceiling, gradually step up
  const tierMeta = DIFFICULTY_META[preferredDifficulty];
  const nextTier = getNextDifficulty(preferredDifficulty);
  const shouldStepUp = Boolean(nextTier && userPuzzleRating > tierMeta.maxRating + 30);

  const scoreCandidate = (c: PuzzleItem): number => {
    const dist = Math.abs(c.rating - targetRating);
    const matchesWeak = c.themes.some((t) => weakThemes.has(t));
    // Give a 120-pt proximity bonus for puzzles addressing a weak theme
    return matchesWeak ? Math.max(0, dist - 120) : dist;
  };

  const pickClosest = (candidates: readonly PuzzleItem[]): PuzzleItem | null => {
    if (candidates.length === 0) return null;
    let best = candidates[0];
    let bestScore = scoreCandidate(best);
    for (let i = 1; i < candidates.length; i += 1) {
      const c = candidates[i];
      const s = scoreCandidate(c);
      if (s < bestScore) {
        best = c;
        bestScore = s;
      }
    }
    return best;
  };

  if (shouldStepUp && nextTier) {
    const nextTierUnsolved = all.filter(
      (p) => p.difficulty === nextTier && !solvedIds.has(p.id) && p.id !== excludeId,
    );
    const picked = pickClosest(nextTierUnsolved);
    if (picked) {
      return {
        puzzle: picked,
        effectiveDifficulty: nextTier,
        steppedUpFrom: preferredDifficulty,
      };
    }
  }

  // Primary pool: unsolved puzzles in preferred difficulty
  const preferredUnsolved = all.filter(
    (p) =>
      p.difficulty === preferredDifficulty &&
      !solvedIds.has(p.id) &&
      p.id !== excludeId,
  );
  const primaryPick = pickClosest(preferredUnsolved);
  if (primaryPick) {
    return {
      puzzle: primaryPick,
      effectiveDifficulty: preferredDifficulty,
      steppedUpFrom: null,
    };
  }

  // Secondary pool: unsolved puzzles in any difficulty
  const anyUnsolved = all.filter((p) => !solvedIds.has(p.id) && p.id !== excludeId);
  const secondaryPick = pickClosest(anyUnsolved);
  if (secondaryPick) {
    return {
      puzzle: secondaryPick,
      effectiveDifficulty: secondaryPick.difficulty,
      steppedUpFrom:
        secondaryPick.difficulty !== preferredDifficulty ? preferredDifficulty : null,
    };
  }

  // Fallback if all 100 puzzles are solved: pick closest in preferred difficulty (excluding current)
  const fallbackPool = all.filter(
    (p) => p.difficulty === preferredDifficulty && p.id !== excludeId,
  );
  const fallbackPick = pickClosest(fallbackPool.length > 0 ? fallbackPool : all);
  if (!fallbackPick) return null;

  return {
    puzzle: fallbackPick,
    effectiveDifficulty: fallbackPick.difficulty,
    steppedUpFrom: null,
  };
}
