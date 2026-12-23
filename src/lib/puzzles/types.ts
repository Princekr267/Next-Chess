export type PuzzleDifficulty = "beginner" | "intermediate" | "advanced";

export const PUZZLE_DIFFICULTIES: readonly PuzzleDifficulty[] = [
  "beginner",
  "intermediate",
  "advanced",
] as const;

export type PuzzleSolvingMode = "independent" | "coach";

export interface PuzzleItem {
  id: string;
  title: string;
  gameId: string;
  /** Original Lichess FEN before the opponent's setup move (`setupMove`). */
  fen: string;
  /** Opponent's triggering move in UCI format (`Moves[0]`). */
  setupMove: string;
  /** Required solution moves in UCI format (`Moves.slice(1)`). */
  solutionMoves: string[];
  rating: number;
  ratingDeviation: number;
  popularity: number;
  nbPlays: number;
  themes: string[];
  openingTags: string[];
  difficulty: PuzzleDifficulty;
  gameUrl: string;
}

export type PuzzleAttemptStatus = "solved" | "failed";

export interface PuzzleProgressRecord {
  puzzleId: string;
  status: PuzzleAttemptStatus;
  mode: PuzzleSolvingMode;
  attempts: number;
  hintsUsed: number;
  timeTakenMs: number | null;
  solvedAt: string | null;
  updatedAt: string;
}

export interface ThemeStat {
  solved: number;
  attempts: number;
  cleanSolves: number;
}

export interface UserPuzzleState {
  /** Active mode-agnostic or independent rating fallback */
  puzzleRating: number;
  solvedCount: number;
  streak: number;
  independentRating: number;
  independentSolvedCount: number;
  independentStreak: number;
  coachRating: number;
  coachSolvedCount: number;
  coachStreak: number;
  themeStats: Record<string, ThemeStat>;
  savedIds: string[];
  progressById: Record<string, PuzzleProgressRecord>;
}

export type MoveClassification =
  | "expected"
  | "valid_alternative"
  | "missed_opportunity"
  | "incorrect";

export interface RecordedPuzzleMove {
  stepIndex: number;
  uci: string;
  san: string;
  expectedUci: string;
  expectedSan: string;
  classification: MoveClassification;
  evalBeforeCp?: number;
  evalAfterCp?: number;
  mateBefore?: number;
  mateAfter?: number;
  refutationSan?: string;
  explanation: string;
}

export const DEFAULT_PUZZLE_RATING = 1000;
