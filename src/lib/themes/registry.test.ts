import { describe, expect, it } from "vitest";
import {
  formatAutoThemeLabel,
  isDateInThemeWindow,
  resolveTheme,
  THEME_LIST,
  THEME_REGISTRY,
} from "./registry";
import { THEME_VOICES } from "./voice";

describe("SEASONS S1 registry & resolveTheme", () => {
  it("declares valid category and all four seasonal date windows including leap day", () => {
    const nov30 = new Date(2026, 10, 30, 23, 59, 59);
    const dec1 = new Date(2026, 11, 1, 0, 0, 0);
    const jan8 = new Date(2027, 0, 8, 0, 0, 0);
    const feb28NonLeap = new Date(2027, 1, 28, 23, 59, 59);
    const feb29Leap = new Date(2028, 1, 29, 23, 59, 59);
    const mar1NonLeap = new Date(2027, 2, 1, 0, 0, 0);
    const mar1Leap = new Date(2028, 2, 1, 0, 0, 0);

    // Winter window: Dec 1 - Feb 28/29; Summer window: Mar 1 - Jun 14 (live); Autumn/Monsoon paused
    expect(resolveTheme({ mode: "auto" }, nov30)).toBe("classic");
    expect(resolveTheme({ mode: "auto" }, dec1)).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, jan8)).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, feb28NonLeap)).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, feb29Leap)).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, mar1NonLeap)).toBe("summer");
    expect(resolveTheme({ mode: "auto" }, mar1Leap)).toBe("summer");
    expect(resolveTheme({ mode: "auto" }, new Date(2026, 6, 15))).toBe("classic");

    // Seasonal windows for upcoming planned seasons: exact boundaries
    const summerWin = THEME_REGISTRY.summer.window!;
    expect(THEME_REGISTRY.summer.category).toBe("season");
    expect(isDateInThemeWindow(summerWin, feb28NonLeap)).toBe(false);
    expect(isDateInThemeWindow(summerWin, mar1NonLeap)).toBe(true);
    expect(isDateInThemeWindow(summerWin, new Date(2027, 5, 14, 23, 59))).toBe(true);
    expect(isDateInThemeWindow(summerWin, new Date(2027, 5, 15, 0, 0))).toBe(false);

    const monsoonWin = THEME_REGISTRY.monsoon.window!;
    expect(THEME_REGISTRY.monsoon.category).toBe("season");
    expect(isDateInThemeWindow(monsoonWin, new Date(2027, 5, 14, 23, 59))).toBe(false);
    expect(isDateInThemeWindow(monsoonWin, new Date(2027, 5, 15, 0, 0))).toBe(true);
    expect(isDateInThemeWindow(monsoonWin, new Date(2027, 8, 15, 23, 59))).toBe(true);
    expect(isDateInThemeWindow(monsoonWin, new Date(2027, 8, 16, 0, 0))).toBe(false);

    const autumnWin = THEME_REGISTRY.autumn.window!;
    expect(THEME_REGISTRY.autumn.category).toBe("season");
    expect(isDateInThemeWindow(autumnWin, new Date(2027, 8, 15, 23, 59))).toBe(false);
    expect(isDateInThemeWindow(autumnWin, new Date(2027, 8, 16, 0, 0))).toBe(true);
    expect(isDateInThemeWindow(autumnWin, nov30)).toBe(true);
    expect(isDateInThemeWindow(autumnWin, dec1)).toBe(false);

    // Standalone themes never have a seasonal window
    expect(THEME_REGISTRY.classic.category).toBe("standalone");
    expect(THEME_REGISTRY.classic.window).toBeNull();
    expect(THEME_REGISTRY.evergreen.category).toBe("standalone");
    expect(THEME_REGISTRY.evergreen.window).toBeNull();
  });

  it("returns Classic when disabled, selects live themes manually, and keeps planned themes hidden", () => {
    const dec15 = new Date(2026, 11, 15, 12, 0, 0);

    expect(resolveTheme({ mode: "off" }, dec15)).toBe("classic");
    expect(resolveTheme({ mode: "manual", themeId: "classic" }, dec15)).toBe("classic");
    expect(resolveTheme({ mode: "manual", themeId: "frost" }, new Date(2026, 6, 1))).toBe("frost");
    expect(resolveTheme({ mode: "manual", themeId: "evergreen" }, new Date(2026, 6, 1))).toBe(
      "evergreen",
    );

    expect(resolveTheme({ mode: "manual", themeId: "summer" }, dec15)).toBe("summer");

    // Paused / planned themes must never resolve
    expect(resolveTheme({ mode: "manual", themeId: "monsoon" }, dec15)).toBe("classic");
    expect(resolveTheme({ mode: "manual", themeId: "autumn" }, dec15)).toBe("classic");
  });

  it("formats Auto label accurately for winter (including leap years), summer, and Classic outside live seasons", () => {
    expect(formatAutoThemeLabel(new Date(2026, 11, 15))).toBe("Auto: Frost until Feb 28");
    expect(formatAutoThemeLabel(new Date(2027, 11, 15))).toBe("Auto: Frost until Feb 29");
    expect(formatAutoThemeLabel(new Date(2028, 1, 10))).toBe("Auto: Frost until Feb 29");
    expect(formatAutoThemeLabel(new Date(2026, 3, 15))).toBe("Auto: Summer until Jun 14");
    expect(formatAutoThemeLabel(new Date(2026, 6, 15))).toBe("Auto: Classic");
  });

  it("keeps <= 8 plain sentence-case voice slots (zero emoji) and 6-event sound briefs for every theme", () => {
    for (const theme of THEME_LIST) {
      const slots = Object.values(THEME_VOICES[theme.id]);
      expect(slots.length).toBeLessThanOrEqual(8);
      for (const copy of slots) {
        expect(copy.length).toBeGreaterThan(3);
        expect(copy).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u);
      }
      expect(Object.keys(theme.soundBrief)).toEqual([
        "move",
        "capture",
        "check",
        "start",
        "win",
        "lose",
      ]);
    }
  });
});
