import { describe, expect, it } from "vitest";
import {
  formatAutoThemeLabel,
  isDateInThemeWindow,
  readThemePreferences,
  resolveTheme,
  THEME_LIST,
  THEME_REGISTRY,
  THEME_STORAGE_KEY,
} from "./registry";
import { THEME_VOICES } from "./voice";

describe("Theme roster: Hearth, Frost, Solstice, Verdant", () => {
  it("declares exactly 4 live themes and seasonal date windows including leap day", () => {
    expect(THEME_LIST.map((t) => t.id)).toEqual([
      "classic",
      "frost",
      "summer",
      "monsoon",
    ]);
    expect(THEME_LIST.every((t) => t.status === "live")).toBe(true);
    expect(THEME_REGISTRY.classic.name).toBe("Hearth");
    expect(THEME_REGISTRY.frost.name).toBe("Frost");
    expect(THEME_REGISTRY.summer.name).toBe("Solstice");
    expect(THEME_REGISTRY.monsoon.name).toBe("Verdant");

    // Gaps -> Hearth; Frost Dec 1 - Feb 28/29; Solstice Mar 1 - Jun 14; Verdant Jul 1 - Sep 30
    expect(resolveTheme({ mode: "auto" }, new Date(2026, 10, 30, 23, 59))).toBe("classic");
    expect(resolveTheme({ mode: "auto" }, new Date(2026, 11, 1, 0, 0))).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 0, 8, 0, 0))).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 1, 28, 23, 59))).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, new Date(2028, 1, 29, 23, 59))).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 2, 1, 0, 0))).toBe("summer");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 5, 14, 23, 59))).toBe("summer");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 5, 15, 0, 0))).toBe("classic");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 5, 30, 23, 59))).toBe("classic");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 6, 1, 0, 0))).toBe("monsoon");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 8, 30, 23, 59))).toBe("monsoon");
    expect(resolveTheme({ mode: "auto" }, new Date(2027, 9, 1, 0, 0))).toBe("classic");

    const monsoonWin = THEME_REGISTRY.monsoon.window!;
    expect(isDateInThemeWindow(monsoonWin, new Date(2027, 5, 30, 23, 59))).toBe(false);
    expect(isDateInThemeWindow(monsoonWin, new Date(2027, 6, 1, 0, 0))).toBe(true);
    expect(isDateInThemeWindow(monsoonWin, new Date(2027, 8, 30, 23, 59))).toBe(true);
    expect(isDateInThemeWindow(monsoonWin, new Date(2027, 9, 1, 0, 0))).toBe(false);

    expect(THEME_REGISTRY.classic.category).toBe("standalone");
    expect(THEME_REGISTRY.classic.window).toBeNull();
  });

  it("migrates stored evergreen prefs to monsoon and drops unknown/removed ids", () => {
    const dec15 = new Date(2026, 11, 15, 12, 0, 0);

    expect(resolveTheme({ mode: "off" }, dec15)).toBe("classic");
    expect(resolveTheme({ mode: "manual", themeId: "classic" }, dec15)).toBe("classic");
    expect(resolveTheme({ mode: "manual", themeId: "frost" }, new Date(2026, 10, 1))).toBe("frost");
    expect(resolveTheme({ mode: "manual", themeId: "summer" }, dec15)).toBe("summer");
    expect(resolveTheme({ mode: "manual", themeId: "monsoon" }, dec15)).toBe("monsoon");

    // Stored legacy "evergreen" migrates to "monsoon"
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "evergreen", reduceEffects: false }),
    );
    expect(readThemePreferences().themeId).toBe("monsoon");

    // Removed "autumn" falls back to undefined -> Hearth
    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "autumn", reduceEffects: false }),
    );
    expect(readThemePreferences().themeId).toBeUndefined();
    expect(resolveTheme(readThemePreferences(), dec15)).toBe("classic");
  });

  it("formats Auto label accurately for Frost, Solstice, Verdant, and Hearth gaps", () => {
    expect(formatAutoThemeLabel(new Date(2026, 11, 15))).toBe("Auto: Frost until Feb 28");
    expect(formatAutoThemeLabel(new Date(2027, 11, 15))).toBe("Auto: Frost until Feb 29");
    expect(formatAutoThemeLabel(new Date(2028, 1, 10))).toBe("Auto: Frost until Feb 29");
    expect(formatAutoThemeLabel(new Date(2026, 3, 15))).toBe("Auto: Solstice until Jun 14");
    expect(formatAutoThemeLabel(new Date(2026, 7, 15))).toBe("Auto: Verdant until Sep 30");
    expect(formatAutoThemeLabel(new Date(2026, 5, 20))).toBe("Auto: Hearth");
    expect(formatAutoThemeLabel(new Date(2026, 10, 1))).toBe("Auto: Hearth");
  });

  it("keeps <= 8 plain sentence-case voice slots (zero emoji) and soundPack === audio.packId", () => {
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
      expect(theme.soundPack).toBe(theme.audio.packId);
      expect(theme.audio.label.length).toBeGreaterThan(0);
    }
  });
});
