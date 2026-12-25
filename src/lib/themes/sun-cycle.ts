import {
  clampPhase,
  readSunPreferences,
  SUN_CHANGE_EVENT,
  sunPhaseFromDate,
  sunState,
} from "./sun";

/**
 * Solstice (Summer) sun-cycle visual palette — lives OUTSIDE the measured
 * `check-theme-budgets.mjs` JS list (`fx.ts`, `sun.ts`, `SunControl.tsx`)
 * and is dynamically imported when Solstice is active.
 *
 * Colour arc (`t` in [0, 1]):
 *   0.00 Sunrise     — bright whitish dawn light
 *   0.25 Morning     — airy ivory-cream warming toward sun yellow
 *   0.50 Midday      — warm golden yellow sunlight & bright coastal sky
 *   0.75 Golden hour — amber-apricot warming into sunset red
 *   1.00 Sunset      — vivid coastal sunset red / coral-crimson dusk
 *
 * Overnight (`isSunDown && mode === "live"`):
 *   Static dark coastal night palette (`data-sun-night="true"`), zero color
 *   transition overnight.
 */

export interface SunCyclePalette {
  phase: number;
  label: string;
  // Sky, wash, dunes
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  wash: string;
  duneTop: string;
  duneBottom: string;
  // Clay lighting & ceramic glaze (text colours are NOT tinted in daytime)
  lightColor: string;
  shadeColor: string;
  glazeColor: string;
  // Sun disc
  sunCore: string;
  sunRim: string;
  sunGlow: string;
  // Water & 3D Three.js lights
  waterDeep: string;
  waterShallow: string;
  waterGlint: string;
  keyLight: string;
  rimLight: string;
  hemiSky: string;
  hemiGround: string;
  keyIntensity: number;
  rimIntensity: number;
  hemiIntensity: number;
  /**
   * Light position seen from the reader: x follows the sun left to right, and
   * z is negative because the sun hangs behind the board.
   */
  keyPosition: readonly [number, number, number];
}

interface CycleStop {
  t: number;
  label: string;
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  wash: string;
  duneTop: string;
  duneBottom: string;
  lightColor: string;
  shadeColor: string;
  glazeColor: string;
  sunCore: string;
  sunRim: string;
  sunGlow: string;
  waterDeep: string;
  waterShallow: string;
  waterGlint: string;
  keyLight: string;
  rimLight: string;
  hemiSky: string;
  hemiGround: string;
  keyIntensity: number;
  rimIntensity: number;
  hemiIntensity: number;
  keyPosition: readonly [number, number, number];
}

/**
 * Five explicit artistic keyframes:
 * - t=0    bright whitish sunrise
 * - t=0.5  warm sunny yellow midday
 * - t=1    rich sunset red
 */
