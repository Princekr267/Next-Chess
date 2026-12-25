import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createThunderScheduler,
  firstThunderGap,
  nextThunderGap,
  planThunder,
  swellDurationMs,
  swellKeyframes,
  swellOpacity,
  THUNDER,
  thunderBlockedMs,
} from "./thunder";
import { isCriticalMove } from "./thunder-events";
import { STORM_LEVELS, type StormThunder } from "./storm";
import { createRandom } from "./weather-core";

const plans = (gameRoute: boolean) => {
  const rand = createRandom(5);
  return Array.from({ length: 300 }, () => planThunder(rand, gameRoute));
};

describe("thunder rules", () => {
  it("spaces events 16 to 44 seconds apart, with an earlier first one", () => {
    expect(nextThunderGap(0)).toBe(16_000);
    expect(nextThunderGap(1)).toBe(44_000);
    expect(firstThunderGap(0)).toBe(8000);
    expect(firstThunderGap(1)).toBe(15_000);
  });

  it("blocks the first 8 s and the 8 s after a check or result", () => {
    expect(thunderBlockedMs(7000, Infinity)).toBe(1000);
    expect(thunderBlockedMs(60_000, 3000)).toBe(5000);
    expect(thunderBlockedMs(60_000, 8000)).toBe(0);
  });

  it("plans at most two pulses, a capped peak and a 0.3-2 s sound delay", () => {
    for (const [gameRoute, cap] of [[false, 0.28], [true, 0.08]] as const) {
      const all = plans(gameRoute);
      for (const plan of all) {
        expect(plan.pulses.length).toBeLessThanOrEqual(THUNDER.maxPulses);
        expect(plan.soundDelayMs).toBeGreaterThanOrEqual(300);
        expect(plan.soundDelayMs).toBeLessThanOrEqual(2000);
        for (const { opacity } of swellKeyframes(plan)) expect(opacity).toBeLessThanOrEqual(cap);
      }
      expect(new Set(all.map((p) => p.pulses.length))).toEqual(new Set([1, 2]));
    }
  });

  it("rises in 120 ms, then only fades, for a single pulse", () => {
    const plan = { peak: 0.2, pulses: [{ atMs: 0, peak: 0.2 }], soundDelayMs: 500 };
    expect(swellOpacity(plan, 0)).toBe(0);
    expect(swellOpacity(plan, 120)).toBeCloseTo(0.2);
    for (let t = 140; t <= 1020; t += 20) {
      expect(swellOpacity(plan, t)).toBeLessThanOrEqual(swellOpacity(plan, t - 20));
    }
    expect(swellOpacity(plan, swellDurationMs(plan))).toBe(0);
  });

  it("brightens at most twice per event, so it cannot flicker", () => {
    for (const plan of plans(false)) {
      const levels = swellKeyframes(plan).map((k) => k.opacity);
      let rises = 0;
      for (let i = 1; i < levels.length; i += 1) {
        const rising = levels[i] > levels[i - 1] + 1e-9;
        const wasRising = i > 1 && levels[i - 1] > levels[i - 2] + 1e-9;
        if (rising && !wasRising) rises += 1;
      }
      expect(rises).toBeLessThanOrEqual(2);
    }
  });
});

