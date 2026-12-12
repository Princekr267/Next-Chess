import { describe, expect, it } from "vitest";
import {
  getFestiveGreeting,
  isFestiveSeason,
  newYearCountdown,
} from "./festive";

describe("festive season helpers (local time)", () => {
  it("matches Dec 1 .. Jan 7 inclusive in local time", () => {
    expect(isFestiveSeason(new Date(2026, 10, 30, 23, 59, 59))).toBe(false); // Nov 30
    expect(isFestiveSeason(new Date(2026, 11, 1, 0, 0, 0))).toBe(true); // Dec 1
    expect(isFestiveSeason(new Date(2026, 11, 31, 23, 59, 59))).toBe(true); // Dec 31
    expect(isFestiveSeason(new Date(2027, 0, 7, 23, 59, 59))).toBe(true); // Jan 7
    expect(isFestiveSeason(new Date(2027, 0, 8, 0, 0, 0))).toBe(false); // Jan 8
  });

  it("computes newYearCountdown only in December", () => {
    expect(newYearCountdown(new Date(2026, 10, 30, 12, 0, 0))).toBeNull();
    expect(newYearCountdown(new Date(2027, 0, 1, 0, 0, 0))).toBeNull();

    // Dec 31 23:58:55 -> 0d 0h 1m 5s
    expect(newYearCountdown(new Date(2026, 11, 31, 23, 58, 55))).toEqual({
      days: 0,
      hours: 0,
      minutes: 1,
      seconds: 5,
    });

    // Dec 30 00:00:00 -> 2d 0h 0m 0s
    expect(newYearCountdown(new Date(2026, 11, 30, 0, 0, 0))).toEqual({
      days: 2,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
  });

  it("returns expected greetings across Dec and Jan", () => {
    expect(getFestiveGreeting(new Date(2026, 10, 30))).toBeNull();
    expect(getFestiveGreeting(new Date(2026, 11, 10))).toEqual({
      kind: "season",
      label: "Happy Holidays",
    });
    expect(getFestiveGreeting(new Date(2026, 11, 24))).toEqual({
      kind: "christmas",
      label: "Merry Christmas",
    });
    expect(getFestiveGreeting(new Date(2026, 11, 26))).toEqual({
      kind: "christmas",
      label: "Merry Christmas",
    });
    expect(getFestiveGreeting(new Date(2026, 11, 28))).toEqual({
      kind: "countdown",
      label: "New Year Countdown",
    });
    expect(getFestiveGreeting(new Date(2027, 0, 1))).toEqual({
      kind: "new_year",
      label: "Happy New Year 2027",
    });
    expect(getFestiveGreeting(new Date(2027, 0, 8))).toBeNull();
  });
});
