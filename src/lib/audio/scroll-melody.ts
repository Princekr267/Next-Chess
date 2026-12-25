/**
 * Turns hero scrolling into a tune: the story is divided into steps, each step
 * is one note of the theme's melody, and scrolling back plays it backwards.
 */

export const SCROLL_STEPS = 32;
/** Fast scrolling skips notes instead of smearing them together. */
export const MIN_NOTE_GAP_MS = 95;
/** A jump this far in one frame is a link or a reload, not scrolling. */
const JUMP_STEPS = 9;

export interface ScrollNote {
  step: number;
  /** True on the first note of a chapter, which is played as a chord. */
  chapter: boolean;
}

export interface ScrollMelody {
  /** Feed the story position (0..1); returns the note to play, if any. */
  move: (progress: number, nowMs: number) => ScrollNote | null;
}

export function createScrollMelody(chapters = 3): ScrollMelody {
  let lastStep: number | null = null;
  let lastAt = -Infinity;

  return {
    move: (progress, nowMs) => {
      const p = Math.min(1, Math.max(0, progress));
      const step = Math.min(SCROLL_STEPS - 1, Math.floor(p * SCROLL_STEPS));
      if (lastStep === null || Math.abs(step - lastStep) > JUMP_STEPS) {
        lastStep = step;
        return null;
      }
      if (step === lastStep || nowMs - lastAt < MIN_NOTE_GAP_MS) return null;
      const chapterOf = (s: number) => Math.floor((s / SCROLL_STEPS) * chapters);
      const chapter = chapterOf(step) !== chapterOf(lastStep);
      lastStep = step;
      lastAt = nowMs;
      return { step, chapter };
    },
  };
}
