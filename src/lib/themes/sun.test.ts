import { beforeEach, describe, expect, it } from "vitest";
import {
  applySunCssVars,
  clearSunCssVars,
  resetSunMetaThrottleForTests,
  sunPhaseFromDate,
  sunPhaseFromPlies,
  sunState,
} from "./sun";

describe("SUMMER sunState & sun progression engine", () => {
  beforeEach(() => {
    clearSunCssVars();
    resetSunMetaThrottleForTests();
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.remove());
  });

  it("matches exact named keyframes at sunrise, midday, and sunset", () => {
    const rise = sunState(0);
    expect(rise.label).toBe("Sunrise");
    expect(rise.timeText).toBe("06:00");
    expect(rise.dx).toBeGreaterThan(0.5);
    expect(rise.shadowLength).toBeGreaterThan(1.5);
    expect(rise.tintMix).toBeLessThanOrEqual(0.12);

    const noon = sunState(0.5);
    expect(noon.label).toBe("Midday");
    expect(noon.timeText).toBe("12:15");
    expect(Math.abs(noon.dx)).toBeLessThan(0.01);
    expect(noon.shadowLength).toBeCloseTo(0.85, 2);
    expect(noon.tintMix).toBe(0);

    const set = sunState(1);
    expect(set.label).toBe("Sunset");
    expect(set.timeText).toBe("18:30");
    expect(set.dx).toBeLessThan(-0.5);
    expect(set.shadowLength).toBeGreaterThan(1.5);
    expect(set.tintMix).toBeLessThanOrEqual(0.12);
  });

  it("is continuous (zero jumps) and has monotonic elevation up to midday and down to sunset", () => {
    let prev = sunState(0);
    for (let i = 1; i <= 100; i += 1) {
      const curr = sunState(i / 100);
      expect(Math.abs(curr.x - prev.x)).toBeLessThan(0.03);
      expect(Math.abs(curr.y - prev.y)).toBeLessThan(0.03);
      expect(Math.abs(curr.shadowLength - prev.shadowLength)).toBeLessThan(0.08);
      if (i <= 50) {
        // y shrinks toward 0 as sun rises toward zenith
        expect(curr.y).toBeLessThanOrEqual(prev.y + 1e-6);
      } else {
        // y grows back toward 1 as sun descends to sunset
        expect(curr.y).toBeGreaterThanOrEqual(prev.y - 1e-6);
      }
      prev = curr;
    }
  });

  it("maps live local time safely without geolocation and game plies cleanly", () => {
    const noon = sunPhaseFromDate(new Date(2026, 4, 15, 12, 15, 0));
    expect(noon.isSunDown).toBe(false);
    expect(noon.phase).toBeCloseTo(0.5, 2);

    const night = sunPhaseFromDate(new Date(2026, 4, 15, 21, 0, 0));
    expect(night.isSunDown).toBe(true);
    expect(night.phase).toBe(1);
    expect(night.notice).toBe("The sun is down: showing sunset");

    expect(sunPhaseFromPlies(0, false)).toBeCloseTo(0.1, 4);
    expect(sunPhaseFromPlies(40, false)).toBeCloseTo(0.5, 4);
    expect(sunPhaseFromPlies(80, false)).toBeCloseTo(0.9, 4);
    expect(sunPhaseFromPlies(12, true)).toBe(1);
  });

  it("applies CSS variables and throttles runtime theme-color updates to <= 1/sec", () => {
    const root = document.documentElement;
    applySunCssVars(sunState(0), { nowMs: 1000, throttleMs: 1000 });
    expect(root.style.getPropertyValue("--shade-hue")).toBe("78, 42, 88");
    const firstMeta = document
      .querySelector('meta[name="theme-color"]')
      ?.getAttribute("content");

    // 200ms later: CSS vars update, theme-color meta throttled
    applySunCssVars(sunState(0.5), { nowMs: 1200, throttleMs: 1000 });
    expect(root.style.getPropertyValue("--shade-hue")).toBe("11, 92, 108");
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe(firstMeta);

    // >= 1000ms later: theme-color meta updates
    applySunCssVars(sunState(1), { nowMs: 2500, throttleMs: 1000 });
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe(sunState(1).themeColor);

    clearSunCssVars(root);
    expect(root.style.getPropertyValue("--shade-hue")).toBe("");
  });
});
