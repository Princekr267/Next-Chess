/**
 * Eases a pinned story toward the real scroll position. The page background,
 * the hero's exit and the 3D camera all read the same eased values, so they
 * move as one instead of each lagging by its own amount.
 */

export interface SmoothValue {
  value: number;
  velocity: number;
}

/**
 * Critically damped step toward `target`: no overshoot, no jolt when the target
 * jumps by a mouse-wheel notch, and the same motion at any frame rate.
 */
export function smoothDamp(state: SmoothValue, target: number, smoothTime: number, dtSec: number): void {
  if (!(dtSec > 0)) return;
  const omega = 2 / Math.max(0.0001, smoothTime);
  const decay = Math.exp(-omega * dtSec);
  const change = state.value - target;
  const temp = (state.velocity + omega * change) * dtSec;
  state.velocity = (state.velocity - omega * temp) * decay;
  state.value = target + (change + temp) * decay;
}

/** Share of the gap to close this frame, for a simple exponential follow. */
export function followShare(ratePerSec: number, dtSec: number): number {
  return 1 - Math.exp(-ratePerSec * Math.max(0, dtSec));
}

const PROGRESS_SEC = 0.3;
const EXIT_SEC = 0.13;
const SETTLED = 0.0004;

export interface StoryPosition {
  progress: number;
  exit: number;
}

/** Runs only while the eased position is still catching up with the scroll. */
export function mountSmoothStory(options: {
  read: () => StoryPosition | null;
  write: (position: StoryPosition) => void;
  /** Follow the scroll exactly, with no easing. */
  instant: boolean;
}): () => void {
  const { read, write, instant } = options;
  const progress: SmoothValue = { value: 0, velocity: 0 };
  const exit: SmoothValue = { value: 0, velocity: 0 };
  let rafId: number | null = null;
  let lastTime = 0;

  const snap = (target: StoryPosition) => {
    progress.value = target.progress;
    exit.value = target.exit;
    progress.velocity = exit.velocity = 0;
    write(target);
  };

  const frame = (now: number) => {
    rafId = null;
    const target = read();
    if (!target) return;
    if (instant) {
      snap(target);
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    smoothDamp(progress, target.progress, PROGRESS_SEC, dt);
    smoothDamp(exit, target.exit, EXIT_SEC, dt);
    const settled =
      Math.abs(progress.value - target.progress) < SETTLED &&
      Math.abs(exit.value - target.exit) < SETTLED &&
      Math.abs(progress.velocity) < 0.004 &&
      Math.abs(exit.velocity) < 0.004;
    if (settled) {
      snap(target);
      return;
    }
    write({ progress: progress.value, exit: exit.value });
    rafId = window.requestAnimationFrame(frame);
  };

  const schedule = () => {
    if (rafId !== null) return;
    lastTime = performance.now();
    rafId = window.requestAnimationFrame(frame);
  };

  const first = read();
  if (first) snap(first);
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", schedule, { passive: true });
  return () => {
    if (rafId !== null) window.cancelAnimationFrame(rafId);
    window.removeEventListener("scroll", schedule);
    window.removeEventListener("resize", schedule);
  };
}
