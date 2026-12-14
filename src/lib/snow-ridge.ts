export interface SnowRidgeOptions {
  /** Horizontal tile repeat period in px (default 640 so >= 600 px has no repeat). */
  periodPx?: number;
  /** Minimum snow depth in px (default 2). */
  minH?: number;
  /** Maximum snow depth in px (default 9). */
  maxH?: number;
  /** Number of horizontal samples across one period (default 64). */
  segments?: number;
}

function hashSeed(seed: string | number): number {
  const input = String(seed);
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function createPrng(seed: string | number): () => number {
  let state = hashSeed(seed) || 1;
  return () => {
    state |= 0;
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fmt(n: number): string {
  const rounded = Math.round(n * 100) / 100;
  return Object.is(rounded, -0) ? "0" : rounded.toFixed(2).replace(/\.?0+$/, "");
}

/**
 * Computes periodic, multi-octave irregular ridge heights sampled at x = 0..periodPx
 * where heights[0] === heights[last] so tiled repeats wrap without any seam.
 */
export function sampleSnowRidgeHeights(
  seed: string | number,
  options: SnowRidgeOptions = {},
): number[] {
  const periodPx =
    Number.isFinite(options.periodPx) && (options.periodPx ?? 0) > 0
      ? Number(options.periodPx)
      : 640;
  const rawMin = Number.isFinite(options.minH) ? Number(options.minH) : 2;
  const rawMax = Number.isFinite(options.maxH) ? Number(options.maxH) : 9;
  const minH = Math.min(rawMin, rawMax);
  const maxH = Math.max(rawMin, rawMax);
  const segments = Math.min(
    128,
    Math.max(16, Math.round(Number.isFinite(options.segments) ? Number(options.segments) : 64)),
  );

  const rand = createPrng(`${seed}:${periodPx}:${minH}:${maxH}:${segments}`);
  // Harmonic integer frequencies guarantee f(0) === f(2*PI) -> seamless horizontal wrap
  const harmonics = [1, 2, 3, 5, 7, 11].map((freq, idx) => ({
    freq,
    amp: (1 / Math.pow(idx + 1, 0.72)) * (0.75 + rand() * 0.5),
    phase: rand() * Math.PI * 2,
  }));

  const rawValues: number[] = [];
  for (let i = 0; i <= segments; i++) {
    // Wrap endpoint t=1 -> exact same phase as t=0 so start & end heights match identically
    const t = i === segments ? 0 : i / segments;
    const angle = t * Math.PI * 2;
    let sum = 0;
    for (const h of harmonics) {
      sum += h.amp * Math.sin(angle * h.freq + h.phase);
    }
    rawValues.push(sum);
  }

  let vMin = Infinity;
  let vMax = -Infinity;
  for (const v of rawValues) {
    if (v < vMin) vMin = v;
    if (v > vMax) vMax = v;
  }
  const span = vMax - vMin || 1;

  return rawValues.map((v) => {
    const norm = (v - vMin) / span; // 0..1
    // Softly pillowy snow mound bias while staying inside [minH, maxH]
    const shaped = Math.pow(norm, 0.85);
    return minH + shaped * (maxH - minH);
  });
}

/**
 * Generates deterministic, tileable SVG path data for an irregular snow ridge
 * inside a `0 0 {periodPx} {maxH + 3}` coordinate box (bottom edge flat along baseY = maxH + 3).
 * Start and end heights are equal so `repeat-x` tiles seamlessly across >= 600 px.
 */
export function snowRidge(
  seed: string | number,
  options: SnowRidgeOptions = {},
): string {
  const periodPx =
    Number.isFinite(options.periodPx) && (options.periodPx ?? 0) > 0
      ? Number(options.periodPx)
      : 640;
  const rawMin = Number.isFinite(options.minH) ? Number(options.minH) : 2;
  const rawMax = Number.isFinite(options.maxH) ? Number(options.maxH) : 9;
  const maxH = Math.max(rawMin, rawMax);
  const heights = sampleSnowRidgeHeights(seed, options);
  const segments = heights.length - 1;
  const baseY = maxH + 3;

  const commands: string[] = [];
  for (let i = 0; i <= segments; i++) {
    const x = (i / segments) * periodPx;
    const y = baseY - heights[i];
    commands.push(`${i === 0 ? "M" : "L"} ${fmt(x)} ${fmt(y)}`);
  }
  commands.push(`L ${fmt(periodPx)} ${fmt(baseY)} L 0 ${fmt(baseY)} Z`);
  return commands.join(" ");
}
