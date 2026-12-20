import { LANDING_BOT_TIERS } from "@/lib/landing-content";
import { clamp01, lerp, segmentProgress } from "@/lib/scroll/math";

/**
 * Staggered frost corner/edge layer opacity (1 -> 0) during Clearing (P < 0.30).
 * Layer 0 clears first, layer 3 last.
 */
export function frostLayerOpacity(p: number, layerIndex: number, totalLayers = 4): number {
  const span = 0.28;
  const width = 0.14;
  const step = totalLayers > 1 ? (span - width) / (totalLayers - 1) : 0;
  const start = Math.max(0, layerIndex) * step;
  return clamp01(1 - segmentProgress(p, start, start + width));
}

/** Staggered subtle drift offset (px) for each clearing frost layer. */
export function frostLayerDriftPx(p: number, layerIndex: number): number {
  const sign = layerIndex % 2 === 0 ? -1 : 1;
  return sign * segmentProgress(p, 0, 0.3) * (12 + layerIndex * 4);
}

/** Ice-thickness ladder active level (0..4) mapped across Chapter 2 (0.30 <= P <= 0.70). */
export function frostLadderLevel(p: number): number {
  const local = segmentProgress(p, 0.3, 0.7);
  return Math.min(
    LANDING_BOT_TIERS.length - 1,
    Math.max(0, Math.round(local * (LANDING_BOT_TIERS.length - 1))),
  );
}

/** Hairline crack SVG draw progress (0..1) propagating down the ice ladder. */
export function crackDrawProgress(p: number): number {
  return segmentProgress(p, 0.3, 0.7);
}

/** Frost vein draw progress (0..1) joining Host and Guest window panes (0.72..0.90). */
export function veinJoinProgress(p: number): number {
  return segmentProgress(p, 0.72, 0.9);
}

/** Warm amber lamp turns on inside the Guest pane once the vein finishes joining. */
export function isJoinedLightOn(p: number): boolean {
  return clamp01(p) >= 0.9;
}

/** Evaluation chart reveal progress (0..1) for the post-stage sample analysis crack. */
export function sampleEvalDrawProgress(p: number): number {
  return lerp(0.12, 1, clamp01(p));
}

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