export const SUN_CYCLE_STOPS: readonly CycleStop[] = [
  {
    t: 0,
    label: "Sunrise",
    skyTop: "#9fcbe8",
    skyMid: "#cfe3f0",
    skyBottom: "#fae6d4",
    wash: "#edf4f8",
    duneTop: "#f4ede6",
    duneBottom: "#d9d8de",
    lightColor: "#eef6ff",
    shadeColor: "#486e8f",
    glazeColor: "#f0f7ff",
    sunCore: "#ffffff",
    sunRim: "#d4e8fa",
    sunGlow: "#bddaf5",
    waterDeep: "#1d5d85",
    waterShallow: "#7ec0e2",
    waterGlint: "#f4faff",
    keyLight: "#ebf4ff",
    rimLight: "#c8e3f7",
    hemiSky: "#d7ecfa",
    hemiGround: "#ced8df",
    keyIntensity: 3.35,
    rimIntensity: 1.35,
    hemiIntensity: 1.9,
    keyPosition: [-8.8, 4.2, -3.2],
  },
  {
    t: 0.25,
    label: "Morning",
    skyTop: "#7fc3ed",
    skyMid: "#bce2f6",
    skyBottom: "#f8f1dc",
    wash: "#eef6fa",
    duneTop: "#f6ecd4",
    duneBottom: "#e4cf9f",
    lightColor: "#fffbef",
    shadeColor: "#2f6b8a",
    glazeColor: "#fffbef",
    sunCore: "#fffff4",
    sunRim: "#fbe796",
    sunGlow: "#f4dc7a",
    waterDeep: "#0e6d94",
    waterShallow: "#5ebde3",
    waterGlint: "#fffce8",
    keyLight: "#fff6d8",
    rimLight: "#c4e7fa",
    hemiSky: "#d2effc",
    hemiGround: "#e4cf9f",
    keyIntensity: 3.55,
    rimIntensity: 1.25,
    hemiIntensity: 1.9,
    keyPosition: [-5.6, 7.4, -3.6],
  },
  {
    t: 0.5,
    label: "Midday",
    skyTop: "#6cb8eb",
    skyMid: "#cde5ef",
    skyBottom: "#f9eba8",
    wash: "#f5f0d6",
    duneTop: "#f7e3a2",
    duneBottom: "#e7c068",
    lightColor: "#fff2ad",
    shadeColor: "#26617a",
    glazeColor: "#fff3b8",
    sunCore: "#fffee0",
    sunRim: "#f7ca3e",
    sunGlow: "#f5c224",
    waterDeep: "#0c6f8a",
    waterShallow: "#5dc4dc",
    waterGlint: "#ffef99",
    keyLight: "#ffe67a",
    rimLight: "#d6eefb",
    hemiSky: "#dceffb",
    hemiGround: "#e9d08d",
    keyIntensity: 3.85,
    rimIntensity: 1.15,
    hemiIntensity: 1.9,
    keyPosition: [0, 10.2, -3.8],
  },
  {
    t: 0.75,
    label: "Golden hour",
    skyTop: "#8ab6cf",
    skyMid: "#f0cc9e",
    skyBottom: "#f6b67c",
    wash: "#f4d8bc",
    duneTop: "#f2c295",
    duneBottom: "#d79362",
    lightColor: "#ffd3a1",
    shadeColor: "#634857",
    glazeColor: "#ffdfba",
    sunCore: "#fff0d2",
    sunRim: "#f28544",
    sunGlow: "#ea6d38",
    waterDeep: "#205470",
    waterShallow: "#d9a082",
    waterGlint: "#ffc48a",
    keyLight: "#ffaa63",
    rimLight: "#ffd6b5",
    hemiSky: "#f4d4b6",
    hemiGround: "#d9a279",
    keyIntensity: 3.45,
    rimIntensity: 1.25,
    hemiIntensity: 1.7,
    keyPosition: [5.8, 7, -3.6],
  },
  {
    t: 1,
    label: "Sunset",
    skyTop: "#c9b1c2",
    skyMid: "#efb0a1",
    skyBottom: "#f5a996",
    wash: "#f4cdc2",
    duneTop: "#e6a496",
    duneBottom: "#c47164",
    lightColor: "#ffb8ad",
    shadeColor: "#5c2f3b",
    glazeColor: "#ffcbc2",
    sunCore: "#ffe9b0",
    sunRim: "#f0502e",
    sunGlow: "#d0332a",
    waterDeep: "#29395a",
    waterShallow: "#c46c69",
    waterGlint: "#ff9a8a",
    keyLight: "#ff7266",
    rimLight: "#ffb2a8",
    hemiSky: "#eba6a2",
    hemiGround: "#b56c65",
    keyIntensity: 3.1,
    rimIntensity: 1.35,
    hemiIntensity: 1.55,
    keyPosition: [8.8, 3.6, -3.2],
  },
] as const;

/** Static dark coastal night palette (no overnight color transition). */
export const NIGHT_CYCLE_PALETTE: SunCyclePalette = {
  phase: 1,
  label: "Night",
  skyTop: "#09131c",
  skyMid: "#0f2130",
  skyBottom: "#172f42",
  wash: "#0d1b26",
  duneTop: "#132635",
  duneBottom: "#0a1722",
  lightColor: "#9ec3dc",
  shadeColor: "#040a10",
  glazeColor: "#213c52",
  sunCore: "#ddecf6",
  sunRim: "#8eb3cc",
  sunGlow: "#507894",
  waterDeep: "#07131e",
  waterShallow: "#17364a",
  waterGlint: "#a7cde8",
  keyLight: "#9bc2de",
  rimLight: "#4c7591",
  hemiSky: "#355873",
  hemiGround: "#10212e",
  keyIntensity: 1.9,
  rimIntensity: 1.3,
  hemiIntensity: 1.75,
  keyPosition: [6.4, 7.2, -3.6],
};

