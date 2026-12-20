import {
  clampPhase,
  readSunPreferences,
  SUN_CHANGE_EVENT,
  sunPhaseFromDate,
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
    skyTop: "#cfe7f0",
    skyMid: "#ebf4f6",
    skyBottom: "#faf9f5",
    wash: "#f7f8f6",
    duneTop: "#f4f0e8",
    duneBottom: "#e5dccb",
    lightColor: "#ffffff",
    shadeColor: "#6d8491",
    glazeColor: "#ffffff",
    sunCore: "#ffffff",
    sunRim: "#eef6f9",
    sunGlow: "#e2f0f5",
    waterDeep: "#2c6d80",
    waterShallow: "#9ad0da",
    waterGlint: "#ffffff",
    keyLight: "#f9fcff",
    rimLight: "#e4f2f8",
    hemiSky: "#f4f9fb",
    hemiGround: "#dfd6c7",
    keyIntensity: 3.3,
    rimIntensity: 1.35,
    hemiIntensity: 1.95,
    keyPosition: [-8.6, 4.4, 5.2],
  },
  {
    t: 0.25,
    label: "Morning",
    skyTop: "#a4dce2",
    skyMid: "#dcefeb",
    skyBottom: "#faf2db",
    wash: "#f7f0dd",
    duneTop: "#f8eccd",
    duneBottom: "#ebd09c",
    lightColor: "#fffbef",
    shadeColor: "#467580",
    glazeColor: "#fffbef",
    sunCore: "#fffff2",
    sunRim: "#fce99f",
    sunGlow: "#f9df86",
    waterDeep: "#147587",
    waterShallow: "#6ec7ce",
    waterGlint: "#fffce6",
    keyLight: "#fff6dc",
    rimLight: "#d8f0f2",
    hemiSky: "#e6f5f6",
    hemiGround: "#e7cfa0",
    keyIntensity: 3.5,
    rimIntensity: 1.2,
    hemiIntensity: 1.85,
    keyPosition: [-4.5, 7.6, 5.4],
  },
  {
    t: 0.5,
    label: "Midday",
    skyTop: "#8ed3dc",
    skyMid: "#f0f1ca",
    skyBottom: "#fbe59d",
    wash: "#f9edc3",
    duneTop: "#f8e2a0",
    duneBottom: "#ebc267",
    lightColor: "#fff3b0",
    shadeColor: "#336972",
    glazeColor: "#fff4bf",
    sunCore: "#fffee0",
    sunRim: "#f7ca3e",
    sunGlow: "#f6c428",
    waterDeep: "#0e7280",
    waterShallow: "#66cbd0",
    waterGlint: "#fff09c",
    keyLight: "#ffe680",
    rimLight: "#fff3c2",
    hemiSky: "#fff7cc",
    hemiGround: "#ebd08b",
    keyIntensity: 3.8,
    rimIntensity: 1.15,
    hemiIntensity: 1.9,
    keyPosition: [0.6, 10.2, 5.8],
  },
  {
    t: 0.75,
    label: "Golden hour",
    skyTop: "#8fb7c7",
    skyMid: "#f0c9a8",
    skyBottom: "#f5b085",
    wash: "#f4d3b8",
    duneTop: "#f2c098",
    duneBottom: "#d99268",
    lightColor: "#ffd4a8",
    shadeColor: "#6e4648",
    glazeColor: "#ffe0be",
    sunCore: "#fff1d6",
    sunRim: "#f2854d",
    sunGlow: "#ea6d3e",
    waterDeep: "#25586d",
    waterShallow: "#d99e86",
    waterGlint: "#ffc48f",
    keyLight: "#ffad6e",
    rimLight: "#ffd6b8",
    hemiSky: "#ffd8b8",
    hemiGround: "#d9a279",
    keyIntensity: 3.4,
    rimIntensity: 1.25,
    hemiIntensity: 1.65,
    keyPosition: [6.4, 5.8, 4.6],
  },
  {
    t: 1,
    label: "Sunset",
    skyTop: "#d7a9ac",
    skyMid: "#ecada1",
    skyBottom: "#f7b8a8",
    wash: "#f5ccc2",
    duneTop: "#e6a496",
    duneBottom: "#c47164",
    lightColor: "#ffb8ad",
    shadeColor: "#5c2f3b",
    glazeColor: "#ffcbc2",
    sunCore: "#ffe4db",
    sunRim: "#dc4a42",
    sunGlow: "#c93834",
    waterDeep: "#2d3b56",
    waterShallow: "#c46c69",
    waterGlint: "#ff9a8a",
    keyLight: "#ff7266",
    rimLight: "#ffb2a8",
    hemiSky: "#eba6a2",
    hemiGround: "#b56c65",
    keyIntensity: 3.1,
    rimIntensity: 1.35,
    hemiIntensity: 1.5,
    keyPosition: [9.0, 2.8, 3.4],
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
  keyIntensity: 1.6,
  rimIntensity: 0.9,
  hemiIntensity: 0.95,
  keyPosition: [-6.0, 7.2, 4.5],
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

export function resolveActiveSunCycle(now: Date = new Date()): {
  phase: number;
  isNight: boolean;
  palette: SunCyclePalette;
} {
  const prefs = readSunPreferences();
  if (prefs.mode === "live") {
    const live = sunPhaseFromDate(now);
    if (live.isSunDown) {
      return { phase: live.phase, isNight: true, palette: NIGHT_CYCLE_PALETTE };
    }
    return {
      phase: live.phase,
      isNight: false,
      palette: sampleSunCycle(live.phase),
    };
  }
  const phase = clampPhase(prefs.phase);
  return { phase, isNight: false, palette: sampleSunCycle(phase) };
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

  const { palette, isNight } = resolved;
  if (isNight) {
    el.dataset.sunNight = "true";
  } else {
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

/**
 * Keeps `--sun-cycle-*` and `data-sun-night` synced while Solstice is mounted.
 * Cleans up every listener and interval on unmount (zero leaks across theme switches).
 */
export function mountSunCycleSync(root?: HTMLElement): () => void {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return () => {};
  }
  const el = root ?? document.documentElement;
  let timer: ReturnType<typeof setInterval> | null = null;

  const stopTimer = () => {
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
  };

  const sync = () => {
    applySunCycleToRoot(el);
    stopTimer();
    if (!document.hidden && readSunPreferences().mode === "live") {
      timer = setInterval(() => {
        if (!document.hidden) applySunCycleToRoot(el);
      }, 60_000);
    }
  };

  sync();
  window.addEventListener(SUN_CHANGE_EVENT, sync);
  document.addEventListener("visibilitychange", sync);

  return () => {
    stopTimer();
    window.removeEventListener(SUN_CHANGE_EVENT, sync);
    document.removeEventListener("visibilitychange", sync);
    clearSunCycleFromRoot(el);
  };
}
