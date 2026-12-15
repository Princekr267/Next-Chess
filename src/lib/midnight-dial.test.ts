import { describe, expect, it } from "vitest";
import {
  buildMidnightConfettiSpecs,
  computeClockDialState,
  didCrossMidnightNewYear,
} from "./midnight-dial";

describe("THEMES-v2 P3 Midnight dial & confetti helpers", () => {
  it("computes local countdown progress on Dec 27..Dec 31 and clock angles elsewhere", () => {
    const dec31Late = new Date(2026, 11, 31, 23, 59, 0);
    const countdown = computeClockDialState(dec31Late);
    expect(countdown.isCountdownWindow).toBe(true);
    expect(countdown.formattedCountdown).toBe("0h 01m 00s to New Year");
    expect(countdown.countdownProgress).toBeGreaterThan(0.99);

    const midYear = new Date(2026, 6, 15, 15, 30, 0);
    const normal = computeClockDialState(midYear);
    expect(normal.isCountdownWindow).toBe(false);
    expect(normal.hourAngleDeg).toBe(105);
    expect(normal.minuteAngleDeg).toBe(180);
  });

  it("triggers midnight strike only on the Dec 31 -> Jan 1 00:00 boundary", () => {
    const before = new Date(2026, 11, 31, 23, 59, 59);
    const atMidnight = new Date(2027, 0, 1, 0, 0, 0);
    const laterJan1 = new Date(2027, 0, 1, 0, 5, 0);

    expect(didCrossMidnightNewYear(before, atMidnight)).toBe(true);
    expect(didCrossMidnightNewYear(before, laterJan1)).toBe(false);
    expect(didCrossMidnightNewYear(atMidnight, laterJan1)).toBe(false);
  });

  it("produces deterministic bounded win-confetti specs", () => {
    const a = buildMidnightConfettiSpecs("win-1", 24);
    const b = buildMidnightConfettiSpecs("win-1", 24);
    const over = buildMidnightConfettiSpecs("win-1", 200);

    expect(a).toEqual(b);
    expect(a.length).toBe(24);
    expect(over.length).toBe(32);
  });
});
