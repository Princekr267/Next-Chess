/**
 * Pure simulation core for the shared WeatherLayer (rain & snow).
 * No DOM access and no per-particle allocation: every function either returns a
 * number / small state object or mutates pre-allocated typed arrays in place.
 */

export type WeatherKind = "rain" | "snow";

/* ── Ground line ─────────────────────────────────────────────────────────── */

/** The ground is the footer's top edge while visible, else the viewport bottom. */
export function computeGroundY(viewportHeight: number, footerTop: number | null): number {
  if (footerTop === null || !Number.isFinite(footerTop)) return viewportHeight;
  return Math.max(0, Math.min(viewportHeight, footerTop));
}

/* ── Force field ─────────────────────────────────────────────────────────── */

export type FalloffFn = (distance: number, radius: number) => number;

/** Smooth 1 -> 0 falloff with zero slope at both the centre and the rim. */
export const forceFalloff: FalloffFn = (distance, radius) => {
  if (!(radius > 0) || !(distance < radius)) return 0;
  const q = distance / radius;
  const inv = 1 - q * q;
  return inv * inv;
};

export interface ForceField {
  /** Smoothed pointer position (viewport px). */
  x: number;
  y: number;
  /** Smoothed pointer velocity (px/s). */
  vx: number;
  vy: number;
  radius: number;
  /** 0 = no interaction, 1 = full strength. */
  strength: number;
  falloff: FalloffFn;
}

export function createForceField(radius = 150): ForceField {
  return { x: -9999, y: -9999, vx: 0, vy: 0, radius, strength: 0, falloff: forceFalloff };
}

/** Pointer speed (px/s) at which snow swirls fully. */
const SWIRL_SPEED = 600;

/**
 * Signed curl for a flake in direction (`nx`, `ny`) from the pointer. Flakes on
 * opposite sides of the pointer's path turn opposite ways, like a wake; one
 * straight ahead, or beside a resting pointer, does not turn at all.
 */
export function snowSwirl(vx: number, vy: number, nx: number, ny: number): number {
  return Math.max(-1, Math.min(1, (vx * ny - vy * nx) / SWIRL_SPEED));
}

/** 0 for a resting pointer, 1 for a quick one. Snow only answers movement. */
export function pointerStir(field: Pick<ForceField, "vx" | "vy">): number {
  return Math.min(1, Math.hypot(field.vx, field.vy) / SWIRL_SPEED);
}

export const GLINT_MAX = 0.6;

/** Faint twinkle on flakes near the pointer. `near` is the 0..1 field pull. */
export function glintAlpha(near: number, timeSec: number, phase: number): number {
  if (!(near > 0)) return 0;
  const twinkle = 0.5 + 0.5 * Math.sin(timeSec * 5 + phase * 3);
  return Math.min(1, near) * twinkle * twinkle * GLINT_MAX;
}

/* ── Scroll wind ─────────────────────────────────────────────────────────── */

export const WIND_MAX = 170;
const WIND_PER_SCROLL = 0.075;
const WIND_ATTACK = 9;
const WIND_RELEASE = 2.2;

/**
 * Eases the sideways wind (px/s) toward a clamped share of scroll velocity.
 * Attack is quick, release is slow, so a flick leaves a short dying gust.
 */
export function windFromScroll(
  previousWind: number,
  scrollVelocity: number,
  dtSec: number,
  maxWind: number = WIND_MAX,
): number {
  const raw = Number.isFinite(scrollVelocity) ? scrollVelocity * WIND_PER_SCROLL : 0;
  const target = Math.max(-maxWind, Math.min(maxWind, raw));
  const rate = Math.abs(target) > Math.abs(previousWind) ? WIND_ATTACK : WIND_RELEASE;
  const next = previousWind + (target - previousWind) * (1 - Math.exp(-rate * Math.max(0, dtSec)));
  return Math.abs(next) < 0.05 && target === 0 ? 0 : next;
}

/* ── Natural wind ────────────────────────────────────────────────────────── */

const GUST_SLOT_SEC = 13;
const GUST_LENGTH_SEC = 3.4;

