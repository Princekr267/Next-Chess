import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createRandom } from "../weather/weather-core";
import {
  createFlightScheduler,
  FLIGHT_GAP_MS,
  MAX_GULLS,
  nextFlightGap,
  planFlight,
} from "./gull-flight";

describe("planFlight", () => {
  const rand = createRandom(5);
  const plans = Array.from({ length: 400 }, () => planFlight(rand, 1280));

  it("flies one to three gulls, in both directions", () => {
    expect(new Set(plans.map((p) => p.gulls.length))).toEqual(new Set([1, 2, 3]));
    expect(Math.max(...plans.map((p) => p.gulls.length))).toBe(MAX_GULLS);
    const right = plans.filter((p) => p.direction === "right").length;
    expect(right).toBeGreaterThan(140);
    expect(right).toBeLessThan(260);
  });

  it("stays in the upper sky on a gentle path", () => {
    for (const p of plans) {
      expect(p.altitude).toBeGreaterThanOrEqual(9);
      expect(p.altitude).toBeLessThanOrEqual(30);
      expect(Math.abs(p.rise)).toBeLessThanOrEqual(34);
      expect(Math.abs(p.bow)).toBeLessThanOrEqual(26);
      expect(p.durationSec).toBeCloseTo((1280 + 480) / p.speed);
    }
  });

  it("makes farther birds smaller and slower", () => {
    const far = plans.filter((p) => p.nearness < 0.2);
    const near = plans.filter((p) => p.nearness > 0.8);
    expect(Math.max(...far.map((p) => p.speed))).toBeLessThan(Math.min(...near.map((p) => p.speed)));
    expect(Math.max(...far.map((p) => p.gulls[0].scale))).toBeLessThan(
      Math.min(...near.map((p) => p.gulls[0].scale)),
    );
  });
});

describe("createFlightScheduler", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("waits 20 to 45 seconds", () => {
    expect(nextFlightGap(() => 0)).toBe(FLIGHT_GAP_MS[0]);
    expect(nextFlightGap(() => 1)).toBe(FLIGHT_GAP_MS[1]);
  });

  it("never starts a second flight before the first has landed", () => {
    const onFlight = vi.fn();
    const s = createFlightScheduler({ rand: () => 0, visible: true, onFlight });
    vi.advanceTimersByTime(19_999);
    expect(onFlight).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onFlight).toHaveBeenCalledTimes(1);
    s.setVisible(false);
    s.setVisible(true);
    vi.advanceTimersByTime(300_000);
    expect(onFlight).toHaveBeenCalledTimes(1);
    s.landed();
    vi.advanceTimersByTime(20_000);
    expect(onFlight).toHaveBeenCalledTimes(2);
    s.dispose();
  });

  it("rests while the tab is hidden and after disposal", () => {
    const onFlight = vi.fn();
    const s = createFlightScheduler({ rand: () => 0, visible: false, onFlight });
    vi.advanceTimersByTime(100_000);
    s.setVisible(true);
    s.setVisible(false);
    vi.advanceTimersByTime(100_000);
    s.setVisible(true);
    s.dispose();
    s.landed();
    vi.advanceTimersByTime(100_000);
    expect(onFlight).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});
