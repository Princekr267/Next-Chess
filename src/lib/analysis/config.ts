import type { AnalysisSpeedId, MoveLabel } from "./types";

/**
 * Single configuration hub for post-game Stockfish analysis math & presets.
 * NOTE: Every formula constant and threshold below is a tunable approximation —
 * published chess platforms disagree on exact cutoffs, so do NOT treat or label
 * these values as identical to Lichess or any third-party engine scorer.
 */

export const ANALYSIS_VERSION = 1;

/** Server persistence guard (~30 KB JSON limit on `matches.analysis`). */
export const MAX_ANALYSIS_BYTES = 30 * 1024;

/** Steepness factor used to map centipawns to expected win percentage (0..100). */
export const WIN_PERCENT_CP_COEFF = 0.00368208;

/** Coefficients for converting win% loss into a simplified move accuracy percentage (0..100). */
export const ACCURACY_SCALE = 103.1668;
export const ACCURACY_DECAY = 0.04354;
export const ACCURACY_OFFSET = 3.1669;

/**
 * Tunable win%-loss cutoffs (in percentage points) for classifying moves.
 * Sources disagree on ideal cutoffs; tune here in one place.
 */
export const MOVE_LOSS_THRESHOLDS = {
  best: 2,
  good: 5,
  inaccuracy: 10,
  mistake: 15,
} as const;

export const MOVE_LABEL_META: Record<
  MoveLabel,
  { label: string; mark: string; badgeClass: string }
> = {
  best: { label: "Best", mark: "★", badgeClass: "camp-badge-teal" },
  good: { label: "Good", mark: "✓", badgeClass: "camp-badge-slate" },
  inaccuracy: { label: "Inaccuracy", mark: "?!", badgeClass: "camp-badge-yellow" },
  mistake: { label: "Mistake", mark: "?", badgeClass: "camp-badge-orange" },
  blunder: { label: "Blunder", mark: "??", badgeClass: "camp-badge-red" },
};

/**
 * Phase rules (documented & configurable):
 * - Opening: first 20 plies (`ply <= 20`, i.e., first 10 moves each).
 * - Endgame: when BOTH sides have at most `ENDGAME_MAX_SIDE_MATERIAL` non-king
 *   material left on the board (P=1, N=3, B=3, R=5, Q=9; default <= 13, e.g., Q+Minor or 2R+Minor).
 * - Middlegame: everything in between.
 */
export const PHASE_CONFIG = {
  openingMaxPly: 20,
  endgameMaxSideMaterial: 13,
} as const;

/** Top N largest-loss moves surfaced in the Summary "Critical moments" list. */
export const MAX_CRITICAL_MOMENTS = 3;

export interface AnalysisSpeedPreset {
  id: AnalysisSpeedId;
  label: string;
  movetimeMs: number;
  description: string;
}

export const ANALYSIS_SPEED_PRESETS: Record<AnalysisSpeedId, AnalysisSpeedPreset> = {
  quick: {
    id: "quick",
    label: "Quick",
    movetimeMs: 120,
    description: "~120 ms per position",
  },
  standard: {
    id: "standard",
    label: "Standard",
    movetimeMs: 250,
    description: "~250 ms per position",
  },
  deep: {
    id: "deep",
    label: "Deep",
    movetimeMs: 600,
    description: "~600 ms per position",
  },
};

export const DEFAULT_ANALYSIS_SPEED: AnalysisSpeedId = "standard";

/** UI update throttle interval during sequential search (<= ~4 updates/sec). */
export const ANALYSIS_UI_THROTTLE_MS = 250;
