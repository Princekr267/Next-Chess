/**
 * Procedural cumulus clouds as pure pixel maths: heaps of puffs, roughened by
 * layered noise, then lit as a bumpy surface. The work is written as generators
 * that pause every few rows, so a caller can spread it over idle time.
 */

export const CLOUD_WIDTH = 420;
export const CLOUD_HEIGHT = 210;
/** One seed per shape; picked by eye for seven clearly different outlines. */
export const CLOUD_SEEDS = [11, 29, 47, 83, 131, 197] as const;

const ROWS_PER_STEP = 5;
/** Height of the flat underside, as a share of the sprite. */
const BASE_LINE = 0.8;

export interface CloudMasks {
  width: number;
  height: number;
  /** Cover, 0..255. */
  body: Uint8ClampedArray;
  /** Light from the upper left and upper right, already limited by cover. */
  litLeft: Uint8ClampedArray;
  litRight: Uint8ClampedArray;
  /** Parts that face down, which a low sun warms from below. */
  under: Uint8ClampedArray;
}

interface Puff {
  x: number;
  y: number;
  r: number;
}

function createRandom(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smoothstep(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

type Noise = (x: number, y: number) => number;

/** Smooth value noise in 0..1 over a repeating 64-cell lattice. */
function createNoise(rand: () => number): Noise {
  const lattice = Float32Array.from({ length: 64 * 64 }, rand);
  return (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const x0 = xi & 63;
    const x1 = (xi + 1) & 63;
    const row0 = (yi & 63) * 64;
    const row1 = ((yi + 1) & 63) * 64;
    const top = lattice[row0 + x0] + (lattice[row0 + x1] - lattice[row0 + x0]) * u;
    const bottom = lattice[row1 + x0] + (lattice[row1 + x1] - lattice[row1 + x0]) * u;
    return top + (bottom - top) * v;
  };
}

/** Three layers of smooth noise, 0..1. */
function fractal(noise: Noise, x: number, y: number): number {
  return (
    noise(x, y) * 0.55 +
    noise(x * 2.03 + 17.3, y * 2.03 + 9.1) * 0.29 +
    noise(x * 4.1 + 5.7, y * 4.1 + 23.9) * 0.16
  );
}

/**
 * Rounded domes packed side by side, 0..1: high at each cell's centre with a
 * soft crease between neighbours. This is what gives cumulus its lobes.
 */
function domes(noise: Noise, x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  let near = 4;
  for (let cy = yi - 1; cy <= yi + 1; cy += 1) {
    for (let cx = xi - 1; cx <= xi + 1; cx += 1) {
      const dx = cx + 0.15 + 0.7 * noise(cx, cy) - x;
      const dy = cy + 0.15 + 0.7 * noise(cx + 21, cy + 37) - y;
      const d = dx * dx + dy * dy;
      if (d < near) near = d;
    }
  }
  return Math.max(0, 1 - near);
}

/** A wide flat row, then heaps piled on one to three towers. */
function planPuffs(rand: () => number, aspect: number): Puff[] {
  const puffs: Puff[] = [];
  const middle = aspect / 2;
  const reach = aspect * (0.3 + rand() * 0.09);
  for (let i = 0; i < 13; i += 1) {
    const g = (i / 12) * 2 - 1;
    const r = 0.07 + 0.075 * (1 - g * g) + rand() * 0.03;
    puffs.push({ x: middle + g * reach, y: BASE_LINE - r * 0.55, r });
  }
  const towers = 1 + Math.floor(rand() * 3);
  for (let t = 0; t < towers; t += 1) {
    const at = towers === 1 ? (rand() - 0.5) * 0.5 : (t / (towers - 1)) * 0.76 - 0.38 + (rand() - 0.5) * 0.24;
    const tall = (0.26 + rand() * 0.22) * (1 - Math.abs(at) * 0.45);
    for (let i = 0; i < 9; i += 1) {
      const up = i / 8;
      const r = 0.07 + 0.1 * (1 - up * 0.6) * (0.7 + rand() * 0.6);
      puffs.push({
        x: middle + at * reach + (rand() - 0.5) * 0.6 * (1 - up * 0.62),
        y: Math.max(r + 0.07, BASE_LINE - 0.08 - up * tall),
        r,
      });
    }
  }
  return puffs;
}

/** Builds one cloud, yielding between small groups of rows. */
export function* buildCloud(
  seed: number,
  width: number = CLOUD_WIDTH,
  height: number = CLOUD_HEIGHT,
): Generator<void, CloudMasks> {
  const rand = createRandom(seed);
  const noise = createNoise(rand);
  const aspect = width / height;
  const puffs = planPuffs(rand, aspect);
  const n = width * height;
  const cover = new Float32Array(n);
  const bump = new Float32Array(n);
  yield;

  for (let row = 0; row < height; row += 1) {
    for (let col = 0; col < width; col += 1) {
      const u = (col / width) * aspect;
      const v = row / height;
      // Bend the coordinates so no puff keeps a perfect circular edge.
      const wx = u + (fractal(noise, u * 5, v * 5) - 0.5) * 0.1;
      const wy = v + (fractal(noise, u * 5 + 31, v * 5 + 7) - 0.5) * 0.08;
      let inside = -1;
      for (const p of puffs) {
        const dx = wx - p.x;
        const dy = wy - p.y;
        const d = p.r - Math.sqrt(dx * dx + dy * dy);
        if (d > inside) inside = d;
      }
      if (inside < -0.09) continue;
      const lobes =
        domes(noise, wx * 7, wy * 7) * 0.66 +
        domes(noise, wx * 14 + 9, wy * 14 + 4) * 0.26 +
        domes(noise, wx * 29 + 3, wy * 29 + 8) * 0.08;
      const depth = inside + (lobes - 0.6) * 0.1;
      const i = row * width + col;
      // Thin, uneven edges on top; a soft but flatter cut along the base.
      const wisp = 0.028 + 0.05 * noise(u * 7 + 50, v * 7);
      const sides = smoothstep(0, 0.12, u) * smoothstep(0, 0.12, aspect - u);
      const floor = 1 - smoothstep(BASE_LINE - 0.05, BASE_LINE + 0.07, wy + (lobes - 0.5) * 0.06);
      cover[i] = smoothstep(-0.012, wisp, depth) * floor * sides * smoothstep(0, 0.05, v);
      bump[i] = Math.sqrt(Math.max(0, depth * (0.36 - depth))) + lobes * 0.05;
    }
    if (row % ROWS_PER_STEP === ROWS_PER_STEP - 1) yield;
  }

  const masks: CloudMasks = {
    width,
    height,
    body: new Uint8ClampedArray(n),
    litLeft: new Uint8ClampedArray(n),
    litRight: new Uint8ClampedArray(n),
    under: new Uint8ClampedArray(n),
  };
  const at = (col: number, row: number) =>
    bump[
      Math.max(0, Math.min(height - 1, row)) * width + Math.max(0, Math.min(width - 1, col))
    ];

  for (let row = 0; row < height; row += 1) {
    const v = row / height;
    for (let col = 0; col < width; col += 1) {
      const i = row * width + col;
      const alpha = cover[i];
      if (alpha <= 0) continue;
      const nx = (at(col - 3, row) - at(col + 3, row)) * height * 0.13;
      const ny = (at(col, row - 3) - at(col, row + 3)) * height * 0.13;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 0.8);
      const low = smoothstep(0.34, BASE_LINE, v);
      const here = bump[i];
      for (let side = -1; side <= 1; side += 2) {
        // Higher puffs on the way to the sun cast soft shade on this one.
        let shade = 0;
        for (let s = 1; s <= 5; s += 1) {
          const above = at(Math.round(col + side * s * 5), Math.round(row - s * 7));
          shade = Math.max(shade, above - here - s * 0.012);
        }
        const facing = (nx * side * 0.55 - ny * 0.72 + 0.62) * inv;
        const lit =
          smoothstep(-0.35, 1.05, facing) * (1 - 0.62 * low) * (1 - smoothstep(0, 0.16, shade) * 0.5);
        (side < 0 ? masks.litLeft : masks.litRight)[i] = lit * alpha * 255;
      }
      masks.body[i] = alpha * 255;
      masks.under[i] = smoothstep(-0.1, 0.9, ny * inv + low * 0.75) * alpha * 255;
    }
    if (row % ROWS_PER_STEP === ROWS_PER_STEP - 1) yield;
  }
  return masks;
}

export interface CloudTones {
  light: string;
  shade: string;
  /** Colour thrown on the underside, and how strongly (0..1). */
  under: string;
  underStrength: number;
}

const TONE_STOPS: ReadonlyArray<CloudTones & { t: number }> = [
  { t: 0, light: "#ffffff", shade: "#a3b7cc", under: "#ffe9da", underStrength: 0.4 },
  { t: 0.25, light: "#ffffff", shade: "#98b0c6", under: "#eaf2f8", underStrength: 0.1 },
  { t: 0.5, light: "#fffef8", shade: "#9bb2c6", under: "#f4f0dc", underStrength: 0.12 },
  { t: 0.75, light: "#fff1dc", shade: "#b09fab", under: "#ffc48c", underStrength: 0.55 },
  { t: 1, light: "#ffdcd0", shade: "#ba9bb0", under: "#ff9f86", underStrength: 0.75 },
];

export const NIGHT_CLOUD_TONES: CloudTones = {
  light: "#3b546a",
  shade: "#172a3a",
  under: "#22394c",
  underStrength: 0.2,
};

function mixHex(a: string, b: string, k: number): string {
  const x = parseInt(a.slice(1), 16);
  const y = parseInt(b.slice(1), 16);
  const part = (s: number) => {
    const p = (x >> s) & 255;
    return Math.round(p + (((y >> s) & 255) - p) * k);
  };
  return `#${((part(16) << 16) | (part(8) << 8) | part(0)).toString(16).padStart(6, "0")}`;
}

/** Cloud colours for a sun phase: whitish at sunrise, lit from below at sunset. */
export function cloudTones(phase: number, night: boolean): CloudTones {
  if (night) return NIGHT_CLOUD_TONES;
  const t = Math.max(0, Math.min(1, Number.isFinite(phase) ? phase : 0.5));
  const at = Math.max(1, TONE_STOPS.findIndex((s) => s.t >= t));
  const a = TONE_STOPS[at - 1];
  const b = TONE_STOPS[at];
  const k = (t - a.t) / (b.t - a.t);
  return {
    light: mixHex(a.light, b.light, k),
    shade: mixHex(a.shade, b.shade, k),
    under: mixHex(a.under, b.under, k),
    underStrength: a.underStrength + (b.underStrength - a.underStrength) * k,
  };
}

/** Share of light from the left; the sun crosses from left to right. */
export function leftLightShare(phase: number): number {
  return 1 - smoothstep(0.1, 0.9, phase);
}
