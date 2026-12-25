import { THUNDER_DELAY_MS } from "./thunder-events";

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
  /** Quieter light while a board is on the page. */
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

export function planThunder(rand: () => number, playing: boolean): ThunderPlan {
  const max = playing ? THUNDER.maxGamePeak : THUNDER.maxPeak;
  const near = rand();
  const peak = max * lerp(0.6, 1, near);
  const pulses = [{ atMs: 0, peak }];
  if (rand() < 0.45) pulses.push({ atMs: THUNDER.secondPulseAfterMs, peak: peak * 0.55 });
  // Light first, then sound: closer (brighter) strikes are heard sooner.
  return { peak, pulses, soundDelayMs: Math.round(lerp(THUNDER_DELAY_MS[1], THUNDER_DELAY_MS[0], near)) };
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

/** How long the bolt itself glows after its last pulse begins. */
const BOLT_TAIL_MS = 720;
/** The faint leader feels its way down before the strike lights it up. */
export const BOLT_LEADER_MS = 70;

export function boltDurationMs(plan: ThunderPlan): number {
  return plan.pulses[plan.pulses.length - 1].atMs + BOLT_LEADER_MS + BOLT_TAIL_MS;
}

/** Bolt brightness (0..1) at `tMs`: faint leader, sudden strike, then an afterglow for each pulse. */
export function boltLevel(plan: ThunderPlan, tMs: number): number {
  if (tMs <= 0 || tMs >= boltDurationMs(plan)) return 0;
  let level = 0;
  for (const { atMs, peak } of plan.pulses) {
    const t = tMs - atMs - BOLT_LEADER_MS;
    const top = peak / plan.peak;
    if (t < 0) {
      if (atMs === 0) level = Math.max(level, 0.28 * (tMs / BOLT_LEADER_MS));
    } else {
      const rise = Math.min(1, 0.28 + t / 28);
      const glow = 0.72 * Math.exp(-Math.max(0, t - 60) / 90) + 0.28 * (1 - t / BOLT_TAIL_MS);
      level = Math.max(level, Math.sqrt(top) * Math.min(rise, glow));
    }
  }
  return Math.max(0, Math.min(1, level));
}

export function boltKeyframes(plan: ThunderPlan): Array<{ opacity: number; offset: number }> {
  const total = boltDurationMs(plan);
  const steps = Math.ceil(total / 14);
  return Array.from({ length: steps + 1 }, (_, i) => ({ opacity: boltLevel(plan, (i / steps) * total), offset: i / steps }));
}

export interface ThunderSchedulerOptions {
  rand: () => number;
  now: () => number;
  isPlaying: () => boolean;
  visible: boolean;
  onThunder: (plan: ThunderPlan) => void;
}

export interface ThunderScheduler {
  noteMoment: () => void;
  setVisible: (visible: boolean) => void;
  dispose: () => void;
}

export function createThunderScheduler(options: ThunderSchedulerOptions): ThunderScheduler {
  const { rand, now, isPlaying, onThunder } = options;
  const startedAt = now();
  let lastMomentAt = -Infinity;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const clear = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const arm = (delayMs: number) => {
    clear();
    timer = setTimeout(fire, delayMs);
  };
  function fire() {
    timer = null;
    const at = now();
    const blocked = thunderBlockedMs(at - startedAt, at - lastMomentAt);
    if (blocked > 0) {
      arm(blocked + 500 + rand() * 4000);
      return;
    }
    onThunder(planThunder(rand, isPlaying()));
    arm(nextThunderGap(rand()));
  }

  if (options.visible) arm(firstThunderGap(rand()));

  return {
    noteMoment: () => {
      lastMomentAt = now();
    },
    // A returning tab waits a full gap, so thunder never greets the user.
    setVisible: (visible) => {
      if (disposed) return;
      clear();
      if (visible) arm(nextThunderGap(rand()));
    },
    dispose: () => {
      disposed = true;
      clear();
    },
  };
}
