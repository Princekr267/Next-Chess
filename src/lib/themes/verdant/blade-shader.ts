import { createRandom } from "../weather/weather-core";

/**
 * Paints one wet leaf, pixel by pixel, from a small height field: a folded
 * midrib, pillowed tissue between curved veins, torn or notched edges, and
 * beads of water. The result is a straight blade; `foliage-runner` bends it.
 *
 * Pure, and written as a generator so a caller can spread the work over frames.
 */

export type BladeKind = "taro" | "banana" | "fern";

export interface BladeSpec {
  seed: number;
  kind: BladeKind;
  /** Pixels from stem to tip, and across the widest part. */
  length: number;
  width: number;
  /** Toward the lantern, in the blade's own axes (+y runs to the tip). */
  light: readonly [number, number];
  /** Toward the sky, same axes. */
  sky: readonly [number, number];
  /** 0..1 strength of the lantern here. */
  glow: number;
  /** 0 = crisp and saturated, 1 = lost in the dusk behind. */
  haze: number;
  /** Overall brightness; blades nearest the viewer are darker. */
  tone: number;
  /** Softening radius in output pixels, for blades out of focus. */
  blur: number;
  beads: number;
}

export interface BladeImage {
  width: number;
  height: number;
  /** Rows above the stem, taken up by the lobes of a taro leaf. */
  stemRow: number;
  colour: Uint8ClampedArray;
  /** Highlights alone, so they can shimmer as the blade turns. */
  gloss: Uint8ClampedArray;
}

/** Share of the length that a taro leaf's lobes reach back past its stem. */
const LOBE = 0.17;
const HAZE = [30, 56, 60] as const;

const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const mix = (a: number, b: number, u: number) => a + (b - a) * u;
const smooth = (a: number, b: number, v: number) => {
  const u = clamp01((v - a) / (b - a));
  return u * u * (3 - 2 * u);
};

/** Half-width of the blade, 0..1, at `t` along it (0 stem, 1 tip). */
export function bladeProfile(kind: BladeKind, t: number): number {
  if (t >= 1) return 0;
  if (kind === "taro") {
    if (t <= -LOBE) return 0;
    // Broad shoulders just past the stem, then a long concave run to the point.
    const back = Math.sqrt(clamp01((t + LOBE) / 0.3));
    const front = Math.pow(clamp01(1 - t), 0.82) * (1 + 0.5 * t * (1 - t));
    return Math.min(1, back * front * 1.12);
  }
  if (t <= 0) return 0;
  if (kind === "banana") {
    return Math.min(1, Math.pow(t, 0.42) * 1.28) * Math.pow(clamp01(1 - Math.pow(t, 3.4)), 0.72);
  }
  return Math.min(1, Math.pow(t / 0.24, 0.7)) * Math.pow(1 - t, 0.72) * 1.08;
}

function valueNoise(rand: () => number): (x: number, y: number) => number {
  const size = 32;
  const grid = Float32Array.from({ length: size * size }, rand);
  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    let fx = x - x0;
    let fy = y - y0;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    const m = size - 1;
    const r0 = (y0 & m) * size;
    const r1 = ((y0 + 1) & m) * size;
    const c0 = x0 & m;
    const c1 = (x0 + 1) & m;
    const top = grid[r0 + c0] + (grid[r0 + c1] - grid[r0 + c0]) * fx;
    const low = grid[r1 + c0] + (grid[r1 + c1] - grid[r1 + c0]) * fx;
    return top + (low - top) * fy;
  };
}

/** Three box passes: close to a Gaussian, on premultiplied colour. */
function soften(data: Float32Array, w: number, h: number, radius: number): void {
  const r = Math.max(1, Math.round(radius));
  const line = new Float32Array(Math.max(w, h) * 4);
  const run = (count: number, start: number, step: number) => {
    const span = r * 2 + 1;
    for (let c = 0; c < 4; c += 1) {
      let sum = 0;
      const at = (i: number) => data[start + Math.max(0, Math.min(count - 1, i)) * step + c];
      for (let i = -r; i <= r; i += 1) sum += at(i);
      for (let i = 0; i < count; i += 1) {
        line[i * 4 + c] = sum / span;
        sum += at(i + r + 1) - at(i - r);
      }
    }
    for (let i = 0; i < count; i += 1) {
      for (let c = 0; c < 4; c += 1) data[start + i * step + c] = line[i * 4 + c];
    }
  };
  for (let pass = 0; pass < 3; pass += 1) {
    for (let y = 0; y < h; y += 1) run(w, y * w * 4, 4);
    for (let x = 0; x < w; x += 1) run(h, x * 4, w * 4);
  }
}

