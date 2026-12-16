/**
 * Pure sun simulation for SUMMER-2 ("Glazed Terracotta, Poolside Island").
 * Five named OKLCH keyframes interpolated along the shortest hue arc:
 * Sunrise (0) -> Morning (0.22) -> Midday (0.50) -> Golden hour (0.78) -> Sunset (1).
 * Stops strictly at sunset (no night phase, ever).
 */

export type SunMode = "manual" | "live" | "game";

export interface SunPreferences {
  phase: number;
  mode: "manual" | "live";
  gameFollows: boolean;
  drift?: boolean;
}

export const SUN_POPOVER_OPEN_EVENT = "next-chess:sun-popover-open";

export interface SunState {
  phase: number;
  label: string;
  timeText: string;
  x: number;
  y: number;
  lightAngleDeg: number;
  shadowLength: number;
  dx: number;
  dy: number;
  glazeX: number;
  glazeY: number;
  glazeOpacity: number;
  lightHue: number;
  tintMix: number;
  shadeHue: readonly [number, number, number];
  skyStops: readonly [string, string];
  canvasTint: string;
  glazeTint: string;
  sandTint: string;
  lightTileTint: string;
  darkTileTint: string;
  clockArcColor: string;
  causticSpeed: number;
  causticBrightness: number;
  themeColor: string;
}

export const SUN_STORAGE_KEY = "next_chess_summer_sun_v1";
export const SUN_CHANGE_EVENT = "next-chess:sun-change";
export const SUNRISE_MINUTES = 6 * 60; // 06:00
export const SUNSET_MINUTES = 18 * 60 + 30; // 18:30
export const DEFAULT_SUN_PHASE = 0.5;

export const DEFAULT_SUN_PREFS: SunPreferences = {
  phase: DEFAULT_SUN_PHASE,
  mode: "manual",
  gameFollows: false,
  drift: true,
};

interface OklchColor {
  l: number;
  c: number;
  h: number;
}

interface SunKeyframe {
  phase: number;
  name: string;
  lightHue: number;
  tintMix: number;
  shadeHue: readonly [number, number, number];
  skyTop: OklchColor;
  skyHorizon: OklchColor;
  glaze: OklchColor;
  sand: OklchColor;
  lightTile: OklchColor;
  darkTile: OklchColor;
  clockArc: OklchColor;
  causticSpeed: number;
  causticBrightness: number;
}

