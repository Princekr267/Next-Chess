import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FESTIVE_STORAGE_KEY } from "@/lib/festive";
import { REDUCE_MOTION_STORAGE_KEY } from "@/lib/motion";
import { buildThemeInitScript } from "./init-script";
import { THEME_STORAGE_KEY } from "./registry";
import { sunState } from "./sun";

describe("THEMES-v2 T5 / Roster pre-paint init script", () => {
  beforeEach(() => {
    window.localStorage.clear();
    const root = document.documentElement;
    delete root.dataset.theme;
    delete root.dataset.winterTheme;
    delete root.dataset.summerTheme;
    delete root.dataset.monsoonTheme;
    delete root.dataset.reduceEffects;
    delete root.dataset.reduceMotion;
    root.style.removeProperty("background-color");
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.remove());
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    const root = document.documentElement;
    delete root.dataset.theme;
    delete root.dataset.winterTheme;
    delete root.dataset.summerTheme;
    delete root.dataset.monsoonTheme;
    delete root.dataset.reduceEffects;
    delete root.dataset.reduceMotion;
    root.style.removeProperty("background-color");
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((m) => m.remove());
  });

  function runInitScript() {
    new Function(buildThemeInitScript())();
  }

  it("applies Frost attributes and theme-color before first paint through Feb 28/29", () => {
    vi.setSystemTime(new Date(2028, 1, 29, 10, 0, 0));
    runInitScript();

    expect(document.documentElement.dataset.theme).toBe("frost");
    expect(document.documentElement.dataset.winterTheme).toBe("true");
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#1e2b36");
  });

  it("applies Verdant (id monsoon) during Jul 1 .. Sep 30 and Hearth during gaps", () => {
    vi.setSystemTime(new Date(2026, 7, 10, 12, 0, 0));
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe("monsoon");
    expect(document.documentElement.dataset.monsoonTheme).toBe("true");
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#122119");

    vi.setSystemTime(new Date(2026, 10, 10, 12, 0, 0));
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe("classic");
    expect(document.documentElement.dataset.monsoonTheme).toBeUndefined();
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#43341e");

    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "frost", reduceEffects: true }),
    );
    window.localStorage.setItem(REDUCE_MOTION_STORAGE_KEY, "1");
    runInitScript();

    expect(document.documentElement.dataset.theme).toBe("frost");
    expect(document.documentElement.dataset.winterTheme).toBe("true");
    expect(document.documentElement.dataset.reduceEffects).toBe("true");
    expect(document.documentElement.dataset.reduceMotion).toBe("true");
  });

  it("applies Solstice and sun variables before first paint during Mar 1 .. Jun 14", () => {
    vi.setSystemTime(new Date(2026, 3, 15, 12, 0, 0));
    window.localStorage.setItem(
      "next_chess_summer_sun_v1",
      JSON.stringify({ phase: 0, mode: "manual", gameFollows: false }),
    );
    runInitScript();

    expect(document.documentElement.dataset.theme).toBe("summer");
    expect(document.documentElement.dataset.summerTheme).toBe("true");
    expect(document.documentElement.dataset.winterTheme).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue("--sun-phase")).toBe("0");
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe(sunState(0).themeColor);
  });

  it("migrates legacy evergreen to monsoon, ignores removed autumn, and handles bad JSON", () => {
    vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0));

    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "evergreen" }),
    );
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe("monsoon");
    expect(document.documentElement.dataset.monsoonTheme).toBe("true");

    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "autumn" }),
    );
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe("classic");

    window.localStorage.removeItem(THEME_STORAGE_KEY);
    window.localStorage.setItem(FESTIVE_STORAGE_KEY, "false");
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe("classic");

    window.localStorage.removeItem(FESTIVE_STORAGE_KEY);
    window.localStorage.setItem(THEME_STORAGE_KEY, "{not-valid-json");
    expect(() => runInitScript()).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe("frost");
  });
});