describe("createThunderScheduler", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  let storm: StormThunder | null = null;
  beforeEach(() => {
    storm = STORM_LEVELS[2].thunder;
  });

  const start = (visible = true) => {
    const at: number[] = [];
    const t0 = Date.now();
    const scheduler = createThunderScheduler({
      rand: createRandom(11),
      now: Date.now,
      isGameRoute: () => false,
      storm: () => storm,
      visible,
      onThunder: () => at.push(Date.now() - t0),
    });
    return { at, scheduler };
  };

  it("keeps every later gap inside 16-44 s over an hour", () => {
    const { at, scheduler } = start();
    vi.advanceTimersByTime(3_600_000);
    expect(at.length).toBeGreaterThan(50);
    expect(at[0]).toBeGreaterThanOrEqual(8000);
    expect(at[0]).toBeLessThanOrEqual(15_000);
    at.reduce((previous, t) => {
      expect(t - previous).toBeGreaterThanOrEqual(16_000);
      expect(t - previous).toBeLessThanOrEqual(44_000);
      return t;
    });
    scheduler.dispose();
  });

  it("never fires within 8 s after a check", () => {
    const { at, scheduler } = start();
    const checks: number[] = [];
    for (let t = 0; t < 1_800_000; t += 11_000) {
      scheduler.noteMoment();
      checks.push(t);
      vi.advanceTimersByTime(11_000);
    }
    expect(at.length).toBeGreaterThan(5);
    for (const t of at) {
      const lastCheck = checks.filter((c) => c <= t).pop() ?? -Infinity;
      expect(t - lastCheck).toBeGreaterThanOrEqual(8000);
    }
    scheduler.dispose();
  });

  it("stays silent in a hidden tab and waits a full gap on return", () => {
    const { at, scheduler } = start(false);
    vi.advanceTimersByTime(600_000);
    expect(at).toEqual([]);
    scheduler.setVisible(true);
    vi.advanceTimersByTime(15_999);
    expect(at).toEqual([]);
    vi.advanceTimersByTime(28_002);
    expect(at.length).toBeGreaterThanOrEqual(1);
    const heard = at.length;
    scheduler.setVisible(false);
    vi.advanceTimersByTime(600_000);
    expect(at.length).toBe(heard);
    scheduler.dispose();
  });

  it("follows the rain: more strikes in a storm, none in a drizzle", () => {
    const count = (level: number) => {
      storm = STORM_LEVELS[level].thunder;
      const { at, scheduler } = start();
      vi.advanceTimersByTime(1_800_000);
      scheduler.dispose();
      return at.length;
    };
    const steady = count(2);
    expect(count(3)).toBeGreaterThan(steady);
    expect(count(4)).toBeGreaterThan(steady * 2);
    expect(count(0)).toBe(0);
  });

  it("answers the slider at once, and keeps still in a hidden tab", () => {
    const { at, scheduler } = start();
    vi.advanceTimersByTime(60_000);
    const before = at.length;
    storm = null;
    scheduler.stormChanged();
    vi.advanceTimersByTime(300_000);
    expect(at.length).toBe(before);
    storm = STORM_LEVELS[4].thunder;
    scheduler.stormChanged();
    vi.advanceTimersByTime(6000);
    expect(at.length).toBe(before + 1);
    scheduler.setVisible(false);
    scheduler.stormChanged();
    expect(vi.getTimerCount()).toBe(0);
    scheduler.dispose();
  });

  it("brings storm strikes nearer without raising the light cap", () => {
    const rand = createRandom(3);
    const mean = (distance: number) =>
      Array.from({ length: 400 }, () => planThunder(rand, false, distance)).reduce((sum, p) => {
        expect(p.peak).toBeLessThanOrEqual(THUNDER.maxPeak);
        return sum + p.soundDelayMs / 400;
      }, 0);
    expect(mean(0.45)).toBeLessThan(mean(1));
  });

  it("leaves no timer behind", () => {
    for (let i = 0; i < 20; i += 1) {
      const { scheduler } = start();
      scheduler.dispose();
      scheduler.setVisible(true);
    }
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("isCriticalMove", () => {
  it("spots checks, mates and draws but not quiet moves", () => {
    expect(isCriticalMove({ san: "Qh5+" }, null)).toBe(true);
    expect(isCriticalMove({ san: "Qxf7#" }, null)).toBe(true);
    expect(isCriticalMove({ san: "Kd2" }, { isDraw: () => true })).toBe(true);
    expect(isCriticalMove({ san: "e4" }, { inCheck: () => false })).toBe(false);
    expect(isCriticalMove(null, null)).toBe(false);
  });
});
