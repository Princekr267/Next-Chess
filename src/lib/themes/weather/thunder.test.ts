import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createThunderScheduler,
  nextThunderGap,
  planThunder,
  swellDurationMs,
  swellKeyframes,
  swellOpacity,
  THUNDER,
  thunderBlockedMs,
} from "./thunder";
import { isCriticalMove } from "./thunder-events";
import { createRandom } from "./weather-core";

const plans = (gameRoute: boolean) => {
  const rand = createRandom(5);
  return Array.from({ length: 300 }, () => planThunder(rand, gameRoute));
};

describe("thunder rules", () => {
  it("spaces events 25 to 70 seconds apart", () => {
    expect(nextThunderGap(0)).toBe(25_000);
    expect(nextThunderGap(1)).toBe(70_000);
  });

  it("blocks the first 15 s and the 8 s after a check or result", () => {
    expect(thunderBlockedMs(14_000, Infinity)).toBe(1000);
    expect(thunderBlockedMs(60_000, 3000)).toBe(5000);
    expect(thunderBlockedMs(60_000, 8000)).toBe(0);
  });

  it("plans at most two pulses, a capped peak and a 0.3-2 s sound delay", () => {
    for (const [gameRoute, cap] of [[false, 0.22], [true, 0.08]] as const) {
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

  const start = (visible = true) => {
    const at: number[] = [];
    const t0 = Date.now();
    const scheduler = createThunderScheduler({
      rand: createRandom(11),
      now: Date.now,
      isGameRoute: () => false,
      visible,
      onThunder: () => at.push(Date.now() - t0),
    });
    return { at, scheduler };
  };

  it("keeps every gap inside 25-70 s over an hour", () => {
    const { at, scheduler } = start();
    vi.advanceTimersByTime(3_600_000);
    expect(at.length).toBeGreaterThan(50);
    at.reduce((previous, t) => {
      expect(t - previous).toBeGreaterThanOrEqual(25_000);
      expect(t - previous).toBeLessThanOrEqual(70_000);
      return t;
    }, 0);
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
    vi.advanceTimersByTime(24_999);
    expect(at).toEqual([]);
    vi.advanceTimersByTime(46_000);
    expect(at.length).toBe(1);
    scheduler.setVisible(false);
    vi.advanceTimersByTime(600_000);
    expect(at.length).toBe(1);
    scheduler.dispose();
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
