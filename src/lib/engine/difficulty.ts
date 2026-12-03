import type { GoLimit } from "./uci";

/**
 * All supported engine strength presets.
 * - "beginner" .. "expert": playable bot difficulties
 * - "full": maximum strength (used later for move hints / analysis)
 */
export type DifficultyId =
  | "beginner"
  | "easy"
  | "medium"
  | "hard"
  | "expert"
  | "full";

/**
 * Real UCI option bounds reported by Stockfish 19 Lite WASM (`stockfish-19-lite-single.js`)
 * when queried with the `uci` command:
 *   - option name Skill Level type spin default 20 min 0 max 20
 *   - option name UCI_LimitStrength type check default false
 *   - option name UCI_Elo type spin default 1320 min 1320 max 3190
 */
export const SKILL_LEVEL_RANGE = { min: 0, max: 20 } as const;
export const UCI_ELO_RANGE = { min: 1320, max: 3190 } as const;

export interface DifficultyConfig {
  /** Human-readable name for future UI selectors. */
  label: string;
  /** UCI "Skill Level" (0..20). Lower values intentionally introduce human-like mistakes. */
  skillLevel: number;
  /** Whether Stockfish should cap strength using UCI_Elo instead of Skill Level. */
  limitStrength: boolean;
  /**
   * Target rating when `limitStrength` is true (1320..3190 in Stockfish 19 Lite WASM).
   * Ignored when `limitStrength` is false.
   */
  uciElo?: number;
  /** Search stopping condition (shallow depth for weak bots, time budget for stronger play). */
  searchLimit: GoLimit;
}

/**
 * Editable difficulty table.
 *
 * Why beginner uses Skill Level + shallow depth instead of UCI_Elo:
 * Stockfish 19 Lite WASM enforces a minimum `UCI_Elo` of 1320, which is far too strong
 * for a casual beginner. Turning `UCI_LimitStrength` off, setting `Skill Level` to 0,
 * and capping the search to `depth 2` produces a genuinely approachable beginner opponent.
 *
 * These numbers are starting placeholders — feel free to tune them after playtesting.
 */
export const DIFFICULTY_CONFIGS: Record<DifficultyId, DifficultyConfig> = {
  beginner: {
    label: "Beginner",
    skillLevel: 0,
    limitStrength: false,
    searchLimit: { type: "depth", depth: 2 },
  },
  easy: {
    label: "Easy",
    skillLevel: 4,
    limitStrength: false,
    searchLimit: { type: "depth", depth: 4 },
  },
  medium: {
    label: "Medium",
    skillLevel: 20,
    limitStrength: true,
    uciElo: 1450,
    searchLimit: { type: "movetime", movetimeMs: 400 },
  },
  hard: {
    label: "Hard",
    skillLevel: 20,
    limitStrength: true,
    uciElo: 1850,
    searchLimit: { type: "movetime", movetimeMs: 650 },
  },
  expert: {
    label: "Expert",
    skillLevel: 20,
    limitStrength: true,
    uciElo: 2350,
    searchLimit: { type: "movetime", movetimeMs: 900 },
  },
  full: {
    label: "Full Strength",
    skillLevel: 20,
    limitStrength: false,
    searchLimit: { type: "movetime", movetimeMs: 1200 },
  },
};

/**
 * Convert a difficulty preset into UCI `setoption` commands.
 *
 * Why we always emit `UCI_LimitStrength` and `Skill Level`:
 * One engine instance may run a "beginner" bot move and then immediately run a "full"
 * hint search. Explicitly setting these options before every search ensures settings
 * from the previous search never leak into the next one.
 */
export function toUciOptionCommands(level: DifficultyId): string[] {
  const config = DIFFICULTY_CONFIGS[level];

  const commands = [
    `setoption name UCI_LimitStrength value ${config.limitStrength ? "true" : "false"}`,
    `setoption name Skill Level value ${config.skillLevel}`,
  ];

  if (config.limitStrength && config.uciElo !== undefined) {
    commands.push(`setoption name UCI_Elo value ${config.uciElo}`);
  }

  return commands;
}
