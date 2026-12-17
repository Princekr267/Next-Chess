export interface FrondOptions {
  /** Number of paired palm blades along each side of the stem (4..14, default 9). */
  leaflets?: number;
  /** Stem span in viewBox units (40..240, default 150). */
  length?: number;
  /** Vertical arc droop at tip (10..110, default 52). */
  droop?: number;
  /** Base leaflet blade width multiplier (0.5..1.8, default 1). */
  width?: number;
}

function hashSeed(seed: string | number): number {
  const input = String(seed);
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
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

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function fmt(n: number): string {
  const safe = Number.isFinite(n) ? n : 0;
  const rounded = Math.round(safe * 100) / 100;
  return Object.is(rounded, -0) ? "0" : rounded.toFixed(2).replace(/\.?0+$/, "");
}

/**
 * Generates a deterministic arched palm frond silhouette anchored at (0, 0)
 * using quadratic leaflet blades for top-corner cast shadows.
 */
export function frond(
  seed: string | number,
  options: FrondOptions = {},
): string {
  const leaflets = Math.round(clamp(options.leaflets ?? 9, 4, 14));
  const length = clamp(options.length ?? 150, 40, 240);
  const droop = clamp(options.droop ?? 52, 10, 110);
  const widthScale = clamp(options.width ?? 1, 0.5, 1.8);
  const rand = createPrng(`${seed}:${leaflets}:${length}:${droop}`);

  const segments: string[] = [];

  for (let i = 0; i < leaflets; i += 1) {
    const t = (i + 0.5) / leaflets;
    const stemX = t * length;
    const stemY = t * t * droop * 0.85;
    const bladeLen =
      (16 + Math.sin(t * Math.PI) * 38 * widthScale) * (0.88 + rand() * 0.24);
    const sweep = (14 + t * 24) * (0.9 + rand() * 0.2);
    const thickness = (3.5 + Math.sin(t * Math.PI) * 4.5) * widthScale;

    for (const side of [-1, 1] as const) {
      const tipX = stemX + sweep * (0.65 + t * 0.45);
      const tipY = stemY + side * bladeLen;
      const ctrl1X = stemX + sweep * 0.45 + thickness;
      const ctrl1Y = stemY + side * bladeLen * 0.45;
      const ctrl2X = stemX + sweep * 0.3 - thickness * 0.6;
      const ctrl2Y = stemY + side * bladeLen * 0.55;

      segments.push(
        `M${fmt(stemX)},${fmt(stemY)} Q${fmt(ctrl1X)},${fmt(ctrl1Y)} ${fmt(tipX)},${fmt(tipY)} Q${fmt(ctrl2X)},${fmt(ctrl2Y)} ${fmt(stemX + 3)},${fmt(stemY + 0.8)} Z`,
      );
    }
  }

  return segments.join(" ");
}
