import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FESTIVE_STORAGE_KEY } from "@/lib/festive";
import { REDUCE_MOTION_STORAGE_KEY } from "@/lib/motion";
import { buildThemeInitScript } from "./init-script";
import { THEME_STORAGE_KEY } from "./registry";

describe("THEMES-v2 T5 pre-paint init script", () => {
  beforeEach(() => {
    window.localStorage.clear();
    const root = document.documentElement;
    delete root.dataset.theme;
    delete root.dataset.winterTheme;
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

  it("applies Frost attributes and theme-color before first paint in season with clean storage", () => {
    vi.setSystemTime(new Date(2026, 11, 20, 10, 0, 0));
    runInitScript();

    expect(document.documentElement.dataset.theme).toBe("frost");
    expect(document.documentElement.dataset.winterTheme).toBe("true");
    expect(
      document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
    ).toBe("#1e2b36");
  });

  it("applies Classic outside season unless manually pinned to Frost", () => {
    vi.setSystemTime(new Date(2026, 6, 10, 12, 0, 0));
    runInitScript();

    expect(document.documentElement.dataset.theme).toBe("classic");
    expect(document.documentElement.dataset.winterTheme).toBeUndefined();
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

  it("ignores planned themes, respects legacy festive opt-out, and handles corrupted JSON safely", () => {
    vi.setSystemTime(new Date(2026, 11, 24, 12, 0, 0));

    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "midnight" }),
    );
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe("midnight");

    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "hearth" }),
    );
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe("hearth");

    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "evergreen" }),
    );
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe("evergreen");

    window.localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({ mode: "manual", themeId: "unknown_theme" }),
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