/** Yields after every few rows; the return value is the finished blade. */
export function* shadeBlade(spec: BladeSpec): Generator<void, BladeImage> {
  const { kind, length, width, light, sky, glow, haze, tone, blur } = spec;
  const rand = createRandom(spec.seed);
  const noise = valueNoise(rand);
  const pad = Math.ceil(3 + blur * 3);
  const lobes = kind === "taro" ? LOBE : 0;
  const stemRow = Math.ceil(lobes * length) + pad;
  const w = Math.ceil(width) + pad * 2;
  const h = stemRow + Math.ceil(length) + pad;
  const half = width / 2;
  const colour = new Float32Array(w * h * 4);
  const gloss = new Float32Array(w * h * 4);

  // Lantern and sky directions, tilted toward the viewer.
  const toUnit = (x: number, y: number, z: number): [number, number, number] => {
    const n = Math.hypot(x, y, z) || 1;
    return [x / n, y / n, z / n];
  };
  const [lx, ly, lz] = toUnit(light[0], light[1], 0.62);
  const [ux, uy, uz] = toUnit(sky[0], sky[1], 0.8);
  const [hx, hy, hz] = toUnit(lx, ly, lz + 1);
  const [kx, ky, kz] = toUnit(ux, uy, uz + 1);

  const veinCount = kind === "taro" ? 9 : kind === "banana" ? 30 : 0;
  const lean = kind === "taro" ? 0.34 : 0.13;
  const offset = rand();
  // Wind-torn slits in a banana leaf, always along a vein.
  const tears = kind === "banana"
    ? Array.from({ length: 7 }, () => ({
        side: rand() < 0.5 ? -1 : 1,
        at: 0.16 + rand() * 0.66,
        depth: 0.25 + rand() * 0.6,
        gap: 0.004 + rand() * 0.012,
      }))
    : [];
  const leaflets = 26;

  for (let py = 0; py < h; py += 1) {
    if (py % 6 === 5) yield;
    const t = (py - stemRow + 0.5) / length;
    for (let px = 0; px < w; px += 1) {
      const x = px - w / 2 + 0.5;
      const ax = Math.abs(x);
      const side = x < 0 ? -1 : 1;
      let edge: number; // Distance inside the outline, in px.
      let s: number; // 0 midrib, 1 margin.
      let slopeX = 0;
      let slopeY = 0;
      let vein = 0;
      let thin = 1;

      if (kind === "fern") {
        // Leaflets lean toward the tip and overlap slightly near the stem.
        const pitch = length / leaflets;
        const along = t * length - ax * 0.42 + (ax * ax) / (half * 5.5);
        const row = Math.round(along / pitch - 0.25 * (side > 0 ? 1 : -1));
        const root = (row + 0.25 * (side > 0 ? 1 : -1)) * pitch;
        const jitter = 0.86 + noise(row * 1.7 + (side > 0 ? 9 : 0), 4.5) * 0.28;
        const reach = half * bladeProfile("fern", (root / length) * 0.985) * jitter;
        s = reach > 1 ? ax / reach : 2;
        const across = along - root;
        const blade = pitch * 0.47 * Math.pow(clamp01(s * 7), 0.5) * Math.pow(clamp01(1 - s * s), 0.62);
        const notch = 1 - 0.12 * Math.abs(Math.sin(s * 34));
        const rachis = Math.max(0.6, length * 0.0075 * (1 - t * 0.8)) - ax;
        edge = Math.max(s < 1 && root > 0 && root < length ? blade * notch - Math.abs(across) : -1, t > -0.02 && t < 0.97 ? rachis : -1);
        const q = blade > 0.2 ? across / blade : 0;
        slopeY = -q * 0.55 + Math.sign(q) * 0.16;
        slopeX = side * (s * 0.55 - 0.12);
        vein = Math.exp(-(q * q) * 60) * 0.5 + (rachis > 0 ? 1 : 0);
        thin = 0.6 + 0.4 * clamp01(Math.abs(q));
      } else {
        const ragged = 1 + (noise(t * 13 + 3, side * 2 + 5) - 0.5) * 0.09;
        const reach = half * bladeProfile(kind, t) * ragged;
        if (reach <= 0 && t < 1) {
          if (!(kind === "banana" && t <= 0)) continue;
        }
        s = reach > 0.5 ? ax / reach : 2;
        edge = reach - ax;
        if (kind === "taro" && t < 0) {
          // Notch between the two lobes.
          edge = Math.min(edge, ax - half * 0.5 * Math.pow(-t / LOBE, 0.75));
        }
        // Side veins leave the midrib at an angle and curl toward the tip.
        const run = t - s * lean + s * s * lean * 0.45;
        for (const tear of tears) {
          if (tear.side !== side) continue;
          const open = (s - (1 - tear.depth)) / tear.depth;
          if (open > 0) edge = Math.min(edge, (Math.abs(run - tear.at) - tear.gap * open) * length);
        }
        const phase = run * veinCount + offset + side * 0.22;
        const f = phase - Math.floor(phase);
        const c = f * 2 - 1;
        // Tissue swells between veins; the slope is steepest beside a vein.
        const swell = Math.sign(c) * Math.pow(Math.abs(c), 3) * (1 - s * 0.55) * smooth(0.02, 0.2, s);
        const relief = kind === "taro" ? 0.62 : 0.34;
        slopeY = swell * relief;
        slopeX = -side * swell * relief * 0.5;
        // Folded along the midrib, then rolling over at the margin.
        slopeX += side * (-0.5 * Math.pow(1 - s, 4) + s * s * 0.62 + 0.1);
        // Slow buckle of the whole blade.
        slopeY += Math.sin(t * 9 + side * 1.4 + offset * 6) * 0.13 * s;
        const veinWidth = kind === "taro" ? 0.075 : 0.13;
        const near = Math.min(f, 1 - f);
        vein = Math.exp(-(near * near) / (veinWidth * veinWidth * (1.2 - s * 0.8))) * (1 - s * 0.55) * (kind === "taro" ? 0.72 : 0.42);
        const rib = Math.max(0.8, width * 0.021 * (1 - t * 0.85));
        const ribAt = ax / rib;
        if (ribAt < 2.4 && t > -0.01) {
          vein = Math.max(vein, Math.exp(-ribAt * ribAt * 1.3));
          slopeX += side * (ribAt < 1 ? ribAt * 0.8 : -0.55 * (2.4 - ribAt));
        }
        thin = 1 - vein * 0.7;
      }
      if (edge <= -1) continue;
      const cover = clamp01(edge + 0.5);
      if (cover <= 0) continue;

      const speck = noise(px * 0.34, py * 0.34);
      const patch = noise(px * 0.032 + 7, py * 0.032 + 2);
      slopeX += (noise(px * 0.21 + 3, py * 0.21) - 0.5) * 0.2;
      slopeY += (noise(px * 0.21, py * 0.21 + 8) - 0.5) * 0.2;
      const inv = 1 / Math.sqrt(slopeX * slopeX + slopeY * slopeY + 1);
      const nx = slopeX * inv;
      const ny = slopeY * inv;
      const nz = inv;

      const lamp = Math.max(0, nx * lx + ny * ly + nz * lz) * glow;
      const dome = 0.5 + 0.5 * (nx * ux + ny * uy + nz * uz);
      const through = Math.max(0, 0.42 - (nx * lx + ny * ly) * 0.8) * glow * thin;

      // Leaf pigment: deep blue-green in the shade, olive where it is older.
      const age = clamp01(patch * 1.2 - 0.25 + (s > 0.9 ? (s - 0.9) * 2.4 : 0));
      let r = mix(20, 58, age);
      let g = mix(66, 96, age);
      let b = mix(44, 40, age);
      const mottle = 0.84 + speck * 0.3;
      r = mix(r * mottle, 128, vein * 0.62);
      g = mix(g * mottle, 156, vein * 0.62);
      b = mix(b * mottle, 96, vein * 0.62);
      // A thin dry line at the very edge.
      const rim = kind === "fern" ? 0 : smooth(3.2, 0.4, edge) * 0.55;
      r = mix(r, 96, rim);
      g = mix(g, 84, rim);
      b = mix(b, 46, rim);

      const cool = 0.26 + dome * 0.62;
      r *= cool * 0.78 + lamp * 1.75;
      g *= cool * 0.96 + lamp * 1.26;
      b *= cool * 1.06 + lamp * 0.62;
      r += through * 34;
      g += through * 40;
      b += through * 5;

      const wet = 0.35 + noise(px * 0.05 + 17, py * 0.05) * 0.9;
      const lampShine = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 34) * glow * wet;
      const skyShine = Math.pow(Math.max(0, nx * kx + ny * ky + nz * kz), 16) * 0.42 * wet;

      const i = (py * w + px) * 4;
      const fade = haze * 0.86;
      const a = cover;
      const shine = (lampShine * 0.5 + skyShine * 0.55) * (1 - haze);
      colour[i] = mix(r * tone + 235 * shine * tone, HAZE[0], fade) * a;
      colour[i + 1] = mix(g * tone + 225 * shine * tone, HAZE[1], fade) * a;
      colour[i + 2] = mix(b * tone + 196 * shine * tone, HAZE[2], fade) * a;
      colour[i + 3] = a;
      const glint = clamp01(lampShine * 1.1 + skyShine * 0.4) * (1 - haze) * tone * a;
      gloss[i] = 255 * glint;
      gloss[i + 1] = 236 * glint;
      gloss[i + 2] = 196 * glint;
      gloss[i + 3] = glint;
    }
  }

  // Beads: a dark side toward the light, a bright pool opposite, one hard glint.
  for (let n = 0; n < spec.beads; n += 1) {
    const radius = Math.max(0.9, length * (0.0032 + Math.pow(rand(), 3.2) * 0.017));
    const t = 0.06 + rand() * 0.84;
    const reach = bladeProfile(kind, t) * half;
    const cx = w / 2 + (rand() * 2 - 1) * reach * 0.86;
    const cy = stemRow + t * length;
    const lead = Math.hypot(light[0], light[1]) || 1;
    const dirX = light[0] / lead;
    const dirY = light[1] / lead;
    const box = Math.ceil(radius * 1.7);
    for (let y = -box; y <= box; y += 1) {
      for (let x = -box; x <= box; x += 1) {
        const px = Math.round(cx) + x;
        const py = Math.round(cy) + y;
        if (px < 0 || py < 0 || px >= w || py >= h) continue;
        const i = (py * w + px) * 4;
        const a = colour[i + 3];
        if (a < 0.9) continue;
        const d = Math.hypot(x, y) / radius;
        const facing = (x * dirX + y * dirY) / radius;
        if (d >= 1) {
          const shade = clamp01(1.6 - d) * clamp01(-facing) * 0.5;
          for (let c = 0; c < 3; c += 1) colour[i + c] *= 1 - shade;
          continue;
        }
        const wall = Math.sqrt(1 - d * d);
        const pool = Math.pow(clamp01(0.5 - facing * 0.75), 2) * 0.95;
        const gain = 0.62 + pool * 1.5 - (1 - wall) * 0.28;
        const spot = Math.pow(clamp01(1 - Math.hypot(x / radius - dirX * 0.42, y / radius - dirY * 0.42) * 2.9), 1.4);
        const lit = spot * (120 + 120 * glow) * tone;
        colour[i] = colour[i] * gain + lit;
        colour[i + 1] = colour[i + 1] * gain + lit;
        colour[i + 2] = colour[i + 2] * gain + lit * 0.94;
      }
    }
  }

  if (blur > 0.4) {
    yield;
    soften(colour, w, h, blur / 1.7);
    yield;
    soften(gloss, w, h, blur / 1.7);
  }

  const pack = (src: Float32Array): Uint8ClampedArray => {
    const out = new Uint8ClampedArray(src.length);
    for (let i = 0; i < src.length; i += 4) {
      const a = src[i + 3];
      if (a <= 0.002) continue;
      out[i] = src[i] / a;
      out[i + 1] = src[i + 1] / a;
      out[i + 2] = src[i + 2] / a;
      out[i + 3] = a * 255;
    }
    return out;
  };
  return { width: w, height: h, stemRow, colour: pack(colour), gloss: pack(gloss) };
}
