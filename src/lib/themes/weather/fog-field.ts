/**
 * Pure fluid-style fog on a coarse grid: velocity carries density, and parted
 * fog slowly closes again. No DOM access, and stepping never allocates.
 *
 * It runs on the CPU on purpose. At about 5,000 cells it is far cheaper than
 * the budget, it can be tested without a GPU, and it does not take one of the
 * browser's limited WebGL contexts from the 3D hero.
 */

export const FOG_MAX_COLS = 96;
export const FOG_MAX_ROWS = 54;
export const FOG_FPS = 30;
export const FOG_BUDGET_MS = 3;
/** Ceiling for the whole fog layer; density 1 is drawn at exactly this. */
export const FOG_PEAK_OPACITY = 0.35;
/** Slate-ice. Dark enough that page text keeps its contrast at the peak. */
export const FOG_TINT = [67, 91, 107] as const;
/** The landing's text is lighter and larger, so its fog can be brighter. */
export const FOG_TINT_LANDING = [128, 154, 170] as const;

const VELOCITY_DECAY = 0.85;
const DENSITY_SPREAD = 0.9;
const VELOCITY_SPREAD = 0.7;
/** Fastest carry in cells per second. */
const MAX_SPEED = 60;

export interface FogField {
  cols: number;
  rows: number;
  /** Velocity in cells per second. */
  u: Float32Array;
  v: Float32Array;
  density: Float32Array;
  /** Highest density after the last step. */
  peak: number;
  scratchA: Float32Array;
  scratchB: Float32Array;
  pressure: Float32Array;
  divergence: Float32Array;
}

/** Near-square cells for any viewport shape, within the 96x54 cap. */
export function fogGridSize(width: number, height: number): { cols: number; rows: number } {
  const cell = Math.max(width / FOG_MAX_COLS, height / FOG_MAX_ROWS, 1);
  return {
    cols: Math.max(8, Math.min(FOG_MAX_COLS, Math.round(width / cell))),
    rows: Math.max(8, Math.min(FOG_MAX_ROWS, Math.round(height / cell))),
  };
}

export function createFogField(cols: number, rows: number): FogField {
  const n = cols * rows;
  return {
    cols,
    rows,
    u: new Float32Array(n),
    v: new Float32Array(n),
    density: new Float32Array(n),
    peak: 0,
    scratchA: new Float32Array(n),
    scratchB: new Float32Array(n),
    pressure: new Float32Array(n),
    divergence: new Float32Array(n),
  };
}

export function clearFog(f: FogField): void {
  f.u.fill(0);
  f.v.fill(0);
  f.density.fill(0);
  f.pressure.fill(0);
  f.peak = 0;
}

/**
 * Carries `src` along the velocity into `out` by looking backwards from every
 * cell. Each result blends four existing values, so it can never leave the
 * range already present in `src`.
 */
export function advect(
  f: FogField,
  src: Float32Array,
  out: Float32Array,
  dtSec: number,
  driftU = 0,
): void {
  const { cols, rows, u, v } = f;
  const maxX = cols - 1;
  const maxY = rows - 1;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const i = y * cols + x;
      const sx = Math.max(0, Math.min(maxX, x - (u[i] + driftU) * dtSec));
      const sy = Math.max(0, Math.min(maxY, y - v[i] * dtSec));
      const x0 = Math.min(maxX - 1, Math.floor(sx));
      const y0 = Math.min(maxY - 1, Math.floor(sy));
      const tx = sx - x0;
      const ty = sy - y0;
      const a = y0 * cols + x0;
      const top = src[a] + (src[a + 1] - src[a]) * tx;
      const bottom = src[a + cols] + (src[a + cols + 1] - src[a + cols]) * tx;
      out[i] = top + (bottom - top) * ty;
    }
  }
}

/** Blends each cell toward its neighbours' mean, then scales it. */
function spread(
  f: FogField,
  src: Float32Array,
  out: Float32Array,
  mix: number,
  keep: number,
): number {
  const { cols, rows } = f;
  let peak = 0;
  for (let y = 0; y < rows; y += 1) {
    const up = y > 0 ? -cols : 0;
    const down = y < rows - 1 ? cols : 0;
    for (let x = 0; x < cols; x += 1) {
      const i = y * cols + x;
      const left = x > 0 ? -1 : 0;
      const right = x < cols - 1 ? 1 : 0;
      const mean = (src[i + up] + src[i + down] + src[i + left] + src[i + right]) / 4;
      const value = (src[i] + (mean - src[i]) * mix) * keep;
      out[i] = value;
      if (value > peak) peak = value;
    }
  }
  return peak;
}

