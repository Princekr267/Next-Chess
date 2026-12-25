/**
 * Pure scroll-story math helpers shared across all themes and unit tests.
 * Framework-agnostic, zero DOM access, zero side effects.
 */

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

export function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * clamp01(t);
}

/** Maps a global scroll progress `p` (0..1) into a normalized sub-range `[start, end]`. */
export function segmentProgress(p: number, start: number, end: number): number {
  if (end <= start) return p >= end ? 1 : 0;
  return clamp01((clamp01(p) - start) / (end - start));
}

/**
 * Pure chapter resolver matching the 3-chapter sticky story split:
 * - 0: P < 0.3
 * - 1: 0.3 <= P < 0.7
 * - 2: P >= 0.7
 */
export function chapterIndex(p: number): 0 | 1 | 2 {
  const u = clamp01(p);
  if (u < 0.3) return 0;
  if (u < 0.7) return 1;
  return 2;
}

/** Share of a screen over which a pinned story hands over to the next section. */
export const STORY_EXIT_SCREENS = 0.9;

/** Pixels of scroll that drive the story itself; 0 when it is not pinned. */
export function storyTrack(storyHeight: number, viewHeight: number): number {
  if (storyHeight < viewHeight * 2) return 0;
  return Math.max(1, storyHeight - viewHeight * (1 + STORY_EXIT_SCREENS));
}

/**
 * Splits a pinned story's scroll into its own progress and a final `exit`,
 * during which the hero dissolves into the section rising over it.
 */
export function storyScroll(
  scrolled: number,
  storyHeight: number,
  viewHeight: number,
): { progress: number; exit: number } {
  const track = storyTrack(storyHeight, viewHeight);
  if (track === 0) return { progress: 0, exit: 0 };
  return {
    progress: clamp01(scrolled / track),
    exit: clamp01((scrolled - track) / (viewHeight * STORY_EXIT_SCREENS)),
  };
}

export interface KeyframeStop {
  p: number;
  value: number;
}

/** Linearly interpolates a sorted array of `{ p, value }` keyframe stops. */
export function interpolateKeyframes(
  p: number,
  stops: readonly KeyframeStop[],
): number {
  if (stops.length === 0) return 0;
  const u = clamp01(p);
  const first = stops[0]!;
  if (u <= first.p) return first.value;
  for (let i = 1; i < stops.length; i += 1) {
    const prev = stops[i - 1]!;
    const curr = stops[i]!;
    if (u <= curr.p) {
      const localT = segmentProgress(u, prev.p, curr.p);
      return lerp(prev.value, curr.value, localT);
    }
  }
  return stops[stops.length - 1]!.value;
}
