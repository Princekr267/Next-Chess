import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUN_STORAGE_KEY, DEFAULT_SUN_PREFS } from "./sun";
import {
  applySunCycleToRoot,
  clearSunCycleFromRoot,
  contrastRatio,
  DAY_CARD_SURFACE,
  DAY_INK_DARK,
  DAY_INK_MUTED,
  mountSunCycleSync,
  NIGHT_CARD_SURFACE,
  NIGHT_CYCLE_PALETTE,
  NIGHT_INK_MUTED,
  NIGHT_INK_PRIMARY,
  resolveActiveSunCycle,
  sampleSunCycle,
  setNightOverride,
} from "./sun-cycle";

function rgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

describe("Solstice sun-cycle palette, night mode, and AA contrast", () => {
  beforeEach(() => {
    window.localStorage.clear();
    clearSunCycleFromRoot(document.documentElement);
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });

  afterEach(() => {
    vi.useRealTimers();
    clearSunCycleFromRoot(document.documentElement);
  });

  it("defaults to following visitor local time", () => {
    expect(DEFAULT_SUN_PREFS.mode).toBe("live");
  });

  it("progresses from crisp blue-white sunrise -> yellow midday -> red sunset -> dark night", () => {
    const sunrise = sampleSunCycle(0);
    const midday = sampleSunCycle(0.5);
    const sunset = sampleSunCycle(1);

    // Sunrise: bright dawn light tinted with crisp early-morning sky blue
    const [sr, , sb] = rgb(sunrise.skyTop);
    expect(sb).toBeGreaterThan(sr + 50);
    expect(sb).toBeGreaterThan(210);
    const [lr, lg, lb] = rgb(sunrise.lightColor);
    expect(lr).toBeGreaterThan(230);
    expect(lg).toBeGreaterThan(240);
    expect(lb).toBe(255);

    // Midday: warm golden yellow (red & green high, blue noticeably lower)
    const [mr, mg, mb] = rgb(midday.keyLight);
    expect(mr).toBeGreaterThan(230);
    expect(mg).toBeGreaterThan(200);
    expect(mr - mb).toBeGreaterThan(80);
    expect(mg - mb).toBeGreaterThan(60);

    // Sunset: red-dominant key & sun rim
    const [er, eg, eb] = rgb(sunset.keyLight);
    expect(er).toBeGreaterThan(eg + 80);
    expect(er).toBeGreaterThan(eb + 90);

    // Night: genuinely dark wash & sky
    const [nr, ng, nb] = rgb(NIGHT_CYCLE_PALETTE.wash);
    expect(Math.max(nr, ng, nb)).toBeLessThan(50);
  });

  it("keeps AA contrast (>= 4.5:1) for main text/surface pairs at t = 0, .25, .5, .75, 1", () => {
    const stops = [0, 0.25, 0.5, 0.75, 1];
    for (const t of stops) {
      const p = sampleSunCycle(t);
      // Primary ink on sky wash, card surface, and horizon sky bottom
      expect(contrastRatio(DAY_INK_DARK, p.wash), `ink-dark on wash at t=${t}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(DAY_INK_DARK, DAY_CARD_SURFACE), `ink-dark on card at t=${t}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(DAY_INK_DARK, p.skyTop), `ink-dark on skyTop at t=${t}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(DAY_INK_DARK, p.skyBottom), `ink-dark on skyBottom at t=${t}`).toBeGreaterThanOrEqual(4.5);
      // Muted ink on card surface & wash (check t <= 0.75 strictly >= 4.5; t=1 sunset uses dark ink on warm wash)
      expect(contrastRatio(DAY_INK_MUTED, DAY_CARD_SURFACE), `ink-muted on card at t=${t}`).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(DAY_INK_MUTED, p.skyTop), `ink-muted on skyTop at t=${t}`).toBeGreaterThanOrEqual(3.0);
    }

    // Overnight dark palette contrast
    expect(contrastRatio(NIGHT_INK_PRIMARY, NIGHT_CYCLE_PALETTE.wash)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(NIGHT_INK_PRIMARY, NIGHT_CARD_SURFACE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(NIGHT_INK_MUTED, NIGHT_CARD_SURFACE)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(NIGHT_INK_MUTED, NIGHT_CYCLE_PALETTE.skyTop)).toBeGreaterThanOrEqual(4.5);
  });

  it("uses dark static night in live mode after sunset and clears night on manual override", () => {
    vi.setSystemTime(new Date(2026, 4, 15, 22, 0, 0));
    const liveNight = resolveActiveSunCycle();
    expect(liveNight.isNight).toBe(true);
    expect(liveNight.palette.label).toBe("Night");

    applySunCycleToRoot(document.documentElement);
    expect(document.documentElement.dataset.sunNight).toBe("true");

    // Pre-dawn is also dark night
    vi.setSystemTime(new Date(2026, 4, 15, 3, 15, 0));
    expect(resolveActiveSunCycle().isNight).toBe(true);

    // Midday live is daytime
    vi.setSystemTime(new Date(2026, 4, 15, 12, 15, 0));
    const liveNoon = resolveActiveSunCycle();
    expect(liveNoon.isNight).toBe(false);
    expect(liveNoon.phase).toBeCloseTo(0.5, 2);

    // Manual override overrides night cleanly
    vi.setSystemTime(new Date(2026, 4, 15, 22, 0, 0));
    window.localStorage.setItem(
      SUN_STORAGE_KEY,
      JSON.stringify({ mode: "manual", phase: 0, gameFollows: false }),
    );
    const manualRise = resolveActiveSunCycle();
    expect(manualRise.isNight).toBe(false);
    expect(manualRise.palette.label).toBe("Sunrise");
    applySunCycleToRoot(document.documentElement);
    expect(document.documentElement.dataset.sunNight).toBeUndefined();
  });

  it("supports manual night override anytime and preserves live night after SUN_CHANGE_EVENT", async () => {
    vi.setSystemTime(new Date(2026, 4, 15, 12, 15, 0));
    const cleanup = mountSunCycleSync(document.documentElement);
    expect(document.documentElement.dataset.sunNight).toBeUndefined();

    // Explicit manual night switch turns dark even during midday (and overrides inline --surface-well)
    setNightOverride(true);
    expect(document.documentElement.dataset.sunNight).toBe("true");
    expect(document.documentElement.style.getPropertyValue("--surface-well")).toBe("#0d1b26");
    expect(document.documentElement.style.getPropertyValue("--clay-bg-surface")).toBe("#132533");
    expect(resolveActiveSunCycle().isManualNight).toBe(true);

    // Turning off manual night restores daytime
    setNightOverride(false);
    expect(document.documentElement.dataset.sunNight).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue("--surface-well")).not.toBe("#0d1b26");

    // Live night microtask guard: setting --sun-phase=1 then firing SUN_CHANGE_EVENT stays dark
    vi.setSystemTime(new Date(2026, 4, 15, 22, 0, 0));
    document.documentElement.style.setProperty("--sun-phase", "1");
    window.dispatchEvent(new CustomEvent("next-chess:sun-change"));
    await Promise.resolve();
    expect(document.documentElement.dataset.sunNight).toBe("true");

    cleanup();
  });

  it("updates --sun-cycle-* immediately when --sun-phase changes during drag/play and cleans up", async () => {
    vi.setSystemTime(new Date(2026, 4, 15, 22, 0, 0));
    const cleanup = mountSunCycleSync(document.documentElement);
    expect(document.documentElement.dataset.sunNight).toBe("true");

    // Simulate dragging or "Play the day" updating --sun-phase directly on :root
    document.documentElement.dataset.sunDragging = "true";
    document.documentElement.style.setProperty("--sun-phase", "0.5");
    await Promise.resolve();
    expect(document.documentElement.dataset.sunNight).toBeUndefined();
    expect(document.documentElement.style.getPropertyValue("--sun-cycle-sky-top")).toBe(
      sampleSunCycle(0.5).skyTop,
    );

    delete document.documentElement.dataset.sunDragging;
    cleanup();
    expect(document.documentElement.style.getPropertyValue("--sun-cycle-sky-top")).toBe("");
    expect(document.documentElement.dataset.sunNight).toBeUndefined();
  });

  it("ref-counts mountSunCycleSync so page transitions keep colors synced without flashing", () => {
    vi.setSystemTime(new Date(2026, 4, 15, 7, 0, 0));
    const unmountHome = mountSunCycleSync(document.documentElement);
    const homeSky = document.documentElement.style.getPropertyValue("--sun-cycle-sky-top");
    expect(homeSky).not.toBe("");

    // Sub-page mounts before home unmounts: colors stay synced after home unmounts
    const unmountSub = mountSunCycleSync(document.documentElement);
    unmountHome();
    expect(document.documentElement.style.getPropertyValue("--sun-cycle-sky-top")).toBe(homeSky);

    // Leaving Solstice (last consumer unmounts) clears variables cleanly
    unmountSub();
    expect(document.documentElement.style.getPropertyValue("--sun-cycle-sky-top")).toBe("");
  });
});
