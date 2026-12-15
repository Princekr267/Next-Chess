import { describe, expect, it } from "vitest";
import {
  formatAutoThemeLabel,
  isDateInThemeWindow,
  resolveTheme,
  THEME_LIST,
  THEME_REGISTRY,
} from "./registry";
import { THEME_VOICES } from "./voice";

describe("THEMES-v2 T1 registry & resolveTheme", () => {
  it("keeps Frost active only within Dec 1 .. Jan 7 local time and falls back to Classic outside", () => {
    const nov30 = new Date(2026, 10, 30, 23, 59, 59);
    const dec1 = new Date(2026, 11, 1, 0, 0, 0);
    const dec31 = new Date(2026, 11, 31, 23, 59, 59);
    const jan1 = new Date(2027, 0, 1, 0, 0, 0);
    const jan7 = new Date(2027, 0, 7, 23, 59, 59);
    const jan8 = new Date(2027, 0, 8, 0, 0, 0);

    expect(resolveTheme({ mode: "auto" }, nov30)).toBe("classic");
    expect(resolveTheme({ mode: "auto" }, dec1)).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, dec31)).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, jan1)).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, jan7)).toBe("frost");
    expect(resolveTheme({ mode: "auto" }, jan8)).toBe("classic");
  });

  it("handles disabled mode, allows live themes, and prevents planned themes from resolving", () => {
    const dec15 = new Date(2026, 11, 15, 12, 0, 0);

    expect(resolveTheme({ mode: "off" }, dec15)).toBe("classic");
    expect(resolveTheme({ mode: "manual", themeId: "classic" }, dec15)).toBe("classic");
    expect(resolveTheme({ mode: "manual", themeId: "frost" }, new Date(2026, 6, 1))).toBe("frost");
    expect(resolveTheme({ mode: "manual", themeId: "midnight" }, new Date(2026, 6, 1))).toBe(
      "midnight",
    );
    expect(resolveTheme({ mode: "manual", themeId: "hearth" }, new Date(2026, 6, 1))).toBe(
      "hearth",
    );
    expect(resolveTheme({ mode: "manual", themeId: "evergreen" }, new Date(2026, 6, 1))).toBe(
      "evergreen",
    );

    // Unknown theme ids must never resolve
    expect(
      resolveTheme({ mode: "manual", themeId: "unknown" as never }, dec15),
    ).toBe("classic");
  });

  it("formats Auto label accurately with season end date", () => {
    expect(formatAutoThemeLabel(new Date(2026, 11, 15))).toBe("Auto: Frost until Jan 7");
    expect(formatAutoThemeLabel(new Date(2026, 6, 15))).toBe("Auto: Classic");
    expect(
      isDateInThemeWindow(THEME_REGISTRY.frost.window!, new Date(2026, 11, 25)),
    ).toBe(true);
  });

  it("keeps <= 8 plain sentence-case voice slots (zero emoji) and 6-event sound briefs for every theme", () => {
    for (const theme of THEME_LIST) {
      const slots = Object.values(THEME_VOICES[theme.id]);
      expect(slots.length).toBeLessThanOrEqual(8);
      for (const copy of slots) {
        expect(copy.length).toBeGreaterThan(3);
        // Zero decorative emojis in theme voice slots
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