/** Removes most divergence, which turns a straight push into curling eddies. */
function project(f: FogField, iterations: number): void {
  const { cols, rows, u, v, pressure, divergence } = f;
  if (iterations <= 0) return;
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      const i = y * cols + x;
      divergence[i] = -0.5 * (u[i + 1] - u[i - 1] + v[i + cols] - v[i - cols]);
    }
  }
  pressure.fill(0);
  for (let k = 0; k < iterations; k += 1) {
    for (let y = 1; y < rows - 1; y += 1) {
      for (let x = 1; x < cols - 1; x += 1) {
        const i = y * cols + x;
        pressure[i] =
          (divergence[i] +
            pressure[i - 1] +
            pressure[i + 1] +
            pressure[i - cols] +
            pressure[i + cols]) /
          4;
      }
    }
  }
  for (let y = 1; y < rows - 1; y += 1) {
    for (let x = 1; x < cols - 1; x += 1) {
      const i = y * cols + x;
      u[i] -= 0.5 * (pressure[i + 1] - pressure[i - 1]);
      v[i] -= 0.5 * (pressure[i + cols] - pressure[i - cols]);
    }
  }
}

/**
 * Advances the field in place. `driftU` is an even sideways wind (cells/s).
 * Density only moves and softens here; `refillFog` brings it back to rest.
 */
export function stepFog(
  f: FogField,
  dtSec: number,
  iterations: number,
  driftU = 0,
): void {
  const { u, v, density, scratchA, scratchB } = f;
  const mixV = 1 - Math.exp(-VELOCITY_SPREAD * dtSec);
  const keepV = Math.exp(-VELOCITY_DECAY * dtSec);

  // Both components must be read through the same, not yet updated, velocity.
  advect(f, u, scratchA, dtSec);
  advect(f, v, scratchB, dtSec);
  spread(f, scratchA, u, mixV, keepV);
  spread(f, scratchB, v, mixV, keepV);
  project(f, iterations);

  advect(f, density, scratchA, dtSec, driftU);
  f.peak = spread(f, scratchA, density, 1 - Math.exp(-DENSITY_SPREAD * dtSec), 1);
}

const NOISE_SIZE = 64;

/** Tileable 0..1 cloud noise: three octaves of smooth value noise, made once. */
export function createFogNoise(rand: () => number): Float32Array {
  const out = new Float32Array(NOISE_SIZE * NOISE_SIZE);
  for (const [cells, weight] of [[4, 0.55], [8, 0.3], [16, 0.15]] as const) {
    const grid = Float32Array.from({ length: cells * cells }, rand);
    const step = NOISE_SIZE / cells;
    for (let y = 0; y < NOISE_SIZE; y += 1) {
      for (let x = 0; x < NOISE_SIZE; x += 1) {
        const gx = Math.floor(x / step);
        const gy = Math.floor(y / step);
        const fx = x / step - gx;
        const fy = y / step - gy;
        const tx = fx * fx * (3 - 2 * fx);
        const ty = fy * fy * (3 - 2 * fy);
        const at = (i: number, j: number) => grid[(j % cells) * cells + (i % cells)];
        const top = at(gx, gy) + (at(gx + 1, gy) - at(gx, gy)) * tx;
        const low = at(gx, gy + 1) + (at(gx + 1, gy + 1) - at(gx, gy + 1)) * tx;
        out[y * NOISE_SIZE + x] += (top + (low - top) * ty) * weight;
      }
    }
  }
  return out;
}

/** Bilinear read that wraps around, so banks can drift for ever. */
function readNoise(noise: Float32Array, x: number, y: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const tx = x - x0;
  const ty = y - y0;
  const m = NOISE_SIZE - 1;
  const row0 = (y0 & m) * NOISE_SIZE;
  const row1 = ((y0 + 1) & m) * NOISE_SIZE;
  const c0 = x0 & m;
  const c1 = (x0 + 1) & m;
  const top = noise[row0 + c0] + (noise[row0 + c1] - noise[row0 + c0]) * tx;
  const low = noise[row1 + c0] + (noise[row1 + c1] - noise[row1 + c0]) * tx;
  return top + (low - top) * ty;
}