/** Named OKLCH keyframes: aqua-top sky to warm horizon + glazed terracotta material warmth. */
export const SUN_KEYFRAMES: readonly SunKeyframe[] = [
  {
    phase: 0,
    name: "Sunrise",
    lightHue: 34,
    tintMix: 0.11,
    shadeHue: [78, 42, 88],
    skyTop: { l: 0.875, c: 0.068, h: 198 },
    skyHorizon: { l: 0.945, c: 0.045, h: 58 },
    glaze: { l: 0.986, c: 0.014, h: 78 },
    sand: { l: 0.868, c: 0.068, h: 76 },
    lightTile: { l: 0.896, c: 0.056, h: 78 },
    darkTile: { l: 0.544, c: 0.09, h: 204 },
    clockArc: { l: 0.585, c: 0.135, h: 38 },
    causticSpeed: 58,
    causticBrightness: 0.58,
  },
  {
    phase: 0.22,
    name: "Morning",
    lightHue: 185,
    tintMix: 0.05,
    shadeHue: [24, 78, 96],
    skyTop: { l: 0.895, c: 0.072, h: 194 },
    skyHorizon: { l: 0.968, c: 0.028, h: 86 },
    glaze: { l: 0.99, c: 0.011, h: 88 },
    sand: { l: 0.874, c: 0.068, h: 82 },
    lightTile: { l: 0.903, c: 0.055, h: 82 },
    darkTile: { l: 0.548, c: 0.092, h: 199 },
    clockArc: { l: 0.545, c: 0.096, h: 200 },
    causticSpeed: 50,
    causticBrightness: 0.8,
  },
  {
    phase: 0.5,
    name: "Midday",
    lightHue: 190,
    tintMix: 0,
    shadeHue: [11, 92, 108],
    skyTop: { l: 0.905, c: 0.074, h: 192 },
    skyHorizon: { l: 0.978, c: 0.02, h: 92 },
    glaze: { l: 0.992, c: 0.01, h: 88 },
    sand: { l: 0.876, c: 0.068, h: 82 },
    lightTile: { l: 0.906, c: 0.055, h: 82 },
    darkTile: { l: 0.550, c: 0.092, h: 198 },
    clockArc: { l: 0.525, c: 0.094, h: 202 },
    causticSpeed: 42,
    causticBrightness: 1,
  },
  {
    phase: 0.78,
    name: "Golden hour",
    lightHue: 40,
    tintMix: 0.09,
    shadeHue: [58, 56, 86],
    skyTop: { l: 0.885, c: 0.068, h: 200 },
    skyHorizon: { l: 0.955, c: 0.044, h: 66 },
    glaze: { l: 0.988, c: 0.013, h: 80 },
    sand: { l: 0.87, c: 0.068, h: 76 },
    lightTile: { l: 0.898, c: 0.056, h: 78 },
    darkTile: { l: 0.546, c: 0.09, h: 202 },
    clockArc: { l: 0.568, c: 0.132, h: 39 },
    causticSpeed: 52,
    causticBrightness: 0.82,
  },
  {
    phase: 1,
    name: "Sunset",
    lightHue: 28,
    tintMix: 0.12,
    shadeHue: [82, 42, 92],
    skyTop: { l: 0.86, c: 0.07, h: 206 },
    skyHorizon: { l: 0.938, c: 0.05, h: 48 },
    glaze: { l: 0.984, c: 0.015, h: 72 },
    sand: { l: 0.866, c: 0.066, h: 72 },
    lightTile: { l: 0.892, c: 0.056, h: 74 },
    darkTile: { l: 0.542, c: 0.088, h: 206 },
    clockArc: { l: 0.625, c: 0.175, h: 30 },
    causticSpeed: 60,
    causticBrightness: 0.54,
  },
] as const;

