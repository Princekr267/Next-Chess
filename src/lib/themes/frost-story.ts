import { LANDING_BOT_TIERS } from "@/lib/landing-content";
import { clamp01, lerp, segmentProgress } from "@/lib/scroll/math";

export const FROST_EXAMPLE_CODE = "F4W8N2";

/** Frost veil opacity (0.46 -> 0.04) as user clears the winter window across P 0..0.60. */
export function frostVeilOpacity(p: number): number {
  return lerp(0.46, 0.04, segmentProgress(p, 0, 0.6));
}

/** Normalized fill (0..1) of the etched frost Stockfish gauge across Chapter 2 (0.30..0.70). */
export function frostGaugeFill(p: number): number {
  return segmentProgress(p, 0.3, 0.7);
}

/** Active bot tier index (0..4) corresponding to the current Frost gauge fill. */
export function frostActiveTierIndex(p: number): number {
  const fill = frostGaugeFill(p);
  return Math.min(
    LANDING_BOT_TIERS.length - 1,
    Math.max(0, Math.round(fill * (LANDING_BOT_TIERS.length - 1))),
  );
}

/** Subtle frosted-glass reveal opacity for Chapter 3 example room tiles (0.72..0.92). */
export function frostTileOpacity(p: number, idx: number, total = 6): number {
  const spanStart = 0.72;
  const spanEnd = 0.94;
  const windowSize = 0.08;
  const step = total > 1 ? (spanEnd - spanStart - windowSize) / (total - 1) : 0;
  const start = spanStart + Math.max(0, idx) * step;
  return clamp01(0.2 + segmentProgress(p, start, start + windowSize) * 0.8);
}
