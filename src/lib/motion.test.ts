import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  MOTION_DURATIONS,
  REDUCE_MOTION_STORAGE_KEY,
  readReduceMotionPreference,
  writeReduceMotionPreference,
  applyReduceMotionAttribute,
} from "./motion";

describe("motion tokens and reduced-motion preference helpers (M1)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.reduceMotion;
  });

  it("keeps all transition durations within the 150-450 ms budget", () => {
    for (const seconds of Object.values(MOTION_DURATIONS)) {
      expect(seconds).toBeGreaterThanOrEqual(0.15);
      expect(seconds).toBeLessThanOrEqual(0.45);
    }
  });

  it("persists and applies reduced-motion preference cleanly", () => {
    expect(readReduceMotionPreference()).toBe(false);

    writeReduceMotionPreference(true);
    expect(window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY)).toBe("1");
    expect(readReduceMotionPreference()).toBe(true);

    applyReduceMotionAttribute(true);
    expect(document.documentElement.dataset.reduceMotion).toBe("true");

    writeReduceMotionPreference(false);
    applyReduceMotionAttribute(false);
    expect(readReduceMotionPreference()).toBe(false);
    expect(document.documentElement.dataset.reduceMotion).toBeUndefined();
  });

  it("handles localStorage failures without throwing", () => {
    const getSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    const setSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    expect(() => readReduceMotionPreference()).not.toThrow();
    expect(readReduceMotionPreference()).toBe(false);
    expect(() => writeReduceMotionPreference(true)).not.toThrow();

    getSpy.mockRestore();
    setSpy.mockRestore();
  });
});
import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  MOTION_DURATIONS,
  REDUCE_MOTION_STORAGE_KEY,
  readReduceMotionPreference,
  writeReduceMotionPreference,
  applyReduceMotionAttribute,
} from "./motion";

describe("motion tokens and reduced-motion preference helpers (M1)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    delete document.documentElement.dataset.reduceMotion;
  });

  it("keeps all transition durations within the 150-450 ms budget", () => {
    for (const seconds of Object.values(MOTION_DURATIONS)) {
      expect(seconds).toBeGreaterThanOrEqual(0.15);
      expect(seconds).toBeLessThanOrEqual(0.45);
    }
  });

  it("persists and applies reduced-motion preference cleanly", () => {
    expect(readReduceMotionPreference()).toBe(false);

    writeReduceMotionPreference(true);
    expect(window.localStorage.getItem(REDUCE_MOTION_STORAGE_KEY)).toBe("1");
    expect(readReduceMotionPreference()).toBe(true);

    applyReduceMotionAttribute(true);
    expect(document.documentElement.dataset.reduceMotion).toBe("true");

    writeReduceMotionPreference(false);
    applyReduceMotionAttribute(false);
    expect(readReduceMotionPreference()).toBe(false);
    expect(document.documentElement.dataset.reduceMotion).toBeUndefined();
  });

  it("handles localStorage failures without throwing", () => {
    const getSpy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    const setSpy = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("QuotaExceededError");
    });

    expect(() => readReduceMotionPreference()).not.toThrow();
    expect(readReduceMotionPreference()).toBe(false);
    expect(() => writeReduceMotionPreference(true)).not.toThrow();

    getSpy.mockRestore();
    setSpy.mockRestore();
  });
});

