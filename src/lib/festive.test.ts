import { describe, expect, it } from "vitest";
import {
  isFestiveSeason,
  isWinterSeason,
  readFestivePreference,
  writeFestivePreference,
} from "./festive";

describe("winter season helpers (local time)", () => {
  it("returns true from Dec 1 through Feb 28/29 (including leap day) in local time", () => {
    expect(isWinterSeason(new Date(2026, 10, 30, 23, 59, 59))).toBe(false); // Nov 30
    expect(isWinterSeason(new Date(2026, 11, 1, 0, 0, 0))).toBe(true); // Dec 1
    expect(isWinterSeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(true); // Dec 31
    expect(isWinterSeason(new Date(2027, 0, 8, 0, 0, 0))).toBe(true); // Jan 8
    expect(isWinterSeason(new Date(2027, 1, 28, 23, 59, 59))).toBe(true); // Feb 28 (non-leap)
    expect(isWinterSeason(new Date(2028, 1, 29, 23, 59, 59))).toBe(true); // Feb 29 (leap day)
    expect(isWinterSeason(new Date(2027, 2, 1, 0, 0, 0))).toBe(false); // Mar 1
    expect(isWinterSeason(new Date(2028, 2, 1, 0, 0, 0))).toBe(false); // Mar 1 (leap year)
    expect(isFestiveSeason(new Date(2026, 11, 15, 12, 0, 0))).toBe(true);
  });

  it("reads and writes the unified winter theme preference cleanly", () => {
    window.localStorage.clear();
    expect(readFestivePreference()).toBe(true);

    writeFestivePreference(false);
    expect(readFestivePreference()).toBe(false);

    writeFestivePreference(true);
    expect(readFestivePreference()).toBe(true);
  });
});
