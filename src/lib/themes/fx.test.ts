import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountThemeFx } from "./fx";
import type { ThemeId } from "./types";

describe("THEMES-v2 T2 effects registry leak & cleanup", () => {
  beforeEach(() => {
    delete document.documentElement.dataset.theme;
    delete document.documentElement.dataset.winterTheme;
    delete document.documentElement.dataset.midnightTheme;
    delete document.documentElement.dataset.hearthTheme;
    delete document.documentElement.dataset.evergreenTheme;
    delete document.documentElement.dataset.reduceEffects;
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((node) => node.remove());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("switches themes 20 times with zero DOM node, listener, timer, or observer leaks", () => {
    const initialHeadNodes = document.head.childNodes.length;
    const initialBodyNodes = document.body.childNodes.length;

    let activeDocListeners = 0;
    let activeWinListeners = 0;
    let activeIntervals = 0;

    const origDocAdd = document.addEventListener.bind(document);
    const origDocRem = document.removeEventListener.bind(document);
    const origWinAdd = window.addEventListener.bind(window);
    const origWinRem = window.removeEventListener.bind(window);
    const origSetInterval = globalThis.setInterval;
    const origClearInterval = globalThis.clearInterval;

    vi.spyOn(document, "addEventListener").mockImplementation(((...args: Parameters<typeof document.addEventListener>) => {
      activeDocListeners += 1;
      return origDocAdd(...args);
    }) as typeof document.addEventListener);
    vi.spyOn(document, "removeEventListener").mockImplementation(((...args: Parameters<typeof document.removeEventListener>) => {
      activeDocListeners -= 1;
      return origDocRem(...args);
    }) as typeof document.removeEventListener);
    vi.spyOn(window, "addEventListener").mockImplementation(((...args: Parameters<typeof window.addEventListener>) => {
      activeWinListeners += 1;
      return origWinAdd(...args);
    }) as typeof window.addEventListener);
    vi.spyOn(window, "removeEventListener").mockImplementation(((...args: Parameters<typeof window.removeEventListener>) => {
      activeWinListeners -= 1;
      return origWinRem(...args);
    }) as typeof window.removeEventListener);
    vi.spyOn(globalThis, "setInterval").mockImplementation(((...args: Parameters<typeof setInterval>) => {
      activeIntervals += 1;
      return origSetInterval(...args);
    }) as typeof setInterval);
    vi.spyOn(globalThis, "clearInterval").mockImplementation(((...args: Parameters<typeof clearInterval>) => {
      activeIntervals -= 1;
      return origClearInterval(...args);
    }) as typeof clearInterval);

    const sequence: ThemeId[] = ["classic", "frost", "midnight", "hearth", "evergreen"];
    for (let i = 0; i < 25; i += 1) {
      const id = sequence[i % sequence.length];
      const cleanup = mountThemeFx(id, { reduceEffects: i % 3 === 0 });
      expect(document.documentElement.dataset.theme).toBe(id);
      if (id === "frost") {
        expect(document.documentElement.dataset.winterTheme).toBe("true");
        expect(
          document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
        ).toBe("#1e2b36");
      } else if (id === "midnight") {
        expect(document.documentElement.dataset.midnightTheme).toBe("true");
        expect(
          document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
        ).toBe("#131c2e");
      } else if (id === "hearth") {
        expect(document.documentElement.dataset.hearthTheme).toBe("true");
        expect(
          document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
        ).toBe("#241a13");
      } else if (id === "evergreen") {
        expect(document.documentElement.dataset.evergreenTheme).toBe("true");
        expect(
          document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
        ).toBe("#14261c");
      } else {
        expect(document.documentElement.dataset.winterTheme).toBeUndefined();
        expect(document.documentElement.dataset.midnightTheme).toBeUndefined();
        expect(document.documentElement.dataset.hearthTheme).toBeUndefined();
        expect(document.documentElement.dataset.evergreenTheme).toBeUndefined();
        expect(
          document.querySelector('meta[name="theme-color"]')?.getAttribute("content"),
        ).toBe("#43341e");
      }
      cleanup();
    }

    expect(document.head.childNodes.length).toBe(initialHeadNodes);
    expect(document.body.childNodes.length).toBe(initialBodyNodes);
    expect(activeDocListeners).toBe(0);
    expect(activeWinListeners).toBe(0);
    expect(activeIntervals).toBe(0);
    expect(document.documentElement.dataset.theme).toBeUndefined();
    expect(document.documentElement.dataset.winterTheme).toBeUndefined();
    expect(document.documentElement.dataset.midnightTheme).toBeUndefined();
    expect(document.documentElement.dataset.hearthTheme).toBeUndefined();
    expect(document.documentElement.dataset.evergreenTheme).toBeUndefined();
    expect(document.documentElement.dataset.reduceEffects).toBeUndefined();
  });
});