/**
 * Fixed daytime text/surface tokens used to assert AA contrast across
 * t = 0, 0.25, 0.5, 0.75, 1 without tinting text colors.
 */
export const DAY_INK_DARK = "#0f3b47";
export const DAY_INK_MUTED = "#3e5e67";
export const DAY_CARD_SURFACE = "#fffcf5";

/** Night text/surface tokens matching `:root[data-theme="summer"][data-sun-night="true"]`. */
export const NIGHT_INK_PRIMARY = "#f2f6fa";
export const NIGHT_INK_MUTED = "#b8cbd9";
export const NIGHT_CARD_SURFACE = "#132533";

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function toHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

function mixHex(a: string, b: string, u: number): string {
  const [ar, ag, ab] = parseHexRgb(a);
  const [br, bg, bb] = parseHexRgb(b);
  return toHex(lerp(ar, br, u), lerp(ag, bg, u), lerp(ab, bb, u));
}

function mixTriple(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  u: number,
): [number, number, number] {
  return [
    Number(lerp(a[0], b[0], u).toFixed(2)),
    Number(lerp(a[1], b[1], u).toFixed(2)),
    Number(lerp(a[2], b[2], u).toFixed(2)),
  ];
}

export function sampleSunCycle(phaseInput: number): SunCyclePalette {
  const phase = clampPhase(phaseInput);
  let k0 = SUN_CYCLE_STOPS[0];
  let k1 = SUN_CYCLE_STOPS[SUN_CYCLE_STOPS.length - 1];
  for (let i = 0; i < SUN_CYCLE_STOPS.length - 1; i += 1) {
    if (phase >= SUN_CYCLE_STOPS[i].t && phase <= SUN_CYCLE_STOPS[i + 1].t) {
      k0 = SUN_CYCLE_STOPS[i];
      k1 = SUN_CYCLE_STOPS[i + 1];
      break;
    }
  }
  const span = k1.t - k0.t || 1;
  const u = (phase - k0.t) / span;
  const label = u < 0.5 ? k0.label : k1.label;

  return {
    phase,
    label,
    skyTop: mixHex(k0.skyTop, k1.skyTop, u),
    skyMid: mixHex(k0.skyMid, k1.skyMid, u),
    skyBottom: mixHex(k0.skyBottom, k1.skyBottom, u),
    wash: mixHex(k0.wash, k1.wash, u),
    duneTop: mixHex(k0.duneTop, k1.duneTop, u),
    duneBottom: mixHex(k0.duneBottom, k1.duneBottom, u),
    lightColor: mixHex(k0.lightColor, k1.lightColor, u),
    shadeColor: mixHex(k0.shadeColor, k1.shadeColor, u),
    glazeColor: mixHex(k0.glazeColor, k1.glazeColor, u),
    sunCore: mixHex(k0.sunCore, k1.sunCore, u),
    sunRim: mixHex(k0.sunRim, k1.sunRim, u),
    sunGlow: mixHex(k0.sunGlow, k1.sunGlow, u),
    waterDeep: mixHex(k0.waterDeep, k1.waterDeep, u),
    waterShallow: mixHex(k0.waterShallow, k1.waterShallow, u),
    waterGlint: mixHex(k0.waterGlint, k1.waterGlint, u),
    keyLight: mixHex(k0.keyLight, k1.keyLight, u),
    rimLight: mixHex(k0.rimLight, k1.rimLight, u),
    hemiSky: mixHex(k0.hemiSky, k1.hemiSky, u),
    hemiGround: mixHex(k0.hemiGround, k1.hemiGround, u),
    keyIntensity: Number(lerp(k0.keyIntensity, k1.keyIntensity, u).toFixed(2)),
    rimIntensity: Number(lerp(k0.rimIntensity, k1.rimIntensity, u).toFixed(2)),
    hemiIntensity: Number(lerp(k0.hemiIntensity, k1.hemiIntensity, u).toFixed(2)),
    keyPosition: mixTriple(k0.keyPosition, k1.keyPosition, u),
  };
}