/** Cheap repeatable 0..1 noise for a whole number. */
function hash01(n: number): number {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Wind (px/s) as a pure function of time: a slow wandering drift, plus one
 * smooth gust somewhere in each 13 s window. Always within +/- WIND_MAX.
 */
export function naturalWind(timeSec: number): number {
  const drift = 20 * Math.sin(timeSec * 0.23 + 1) + 13 * Math.sin(timeSec * 0.61 + 2.3);
  const slot = Math.floor(timeSec / GUST_SLOT_SEC);
  const startsAt = 1 + hash01(slot) * (GUST_SLOT_SEC - GUST_LENGTH_SEC - 1);
  const u = (timeSec - slot * GUST_SLOT_SEC - startsAt) / GUST_LENGTH_SEC;
  if (u <= 0 || u >= 1) return drift;
  const envelope = Math.sin(Math.PI * u) ** 2;
  const direction = hash01(slot + 0.5) < 0.8 ? -1 : 1;
  return drift + direction * envelope * (55 + 75 * hash01(slot + 0.25));
}

/** Slow sinusoidal breeze for snow (px/s): two long waves, never a gust. */
export function snowDriftWind(timeSec: number): number {
  return 13 * Math.sin(timeSec * 0.13) + 6 * Math.sin(timeSec * 0.31 + 1.4);
}

/* ── Adaptive quality ────────────────────────────────────────────────────── */

export interface QualityState {
  level: number;
  overMs: number;
  underMs: number;
}

export interface QualityConfig {
  budgetMs: number;
  /** Sustained overrun before halving. */
  dropAfterMs: number;
  /** Restore only below `budgetMs * restoreRatio`, sustained for `restoreAfterMs`. */
  restoreRatio: number;
  restoreAfterMs: number;
  minLevel: number;
}

export const QUALITY_CONFIG: QualityConfig = {
  budgetMs: 2,
  dropAfterMs: 1000,
  restoreRatio: 0.4,
  restoreAfterMs: 6000,
  minLevel: 0.25,
};

export const INITIAL_QUALITY: QualityState = { level: 1, overMs: 0, underMs: 0 };

/**
 * Halves the level after 1 s over budget and doubles it back only after a long
 * spell well under budget. Costs between the two thresholds change nothing.
 * The restore threshold is below half the budget, so doubling cannot oscillate.
 */
export function nextQuality(
  state: QualityState,
  stepMs: number,
  elapsedMs: number,
  config: QualityConfig = QUALITY_CONFIG,
): QualityState {
  if (stepMs > config.budgetMs) {
    const overMs = state.overMs + elapsedMs;
    if (overMs >= config.dropAfterMs) {
      return { level: Math.max(config.minLevel, state.level / 2), overMs: 0, underMs: 0 };
    }
    return { level: state.level, overMs, underMs: 0 };
  }
  if (state.level < 1 && stepMs < config.budgetMs * config.restoreRatio) {
    const underMs = state.underMs + elapsedMs;
    if (underMs >= config.restoreAfterMs) {
      return { level: Math.min(1, state.level * 2), overMs: 0, underMs: 0 };
    }
    return { level: state.level, overMs: 0, underMs };
  }
  if (state.overMs === 0 && state.underMs === 0) return state;
  return { level: state.level, overMs: 0, underMs: 0 };
}

/* ── Presets & counts ────────────────────────────────────────────────────── */

export interface WeatherPreset {
  kind: WeatherKind;
  maxParticles: number;
  /** Fall speed (px/s) per depth layer, far -> near. */
  fallSpeed: readonly [number, number, number];
  /** Streak length (rain) or radius (snow) per depth layer. */
  size: readonly [number, number, number];
  alpha: readonly [number, number, number];
  baseWind: number;
  /** How quickly velocity relaxes back to its resting value (1/s). */
  drag: number;
  swayPx: number;
  colour: string;
  litColour: string;
}

export const WEATHER_PRESETS: Record<WeatherKind, WeatherPreset> = {
  rain: {
    kind: "rain",
    maxParticles: 120,
    fallSpeed: [430, 700, 1060],
    size: [14, 32, 62],
    alpha: [0.26, 0.42, 0.46],
    baseWind: -70,
    drag: 3.4,
    swayPx: 0,
    colour: "#cfe3dc",
    litColour: "#ffd58a",
  },
  snow: {
    kind: "snow",
    maxParticles: 150,
    fallSpeed: [20, 40, 70],
    size: [0.7, 1.05, 1.55],
    alpha: [0.5, 0.7, 0.8],
    baseWind: 9,
    drag: 1.5,
    swayPx: 14,
    colour: "#eef6fb",
    litColour: "#ffffff",
  },
};

export const MOBILE_DENSITY = 0.4;
export const GAME_DENSITY = 0.45;

export function particleCount(
  preset: WeatherPreset,
  opts: { mobile: boolean; game: boolean; quality: number },
): number {
  const scale =
    (opts.mobile ? MOBILE_DENSITY : 1) * (opts.game ? GAME_DENSITY : 1) * opts.quality;
  return Math.max(0, Math.min(preset.maxParticles, Math.round(preset.maxParticles * scale)));
}

/* ── Particles ───────────────────────────────────────────────────────────── */

export interface ParticleBuffer {
  capacity: number;
  x: Float32Array;
  y: Float32Array;
  vx: Float32Array;
  vy: Float32Array;
  /** Per-particle size multiplier. */
  scale: Float32Array;
  phase: Float32Array;
  /** 0 far, 1 mid, 2 near. */
  depth: Uint8Array;
}

/** Uneven ground (a snowdrift), in viewport px. `profile` runs 0..1 of height. */
export interface GroundSurface {
  left: number;
  width: number;
  base: number;
  height: number;
  profile: Float32Array;
}

export interface WeatherEnv {
  width: number;
  groundY: number;
  /** False while the footer is offscreen: particles then fall away silently. */
  groundIsFooter: boolean;
  /** When set, replaces the flat `groundY` line; `groundY` is then the viewport bottom. */
  surface: GroundSurface | null;
  /** Board column kept clear of particles and forces (`x1 <= x0` = none). */
  clearX0: number;
  clearX1: number;
  wind: number;
  timeSec: number;
  field: ForceField;
}

export function createEnv(field: ForceField): WeatherEnv {
  return {
    width: 0,
    groundY: 0,
    groundIsFooter: false,
    surface: null,
    clearX0: 0,
    clearX1: 0,
    wind: 0,
    timeSec: 0,
    field,
  };
}

/** Linear read of a height profile at `u` in 0..1; clamped outside that range. */
export function sampleProfile(profile: Float32Array, u: number): number {
  const at = Math.max(0, Math.min(1, u)) * (profile.length - 1);
  const i = Math.min(profile.length - 2, Math.floor(at));
  return profile[i] + (profile[i + 1] - profile[i]) * (at - i);
}

/** Where a particle at `x` comes to rest. */
export function groundYAt(env: WeatherEnv, x: number): number {
  const s = env.surface;
  if (!s) return env.groundY;
  const h = sampleProfile(s.profile, (x - s.left) / s.width);
  return Math.min(env.groundY, s.base - h * s.height);
}

/** Deterministic mulberry32 generator, so simulations are reproducible in tests. */
export function createRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Maps a 0..1 roll onto the viewport width while skipping the clear column. */
export function spawnX(roll: number, width: number, clearX0: number, clearX1: number): number {
  const x0 = Math.max(0, Math.min(width, clearX0));
  const x1 = Math.max(x0, Math.min(width, clearX1));
  const gap = x1 - x0;
  const x = roll * (width - gap);
  return gap > 0 && x >= x0 ? x + gap : x;
}

export function isInClearColumn(x: number, env: WeatherEnv): boolean {
  return env.clearX1 > env.clearX0 && x >= env.clearX0 && x <= env.clearX1;
}

export function respawn(
  buf: ParticleBuffer,
  i: number,
  y: number,
  preset: WeatherPreset,
  env: WeatherEnv,
  rand: () => number,
): void {
  const depth = buf.depth[i];
  buf.x[i] = spawnX(rand(), env.width, env.clearX0, env.clearX1);
  buf.y[i] = y;
  buf.vx[i] = preset.baseWind;
  buf.vy[i] = preset.fallSpeed[depth] * (0.85 + rand() * 0.3);
}

export function createParticles(
  preset: WeatherPreset,
  env: WeatherEnv,
  rand: () => number,
): ParticleBuffer {
  const n = preset.maxParticles;
  const buf: ParticleBuffer = {
    capacity: n,
    x: new Float32Array(n),
    y: new Float32Array(n),
    vx: new Float32Array(n),
    vy: new Float32Array(n),
    scale: new Float32Array(n),
    phase: new Float32Array(n),
    depth: new Uint8Array(n),
  };
  for (let i = 0; i < n; i += 1) {
    buf.depth[i] = i % 3;
    buf.scale[i] = 0.75 + rand() * 0.5;
    buf.phase[i] = rand() * Math.PI * 2;
    respawn(buf, i, rand() * env.groundY, preset, env, rand);
  }
  return buf;
}

/**
 * Advances the first `count` particles by `dtSec` in place.
 * Rain answers the field with a sideways gust; snow is pushed away and swirls.
 * `onLand(x, depth)` fires only for particles that crossed the footer's edge
 * themselves; ones overtaken by a scrolling footer are recycled silently.
 */
export function stepParticles(
  buf: ParticleBuffer,
  count: number,
  dtSec: number,
  preset: WeatherPreset,
  env: WeatherEnv,
  rand: () => number,
  onLand: (x: number, depth: number) => void,
): void {
  const n = Math.min(count, buf.capacity);
  const { field } = env;
  const relax = 1 - Math.exp(-preset.drag * dtSec);
  const isRain = preset.kind === "rain";
  const snowPush = 340 * pointerStir(field);
  const fieldActive = field.strength > 0.001 && !isInClearColumn(field.x, env);

  for (let i = 0; i < n; i += 1) {
    const depth = buf.depth[i];
    const parallax = 0.55 + depth * 0.225;
    const sway =
      preset.swayPx === 0
        ? 0
        : Math.sin(env.timeSec * (0.5 + depth * 0.16) + buf.phase[i]) * preset.swayPx;
    const restVx = (preset.baseWind + env.wind + sway) * parallax;
    const restVy = preset.fallSpeed[depth] * buf.scale[i];

    buf.vx[i] += (restVx - buf.vx[i]) * relax;
    buf.vy[i] += (restVy - buf.vy[i]) * relax;

    if (fieldActive && !isInClearColumn(buf.x[i], env)) {
      const dx = buf.x[i] - field.x;
      const dy = buf.y[i] - field.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const f = field.falloff(dist, field.radius) * field.strength * parallax;
      if (f > 0) {
        const inv = dist > 0.001 ? 1 / dist : 0;
        if (isRain) {
          buf.vx[i] += (field.vx * 2.6 + dx * inv * 520) * f * dtSec;
        } else {
          const nx = dx * inv;
          const ny = dy * inv;
          const curl = snowSwirl(field.vx, field.vy, nx, ny) * 420;
          buf.vx[i] += (nx * snowPush - ny * curl + field.vx * 0.5) * f * dtSec;
          buf.vy[i] += (ny * snowPush + nx * curl + field.vy * 0.5) * f * dtSec;
        }
      }
    }

    const prevY = buf.y[i];
    const prevGround = groundYAt(env, buf.x[i]);
    buf.x[i] += buf.vx[i] * dtSec;
    buf.y[i] = prevY + buf.vy[i] * dtSec;

    const ground = groundYAt(env, buf.x[i]);
    if (buf.y[i] >= ground) {
      const solid = env.surface ? ground < env.groundY : env.groundIsFooter;
      if (solid && prevY < prevGround && !isInClearColumn(buf.x[i], env)) {
        onLand(buf.x[i], depth);
      }
      respawn(buf, i, -30 * rand(), preset, env, rand);
    } else if (buf.x[i] < -40) {
      buf.x[i] = env.width + 38;
    } else if (buf.x[i] > env.width + 40) {
      buf.x[i] = -38;
    }
  }
}

/* ── Device policy ───────────────────────────────────────────────────────── */

export interface WeatherPolicySignals {
  reduceMotion: boolean;
  reduceEffects: boolean;
  /** Tier from `resolvePowerTier`, evaluated without its small-touch-screen rule. */
  tier: "high" | "low" | "fallback";
}

export function isWeatherAllowed(signals: WeatherPolicySignals): boolean {
  return !signals.reduceMotion && !signals.reduceEffects && signals.tier === "high";
}
