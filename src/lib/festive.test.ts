import { describe, expect, it } from "vitest";
import {
  isFestiveSeason,
  isWinterSeason,
  readFestivePreference,
  readIceBoardPreference,
  writeFestivePreference,
  writeIceBoardPreference,
} from "./festive";

describe("winter season helpers (local time)", () => {
  it("returns true only from Dec 1 through Jan 7 in local time", () => {
    expect(isWinterSeason(new Date(2026, 10, 30, 23, 59, 59))).toBe(false); // Nov 30
    expect(isWinterSeason(new Date(2026, 11, 1, 0, 0, 0))).toBe(true); // Dec 1
    expect(isWinterSeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(true); // Dec 31
    expect(isWinterSeason(new Date(2027, 0, 7, 23, 59, 59))).toBe(true); // Jan 7
    expect(isWinterSeason(new Date(2027, 0, 8, 0, 0, 0))).toBe(false); // Jan 8
    expect(isFestiveSeason(new Date(2026, 11, 15, 12, 0, 0))).toBe(true);
  });

  it("reads and writes winter theme and ice board preferences independently", () => {
    window.localStorage.clear();
    expect(readFestivePreference()).toBe(true);
    expect(readIceBoardPreference()).toBe(true);

    writeFestivePreference(false);
    expect(readFestivePreference()).toBe(false);
    expect(readIceBoardPreference()).toBe(true);

    writeIceBoardPreference(false);
    expect(readIceBoardPreference()).toBe(false);
    expect(readFestivePreference()).toBe(false);

    writeFestivePreference(true);
    expect(readFestivePreference()).toBe(true);
    expect(readIceBoardPreference()).toBe(false);
  });
});
