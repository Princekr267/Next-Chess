import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_STORM, readStorm, STORM_LEVELS, STORM_STORAGE_KEY, subscribeStorm, writeStorm } from "./storm";

afterEach(() => window.localStorage.clear());

describe("storm levels", () => {
  it("rains harder at every step, and only steady rain or more thunders", () => {
    for (let i = 1; i < STORM_LEVELS.length; i += 1) {
      const [before, after] = [STORM_LEVELS[i - 1], STORM_LEVELS[i]];
      expect(after.rain.density).toBeGreaterThan(before.rain.density);
      expect(after.rain.fall).toBeGreaterThan(before.rain.fall);
      expect(after.rain.wind).toBeGreaterThan(before.rain.wind);
      if (before.thunder) expect(after.thunder!.gap).toBeLessThan(before.thunder.gap);
    }
    expect(STORM_LEVELS.map((level) => level.thunder !== null)).toEqual([false, false, true, true, true]);
  });

  it("leaves the weather unchanged by default", () => {
    expect(readStorm()).toBe(DEFAULT_STORM);
    expect(STORM_LEVELS[DEFAULT_STORM]).toMatchObject({ rain: { density: 1, fall: 1, wind: 1 }, thunder: { gap: 1, distance: 1 } });
  });

  it("saves a choice, tells listeners, and ignores bad values", () => {
    const heard = vi.fn();
    const stop = subscribeStorm(heard);
    writeStorm(4);
    expect(readStorm()).toBe(4);
    writeStorm(99);
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    window.localStorage.setItem(STORM_STORAGE_KEY, "hurricane");
    expect(readStorm()).toBe(DEFAULT_STORM);
  });
});
