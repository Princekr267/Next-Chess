import type { StormThunder } from "./storm";

/**
 * Thunder timing, guard rules and light curve. Pure apart from the timer held
 * by `createThunderScheduler`.
 */

export const THUNDER = {
  minGapMs: 16_000,
  maxGapMs: 44_000,
  /** The first strike comes sooner than the usual gap, but never right away. */
  firstGapMs: [8_000, 15_000],
  quietStartMs: 8_000,
  /** Nothing this soon after a check, checkmate or result. */
  momentGuardMs: 8_000,
  riseMs: 120,
  decayMs: 900,
  secondPulseAfterMs: 250,
  maxPeak: 0.28,
  /** Quieter light on the game route. */
  maxGamePeak: 0.08,
  maxPulses: 2,
} as const;

export interface ThunderPlan {
  peak: number;
  /** Peak opacity and start time of each pulse. */
  pulses: ReadonlyArray<{ atMs: number; peak: number }>;
  soundDelayMs: number;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));

export function nextThunderGap(roll: number): number {
  return lerp(THUNDER.minGapMs, THUNDER.maxGapMs, roll);
}

export function firstThunderGap(roll: number): number {
  return lerp(THUNDER.firstGapMs[0], THUNDER.firstGapMs[1], roll);
}

/** Milliseconds until thunder is allowed again; 0 means it may happen now. */
export function thunderBlockedMs(sinceStartMs: number, sinceMomentMs: number): number {
  return Math.max(
    0,
    THUNDER.quietStartMs - sinceStartMs,
    THUNDER.momentGuardMs - sinceMomentMs,
  );
}

/** `distance` below 1 favours near strikes; the light cap never changes. */
export function planThunder(rand: () => number, gameRoute: boolean, distance = 1): ThunderPlan {
  const max = gameRoute ? THUNDER.maxGamePeak : THUNDER.maxPeak;
  const near = Math.pow(rand(), distance);
  const peak = max * lerp(0.6, 1, near);
  const pulses = [{ atMs: 0, peak }];
  if (rand() < 0.45) pulses.push({ atMs: THUNDER.secondPulseAfterMs, peak: peak * 0.55 });
  // Light first, then sound: closer (brighter) strikes are heard sooner.
  return { peak, pulses, soundDelayMs: Math.round(lerp(2000, 300, near)) };
}

export function swellDurationMs(plan: ThunderPlan): number {
  const last = plan.pulses[plan.pulses.length - 1];
  return last.atMs + THUNDER.riseMs + THUNDER.decayMs;
}

/** Overlay opacity at `tMs`. Overlapping pulses never exceed the plan's peak. */
export function swellOpacity(plan: ThunderPlan, tMs: number): number {
  let sum = 0;
  for (const pulse of plan.pulses) {
    const t = tMs - pulse.atMs;
    if (t <= 0) continue;
    if (t < THUNDER.riseMs) {
      const u = t / THUNDER.riseMs;
      sum += pulse.peak * u * u * (3 - 2 * u);
    } else if (t < THUNDER.riseMs + THUNDER.decayMs) {
      sum += pulse.peak * Math.pow(1 - (t - THUNDER.riseMs) / THUNDER.decayMs, 1.8);
    }
  }
  return Math.min(plan.peak, sum);
}

export function swellKeyframes(plan: ThunderPlan): Array<{ opacity: number; offset: number }> {
  const total = swellDurationMs(plan);
  const steps = Math.ceil(total / 40);
  return Array.from({ length: steps + 1 }, (_, i) => ({
    opacity: swellOpacity(plan, (i / steps) * total),
    offset: i / steps,
  }));
}

export interface ThunderSchedulerOptions {
  rand: () => number;
  now: () => number;
  isGameRoute: () => boolean;
  /** The current storm; `null` means no thunder for now. */
  storm: () => StormThunder | null;
  visible: boolean;
  onThunder: (plan: ThunderPlan) => void;
}

export interface ThunderScheduler {
  noteMoment: () => void;
  /** The rain changed: start a fresh, shorter wait at the new pace. */
  stormChanged: () => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function createThunderScheduler(options: ThunderSchedulerOptions): ThunderScheduler {
  const { rand, now, isGameRoute, storm, onThunder } = options;
  const startedAt = now();
  let lastMomentAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  let visible = options.visible;

  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const arm = (delayMs: number) => {
    clear();
    timer = setTimeout(fire, delayMs);
  };
  const armGap = (gapMs: number) => {
    const thunder = storm();
    if (thunder && visible) arm(gapMs * thunder.gap);
    else clear();
  };
  function fire() {
    timer = null;
    const thunder = storm();
    if (!thunder) return;
    const at = now();
    const blocked = thunderBlockedMs(at - startedAt, at - lastMomentAt);
    if (blocked > 0) {
      arm(blocked + 500 + rand() * 4000);
      return;
    }
    onThunder(planThunder(rand, isGameRoute(), thunder.distance));
    armGap(nextThunderGap(rand()));
  }

  armGap(firstThunderGap(rand()));

  return {
    noteMoment: () => {
      lastMomentAt = now();
    },
    // A returning tab waits a full gap, so thunder never greets the user.
    setVisible: (next) => {
      if (disposed) return;
      visible = next;
      armGap(nextThunderGap(rand()));
    },
    stormChanged: () => {
      if (!disposed) armGap(firstThunderGap(rand()));
    },
    dispose: () => {
      disposed = true;
      clear();
    },
  };
}