/**
 * How thick undisturbed fog is at a grid cell: two sheets of banks sliding past
 * each other, thicker toward the ground but present up to the top.
 */
export function restingFog(noise: Float32Array, x: number, y: number, rows: number, t: number): number {
  const a = readNoise(noise, x * 0.42 + t * 0.75, y * 0.7 + t * 0.09);
  const b = readNoise(noise, x * 0.23 - t * 0.4 + 19, y * 0.5 + 31);
  const bank = Math.max(0, Math.min(1, (a * 0.6 + b * 0.4 - 0.3) / 0.38));
  return bank * bank * (3 - 2 * bank) * (0.62 + 0.38 * (y / Math.max(1, rows - 1)));
}

/** Eases every cell back toward its resting fog at `rate` per second. */
export function refillFog(
  f: FogField,
  noise: Float32Array,
  t: number,
  rate: number,
  dtSec: number,
): void {
  const { cols, rows, density } = f;
  const mix = 1 - Math.exp(-rate * dtSec);
  let peak = 0;
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      const i = y * cols + x;
      density[i] += (restingFog(noise, x, y, rows, t) - density[i]) * mix;
      if (density[i] > peak) peak = density[i];
    }
  }
  f.peak = peak;
}

/** Ragged edge for a fog stroke. `seed` moves along the stroke, so no two dabs match. */
export interface FogGrain {
  noise: Float32Array;
  seed: number;
}

/**
 * Wipes fog along the pointer's movement. The dab is long in the direction of
 * travel and thin across it. With `grain` its edge is torn by noise, so what is
 * left behind is a ragged streak and never the outline of a disc.
 */
export function partFog(
  f: FogField,
  cx: number,
  cy: number,
  pushU: number,
  pushV: number,
  radius: number,
  amount: number,
  grain: FogGrain | null = null,
): void {
  const { cols, rows, density, u, v } = f;
  const reach = radius * 2.4;
  const x0 = Math.max(0, Math.ceil(cx - reach));
  const x1 = Math.min(cols - 1, Math.floor(cx + reach));
  const y0 = Math.max(0, Math.ceil(cy - reach));
  const y1 = Math.min(rows - 1, Math.floor(cy + reach));
  const tu = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, pushU));
  const tv = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, pushV));
  const speed = Math.hypot(tu, tv);
  const ax = speed > 0.001 ? tu / speed : 1;
  const ay = speed > 0.001 ? tv / speed : 0;
  const along = 1 + Math.min(0.5, speed / 30);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const dx = x - cx;
      const dy = y - cy;
      const a = (dx * ax + dy * ay) / along;
      const b = dy * ax - dx * ay;
      let d = Math.sqrt(a * a + b * b) / radius;
      if (grain) {
        const n = readNoise(grain.noise, x * 2.7 + grain.seed, y * 2.7) * 0.65 +
          readNoise(grain.noise, x * 6.1, y * 6.1 + grain.seed * 1.7) * 0.35;
        d += (n - 0.5) * 1.7;
        if (d < 0) d = 0;
      }
      if (d >= 1.7) continue;
      const i = y * cols + x;
      if (d >= 1) {
        const rim = Math.sin(((d - 1) / 0.7) * Math.PI);
        density[i] += (1 - density[i]) * rim * Math.min(1, amount) * (grain ? 0.04 : 0.12);
        continue;
      }
      const w = (1 - d * d) * (1 - d * d);
      density[i] *= 1 - Math.min(1, w * amount * 1.6);
      // Fog rolls off to either side of the path, not outward in every direction.
      const out = (w * 14 * Math.sign(b)) / radius;
      u[i] += (tu - ay * out - u[i]) * w * 0.45;
      v[i] += (tv + ax * out - v[i]) * w * 0.45;
    }
  }
}

/** Writes density into the alpha channel; the layer's opacity sets the peak. */
export function paintFog(
  f: FogField,
  rgba: Uint8ClampedArray,
  [r, g, b]: readonly [number, number, number] = FOG_TINT,
): void {
  for (let i = 0; i < f.density.length; i += 1) {
    const d = f.density[i];
    const p = i * 4;
    rgba[p] = r;
    rgba[p + 1] = g;
    rgba[p + 2] = b;
    // Lifts thin fog, which would otherwise be lost against the dark page.
    rgba[p + 3] = d * (2 - d) * 255;
  }
}
