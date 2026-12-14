export interface CrystalOptions {
  /** Number of radial arms (default 6 for hexagonal 60-degree crystal symmetry). */
  arms?: number;
  /** Branching detail level (1..3, default 2). */
  depth?: number;
}

export interface CrystalPoint {
  x: number;
  y: number;
}

function hashSeed(seed: string | number): number {
  const input = String(seed);
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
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

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function fmt(n: number): string {
  const rounded = Math.round(n * 1000) / 1000;
  return Object.is(rounded, -0) ? "0" : rounded.toFixed(3).replace(/\.?0+$/, "");
}

function polarToCartesian(r: number, thetaRad: number): CrystalPoint {
  return {
    x: r * Math.cos(thetaRad),
    y: r * Math.sin(thetaRad),
  };
}

/**
 * Generates deterministic SVG path data for an ice crystal centered at (0, 0)
 * in a -50..50 coordinate space by constructing one half-sector, mirroring it
 * across the arm axis, and rotating cleanly across all `arms` (default 6 -> 60 deg).
 */
export function crystal(
  seed: string | number,
  options: CrystalOptions = {},
): string {
  const arms = clampInt(options.arms ?? 6, 3, 12);
  const depth = clampInt(options.depth ?? 2, 1, 3);
  const rand = createPrng(`${seed}:${arms}:${depth}`);

  const sectorAngle = (2 * Math.PI) / arms;
  const halfSector = sectorAngle / 2;

  const rValley = 10 + rand() * 5; // 10..15 inner notch at +/- halfSector
  const rTip = 41 + rand() * 4; // 41..45 outer arm tip along theta = 0

  // Positive-angle points from theta = +halfSector inward to theta = 0 (strictly monotonic radius)
  const rightHalf: Array<{ r: number; theta: number }> = [];
  rightHalf.push({ r: rValley, theta: halfSector });

  for (let d = 1; d <= depth; d++) {
    const t = d / (depth + 1);
    const stemR = rValley + (rTip - rValley) * (t * 0.78);
    const stemAngle = halfSector * (0.16 + rand() * 0.14);
    const spurR = Math.min(rTip - 3, stemR + 4 + rand() * 6);
    const spurAngle = halfSector * (0.45 + rand() * 0.36);

    rightHalf.push({ r: stemR, theta: stemAngle });
    rightHalf.push({ r: spurR, theta: spurAngle });
    rightHalf.push({
      r: Math.min(rTip - 1.5, stemR + 3.2),
      theta: stemAngle * 0.65,
    });
  }

  // Mirror right half around theta = 0 to produce one full symmetrical sector
  // Ordered clockwise from -halfSector -> 0 (tip) -> +halfSector (excluding repeated +halfSector corner)
  const mirroredSector: Array<{ r: number; theta: number }> = [];
  for (let i = 0; i < rightHalf.length; i++) {
    const pt = rightHalf[i];
    mirroredSector.push({ r: pt.r, theta: -pt.theta });
  }
  mirroredSector.push({ r: rTip, theta: 0 });
  for (let i = rightHalf.length - 1; i >= 1; i--) {
    mirroredSector.push(rightHalf[i]);
  }

  // Rotate sector across all `arms` copies
  const outerPoints: CrystalPoint[] = [];
  for (let k = 0; k < arms; k++) {
    const rot = k * sectorAngle;
    for (const pt of mirroredSector) {
      outerPoints.push(polarToCartesian(pt.r, pt.theta + rot));
    }
  }

  const segments: string[] = [];
  segments.push(
    outerPoints
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${fmt(p.x)} ${fmt(p.y)}`)
      .join(" ") + " Z",
  );

  // Inner 6-fold facet prism ring
  const innerFacetR = rValley * (0.55 + rand() * 0.18);
  const innerPoints: CrystalPoint[] = [];
  for (let k = 0; k < arms; k++) {
    const rot = k * sectorAngle;
    innerPoints.push(polarToCartesian(innerFacetR, rot));
  }
  segments.push(
    innerPoints
      .map((p, idx) => `${idx === 0 ? "M" : "L"} ${fmt(p.x)} ${fmt(p.y)}`)
      .join(" ") + " Z",
  );

  // Spine ribs from core prism to each arm tip (preserves exact rotational symmetry)
  for (let k = 0; k < arms; k++) {
    const rot = k * sectorAngle;
    const tip = polarToCartesian(rTip * 0.88, rot);
    const base = polarToCartesian(innerFacetR * 0.35, rot);
    segments.push(`M ${fmt(base.x)} ${fmt(base.y)} L ${fmt(tip.x)} ${fmt(tip.y)}`);
  }

  return segments.join(" ");
}

/**
 * Extracts all numeric vertex coordinates from M/L path commands in a crystal() path string.
 */
export function extractCrystalVertices(pathData: string): CrystalPoint[] {
  const points: CrystalPoint[] = [];
  const regex = /[ML]\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(pathData)) !== null) {
    points.push({ x: Number(match[1]), y: Number(match[2]) });
  }
  return points;
}