export function clampPhase(phase: number): number {
  if (!Number.isFinite(phase)) return DEFAULT_SUN_PHASE;
  return Math.min(1, Math.max(0, phase));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function shortestHueLerp(h1: number, h2: number, t: number): number {
  const diff = ((((h2 - h1) % 360) + 540) % 360) - 180;
  return (((h1 + diff * t) % 360) + 360) % 360;
}

function mixOklch(a: OklchColor, b: OklchColor, t: number): OklchColor {
  return {
    l: lerp(a.l, b.l, t),
    c: lerp(a.c, b.c, t),
    h: shortestHueLerp(a.h, b.h, t),
  };
}

function linearToSrgb8(lin: number): number {
  const c = Math.max(0, Math.min(1, lin));
  const s = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(Math.max(0, Math.min(255, s * 255)));
}

/** Converts an OKLCH tuple to a clamped sRGB `#rrggbb` hex string. */
export function oklchToHex(color: OklchColor): string {
  const rad = (color.h * Math.PI) / 180;
  const a = color.c * Math.cos(rad);
  const b = color.c * Math.sin(rad);

  const l_ = color.l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = color.l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = color.l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const rLin = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const gLin = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const bLin = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  return (
    "#" +
    [linearToSrgb8(rLin), linearToSrgb8(gLin), linearToSrgb8(bLin)]
      .map((n) => n.toString(16).padStart(2, "0"))
      .join("")
  );
}

export function formatSunClock(phase: number): string {
  const p = clampPhase(phase);
  const totalMin = Math.round(
    SUNRISE_MINUTES + p * (SUNSET_MINUTES - SUNRISE_MINUTES),
  );
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

function getSunPeriodName(phase: number): string {
  let closest = SUN_KEYFRAMES[0];
  let minDist = Infinity;
  for (const kf of SUN_KEYFRAMES) {
    const dist = Math.abs(phase - kf.phase);
    if (dist < minDist) {
      minDist = dist;
      closest = kf;
    }
  }
  return closest.name;
}

/** Computes complete sun geometry, OKLCH sky/tiles/glaze, clock arc color, and clay shadow tokens. */
export function sunState(phaseInput: number): SunState {
  const phase = clampPhase(phaseInput);

  let k0 = SUN_KEYFRAMES[0];
  let k1 = SUN_KEYFRAMES[SUN_KEYFRAMES.length - 1];
  for (let i = 0; i < SUN_KEYFRAMES.length - 1; i += 1) {
    if (phase >= SUN_KEYFRAMES[i].phase && phase <= SUN_KEYFRAMES[i + 1].phase) {
      k0 = SUN_KEYFRAMES[i];
      k1 = SUN_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = k1.phase - k0.phase || 1;
  const t = (phase - k0.phase) / span;

  const theta = Math.PI * (1 - phase);
  const x = Number((0.5 + 0.44 * Math.cos(theta)).toFixed(4));
  const y = Number((0.88 - 0.72 * Math.sin(theta)).toFixed(4));
  const dx = Number(((0.5 - x) * 2.15).toFixed(3));
  const dy = Number((0.42 + (1 - Math.sin(theta)) * 0.36).toFixed(3));
  const shadowLength = Number(
    (0.85 + 1.05 * Math.pow(Math.cos(theta), 2)).toFixed(3),
  );
  const lightAngleDeg = Number((98 + phase * 164).toFixed(1));
  const glazeX = Math.round(x * 100);
  const glazeY = Math.round(Math.max(8, (y - 0.1) * 42));
  const glazeOpacity = Number((0.18 + 0.12 * Math.sin(theta)).toFixed(3));

  const shadeHue: [number, number, number] = [
    Math.round(lerp(k0.shadeHue[0], k1.shadeHue[0], t)),
    Math.round(lerp(k0.shadeHue[1], k1.shadeHue[1], t)),
    Math.round(lerp(k0.shadeHue[2], k1.shadeHue[2], t)),
  ];

  const skyTopHex = oklchToHex(mixOklch(k0.skyTop, k1.skyTop, t));
  const skyHorizonHex = oklchToHex(mixOklch(k0.skyHorizon, k1.skyHorizon, t));
  const glazeHex = oklchToHex(mixOklch(k0.glaze, k1.glaze, t));
  const sandHex = oklchToHex(mixOklch(k0.sand, k1.sand, t));
  const lightTileTint = oklchToHex(mixOklch(k0.lightTile, k1.lightTile, t));
  const darkTileTint = oklchToHex(mixOklch(k0.darkTile, k1.darkTile, t));
  const clockArcColor = oklchToHex(mixOklch(k0.clockArc, k1.clockArc, t));

  return {
    phase,
    label: getSunPeriodName(phase),
    timeText: formatSunClock(phase),
    x,
    y,
    lightAngleDeg,
    shadowLength,
    dx,
    dy,
    glazeX,
    glazeY,
    glazeOpacity,
    lightHue: Math.round(shortestHueLerp(k0.lightHue, k1.lightHue, t)),
    tintMix: Number(lerp(k0.tintMix, k1.tintMix, t).toFixed(3)),
    shadeHue,
    skyStops: [skyTopHex, skyHorizonHex],
    canvasTint: glazeHex,
    glazeTint: glazeHex,
    sandTint: sandHex,
    lightTileTint,
    darkTileTint,
    clockArcColor,
    causticSpeed: Number(lerp(k0.causticSpeed, k1.causticSpeed, t).toFixed(1)),
    causticBrightness: Number(
      lerp(k0.causticBrightness, k1.causticBrightness, t).toFixed(2),
    ),
    themeColor: skyTopHex,
  };
}

/** Resolves live sun phase from local clock (06:00 sunrise -> 18:30 sunset, no night phase). */
export function sunPhaseFromDate(now: Date = new Date()): {
  phase: number;
  isSunDown: boolean;
  notice: string | null;
} {
  const mins = now.getHours() * 60 + now.getMinutes();
  if (mins >= SUNSET_MINUTES) {
    return {
      phase: 1,
      isSunDown: true,
      notice: "The sun is down: showing sunset",
    };
  }
  if (mins < SUNRISE_MINUTES) {
    const nightStatus =
      mins < 180 ? "The sun is down: showing sunset" : "Before sunrise: showing sunrise";
    return {
      phase: mins < 180 ? 1 : 0,
      isSunDown: true,
      notice: nightStatus,
    };
  }
  const phase = clampPhase(
    (mins - SUNRISE_MINUTES) / (SUNSET_MINUTES - SUNRISE_MINUTES),
  );
  return { phase, isSunDown: false, notice: null };
}

/** Maps game progression (plies 0..80+) into 0.1..0.9 sun phase, settling to sunset at finish. */
export function sunPhaseFromPlies(plies: number, isGameOver = false): number {
  if (isGameOver) return 1;
  const safePlies = Number.isFinite(plies) ? Math.max(0, plies) : 0;
  return clampPhase(0.1 + (0.8 * safePlies) / 80);
}

export function readSunPreferences(): SunPreferences {
  if (typeof window === "undefined") return DEFAULT_SUN_PREFS;
  try {
    const raw = window.localStorage.getItem(SUN_STORAGE_KEY);
    if (!raw) return DEFAULT_SUN_PREFS;
    const parsed = JSON.parse(raw) as Partial<SunPreferences>;
    return {
      phase: clampPhase(
        typeof parsed.phase === "number" ? parsed.phase : DEFAULT_SUN_PHASE,
      ),
      mode: parsed.mode === "live" ? "live" : "manual",
      gameFollows: Boolean(parsed.gameFollows),
      drift: parsed.drift !== false,
    };
  } catch {
    return DEFAULT_SUN_PREFS;
  }
}

export function writeSunPreferences(prefs: SunPreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      SUN_STORAGE_KEY,
      JSON.stringify({
        phase: clampPhase(prefs.phase),
        mode: prefs.mode === "live" ? "live" : "manual",
        gameFollows: Boolean(prefs.gameFollows),
        drift: prefs.drift !== false,
      }),
    );
    window.dispatchEvent(new CustomEvent(SUN_CHANGE_EVENT));
  } catch {
    // Storage full or unavailable
  }
}

const SUN_CSS_VAR_NAMES = [
  "--sun-phase",
  "--sun-x",
  "--sun-y",
  "--sun-vx",
  "--sun-vy",
  "--sun-dx",
  "--sun-dy",
  "--sun-slen",
  "--sun-shadow-x",
  "--sun-shadow-y",
  "--sun-glaze-x",
  "--sun-glaze-y",
  "--sun-glaze-op",
  "--light-angle",
  "--shade-hue",
  "--clay-bg",
  "--clay-bg-surface",
  "--surface-well",
  "--theme-color",
  "--board-sq-light",
  "--board-sq-dark",
  "--sun-sky-top",
  "--sun-sky-bottom",
  "--sun-caustic-dur",
  "--sun-caustic-bright",
  "--sun-clock-arc",
  "--sun-tint-mix",
  "--sun-piece-dx",
  "--sun-piece-dy",
  "--sun-skew-x",
] as const;

let lastMetaUpdateAt = 0;

/** Updates transform-only sky sun coordinates (used every 1s by slow drift). */
export function applySunSkyVars(state: SunState, root?: HTMLElement): void {
  const el =
    root ??
    (typeof document !== "undefined" ? document.documentElement : undefined);
  if (!el) return;
  el.style.setProperty("--sun-vx", `${(state.x * 100).toFixed(2)}vw`);
  el.style.setProperty("--sun-vy", `${(state.y * 100).toFixed(2)}dvh`);
}

/**
 * Applies `--sun-*` variables directly on `:root` without React re-renders.
 * Throttles runtime `<meta name="theme-color">` writes to at most once per second.
 */
export function applySunCssVars(
  state: SunState,
  options: {
    root?: HTMLElement;
    doc?: Document;
    nowMs?: number;
    throttleMs?: number;
  } = {},
): void {
  const doc =
    options.doc ?? (typeof document !== "undefined" ? document : undefined);
  const root = options.root ?? doc?.documentElement;
  if (!root || !doc) return;

  root.style.setProperty("--sun-phase", String(state.phase));
  root.style.setProperty("--sun-x", `${(state.x * 100).toFixed(2)}%`);
  root.style.setProperty("--sun-y", `${(state.y * 100).toFixed(2)}%`);
  applySunSkyVars(state, root);
  root.style.setProperty("--sun-dx", String(state.dx));
  root.style.setProperty("--sun-dy", String(state.dy));
  root.style.setProperty("--sun-slen", String(state.shadowLength));
  root.style.setProperty("--sun-shadow-x", (state.dx * state.shadowLength).toFixed(2));
  root.style.setProperty("--sun-shadow-y", (state.dy * state.shadowLength).toFixed(2));
  root.style.setProperty("--sun-glaze-x", `${state.glazeX}%`);
  root.style.setProperty("--sun-glaze-y", `${state.glazeY}%`);
  root.style.setProperty("--sun-glaze-op", String(state.glazeOpacity));
  root.style.setProperty("--light-angle", `${state.lightAngleDeg}deg`);
  root.style.setProperty("--shade-hue", state.shadeHue.join(", "));
  root.style.setProperty("--clay-bg", state.glazeTint);
  root.style.setProperty("--clay-bg-surface", state.glazeTint);
  root.style.setProperty("--surface-well", state.sandTint);
  root.style.setProperty("--theme-color", state.themeColor);
  root.style.setProperty("--board-sq-light", state.lightTileTint);
  root.style.setProperty("--board-sq-dark", state.darkTileTint);
  root.style.setProperty("--sun-sky-top", state.skyStops[0]);
  root.style.setProperty("--sun-sky-bottom", state.skyStops[1]);
  root.style.setProperty("--sun-caustic-dur", `${state.causticSpeed}s`);
  root.style.setProperty("--sun-caustic-bright", String(state.causticBrightness));
  root.style.setProperty("--sun-clock-arc", state.clockArcColor);
  root.style.setProperty("--sun-tint-mix", String(state.tintMix));
  root.style.setProperty("--sun-piece-dx", `${(state.dx * 2.2).toFixed(2)}px`);
  root.style.setProperty("--sun-piece-dy", `${(state.dy * 2.2).toFixed(2)}px`);
  root.style.setProperty("--sun-skew-x", `${(state.dx * 26).toFixed(1)}deg`);

  const now = options.nowMs ?? Date.now();
  const minInterval = options.throttleMs ?? 1000;
  if (now - lastMetaUpdateAt >= minInterval || lastMetaUpdateAt === 0) {
    lastMetaUpdateAt = now;
    let meta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = doc.createElement("meta");
      meta.setAttribute("name", "theme-color");
      doc.head?.appendChild(meta);
    }
    meta.setAttribute("content", state.themeColor);
  }
}

export function clearSunCssVars(root?: HTMLElement): void {
  const el =
    root ??
    (typeof document !== "undefined" ? document.documentElement : undefined);
  if (!el) return;
  for (const name of SUN_CSS_VAR_NAMES) {
    el.style.removeProperty(name);
  }
  delete el.dataset.sunDragging;
}

export function resetSunMetaThrottleForTests(): void {
  lastMetaUpdateAt = 0;
}
