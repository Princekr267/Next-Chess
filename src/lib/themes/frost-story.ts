export interface SampleEvalPoint {
  ply: number;
  /** Pawn evaluation from White's perspective, bounded to [-6, 6]. */
  evalPawns: number;
  label?: string;
}

/** Large swing threshold (pawns) marking a visible crack-mark along the line. */
export const EVAL_SWING_THRESHOLD = 1.5;

/**
 * Small precomputed static evaluation trace of an illustrative sample game
 * (clearly labelled as a sample game; zero runtime engine).
 */
export const SAMPLE_EVAL_POINTS: readonly SampleEvalPoint[] = [
  { ply: 0, evalPawns: 0.2 },
  { ply: 2, evalPawns: 0.3 },
  { ply: 4, evalPawns: 0.1 },
  { ply: 6, evalPawns: 0.6 },
  { ply: 8, evalPawns: -1.4, label: "Blunder" },
  { ply: 10, evalPawns: -1.1 },
  { ply: 12, evalPawns: 0.8, label: "Tactic" },
  { ply: 14, evalPawns: 1.2 },
  { ply: 16, evalPawns: 3.1, label: "Fork" },
  { ply: 18, evalPawns: 2.7 },
  { ply: 20, evalPawns: 4.4 },
  { ply: 22, evalPawns: 5.2, label: "Winning" },
];

/** Returns true when a point represents a major eval swing (>= EVAL_SWING_THRESHOLD). */
export function isMajorEvalSwing(index: number, points = SAMPLE_EVAL_POINTS): boolean {
  if (index <= 0 || index >= points.length) return false;
  return Math.abs(points[index]!.evalPawns - points[index - 1]!.evalPawns) >= EVAL_SWING_THRESHOLD;
}