/** WCAG relative luminance of a `#rrggbb` color. */
export function hexLuminance(hex: string): number {
  const [r8, g8, b8] = parseHexRgb(hex);
  const lin = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r8) + 0.7152 * lin(g8) + 0.0722 * lin(b8);
}

/** WCAG contrast ratio between two `#rrggbb` colors. */
export function contrastRatio(hexA: string, hexB: string): number {
  const la = hexLuminance(hexA);
  const lb = hexLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

export const SUN_CYCLE_VAR_NAMES = [
  "--sun-cycle-sky-top",
  "--sun-cycle-sky-mid",
  "--sun-cycle-sky-bottom",
  "--sun-cycle-wash",
  "--sun-cycle-dune-top",
  "--sun-cycle-dune-bottom",
  "--sun-cycle-light",
  "--sun-cycle-shade",
  "--sun-cycle-glaze",
  "--sun-cycle-sun-core",
  "--sun-cycle-sun-rim",
  "--sun-cycle-sun-glow",
  "--sun-cycle-water-glint",
] as const;

export const NIGHT_OVERRIDE_STORAGE_KEY = "next_chess_summer_night_v1";

export function readNightOverride(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(NIGHT_OVERRIDE_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setNightOverride(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (enabled) {
      window.localStorage.setItem(NIGHT_OVERRIDE_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(NIGHT_OVERRIDE_STORAGE_KEY);
    }
    window.dispatchEvent(new CustomEvent(SUN_CHANGE_EVENT));
  } catch {
    // Storage unavailable
  }
}

export function resolveActiveSunCycle(now: Date = new Date()): {
  phase: number;
  isNight: boolean;
  isManualNight: boolean;
  palette: SunCyclePalette;
} {
  if (readNightOverride()) {
    return {
      phase: 1,
      isNight: true,
      isManualNight: true,
      palette: NIGHT_CYCLE_PALETTE,
    };
  }
  const prefs = readSunPreferences();
  if (prefs.mode === "live") {
    const live = sunPhaseFromDate(now);
    if (live.isSunDown) {
      return {
        phase: live.phase,
        isNight: true,
        isManualNight: false,
        palette: NIGHT_CYCLE_PALETTE,
      };
    }
    return {
      phase: live.phase,
      isNight: false,
      isManualNight: false,
      palette: sampleSunCycle(live.phase),
    };
  }
  const phase = clampPhase(prefs.phase);
  return {
    phase,
    isNight: false,
    isManualNight: false,
    palette: sampleSunCycle(phase),
  };
}

function writePaletteToRoot(el: HTMLElement, palette: SunCyclePalette, isNight: boolean): void {
  if (isNight) {
    el.dataset.sunNight = "true";
    // Override inline `--clay-bg` / `--surface-well` written by `sun.ts` so fullscreen & wells match night.
    el.style.setProperty("--clay-bg", NIGHT_CARD_SURFACE);
    el.style.setProperty("--clay-bg-surface", NIGHT_CARD_SURFACE);
    el.style.setProperty("--surface-well", NIGHT_CYCLE_PALETTE.wash);
  } else {
    if (el.dataset.sunNight === "true") {
      const day = sunState(palette.phase);
      el.style.setProperty("--clay-bg", day.glazeTint);
      el.style.setProperty("--clay-bg-surface", day.glazeTint);
      el.style.setProperty("--surface-well", day.sandTint);
    }
    delete el.dataset.sunNight;
  }

  el.style.setProperty("--sun-cycle-sky-top", palette.skyTop);
  el.style.setProperty("--sun-cycle-sky-mid", palette.skyMid);
  el.style.setProperty("--sun-cycle-sky-bottom", palette.skyBottom);
  el.style.setProperty("--sun-cycle-wash", palette.wash);
  el.style.setProperty("--sun-cycle-dune-top", palette.duneTop);
  el.style.setProperty("--sun-cycle-dune-bottom", palette.duneBottom);
  el.style.setProperty("--sun-cycle-light", palette.lightColor);
  el.style.setProperty("--sun-cycle-shade", palette.shadeColor);
  el.style.setProperty("--sun-cycle-glaze", palette.glazeColor);
  el.style.setProperty("--sun-cycle-sun-core", palette.sunCore);
  el.style.setProperty("--sun-cycle-sun-rim", palette.sunRim);
  el.style.setProperty("--sun-cycle-sun-glow", palette.sunGlow);
  el.style.setProperty("--sun-cycle-water-glint", palette.waterGlint);
}

export function applySunCycleToRoot(
  root?: HTMLElement,
  now: Date = new Date(),
): { phase: number; isNight: boolean; palette: SunCyclePalette } {
  const resolved = resolveActiveSunCycle(now);
  const el =
    root ??
    (typeof document !== "undefined" ? document.documentElement : undefined);
  if (!el) return resolved;

  writePaletteToRoot(el, resolved.palette, resolved.isNight);
  return resolved;
}

export function clearSunCycleFromRoot(root?: HTMLElement): void {
  const el =
    root ??
    (typeof document !== "undefined" ? document.documentElement : undefined);
  if (!el) return;
  delete el.dataset.sunNight;
  for (const name of SUN_CYCLE_VAR_NAMES) {
    el.style.removeProperty(name);
  }
}

interface SyncEntry {
  count: number;
  teardown: () => void;
}

const activeSyncEntries = new WeakMap<HTMLElement, SyncEntry>();

/**
 * Keeps `--sun-cycle-*` and `data-sun-night` synced across EVERY Solstice page.
 * Reference-counted per root element so navigating `/` -> `/profile` -> `/history`
 * never flashes back to midday defaults, while leaving Solstice still cleans up
 * every listener, observer, and interval.
 */
export function mountSunCycleSync(root?: HTMLElement): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  const el = root ?? document.documentElement;
  const existing = activeSyncEntries.get(el);
  if (existing) {
    existing.count += 1;
    applySunCycleToRoot(el);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      existing.count -= 1;
      if (existing.count <= 0) {
        activeSyncEntries.delete(el);
        existing.teardown();
      }
    };
  }

  let timer: ReturnType<typeof setInterval> | null = null;
  let lastObservedPhase: number | null = null;
  let isWriting = false;

  const stopTimer = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const readRootPhase = (): number | null => {
    const v = Number.parseFloat(el.style.getPropertyValue("--sun-phase"));
    return Number.isFinite(v) ? v : null;
  };

  const sync = () => {
    isWriting = true;
    const resolved = applySunCycleToRoot(el);
    lastObservedPhase = readRootPhase() ?? resolved.phase;
    isWriting = false;
    stopTimer();
    if (!document.hidden && readSunPreferences().mode === "live" && !readNightOverride()) {
      timer = setInterval(() => {
        if (!document.hidden) {
          isWriting = true;
          const next = applySunCycleToRoot(el);
          lastObservedPhase = readRootPhase() ?? next.phase;
          isWriting = false;
        }
      }, 60_000);
    }
  };

  sync();

  const observer = new MutationObserver(() => {
    if (isWriting) return;
    if (readNightOverride()) return;
    const raw = readRootPhase();
    if (raw === null) return;
    if (lastObservedPhase !== null && Math.abs(raw - lastObservedPhase) < 0.002) return;
    if (
      readSunPreferences().mode === "live" &&
      sunPhaseFromDate().isSunDown &&
      el.dataset.sunDragging !== "true"
    ) {
      lastObservedPhase = raw;
      return;
    }
    lastObservedPhase = raw;
    isWriting = true;
    writePaletteToRoot(el, sampleSunCycle(raw), false);
    isWriting = false;
  });
  observer.observe(el, { attributes: true, attributeFilter: ["style", "data-sun-dragging"] });

  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === NIGHT_OVERRIDE_STORAGE_KEY || e.key === "next_chess_summer_sun_v1") {
      sync();
    }
  };

  window.addEventListener(SUN_CHANGE_EVENT, sync);
  window.addEventListener("storage", onStorage);
  document.addEventListener("visibilitychange", sync);

  const entry: SyncEntry = {
    count: 1,
    teardown: () => {
      stopTimer();
      observer.disconnect();
      window.removeEventListener(SUN_CHANGE_EVENT, sync);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("visibilitychange", sync);
      clearSunCycleFromRoot(el);
    },
  };
  activeSyncEntries.set(el, entry);

  let released = false;
  return () => {
    if (released) return;
    released = true;
    entry.count -= 1;
    if (entry.count <= 0) {
      activeSyncEntries.delete(el);
      entry.teardown();
    }
  };
}
