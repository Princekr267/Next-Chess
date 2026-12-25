/**
 * Seeded, pure geometry for Verdant's leaves and paper lantern.
 * Leaves grow from (0, 0) toward +y in local space, before placement.
 */

export type LeafKind = "taro" | "lance" | "split";
type Point = readonly [number, number];

export interface LeafPlacement {
  x: number;
  y: number;
  rotationDeg: number;
}

export interface LeafOptions {
  kind: LeafKind;
  length: number;
  width: number;
  /** Sideways tip offset, as a fraction of length. */
  bend?: number;
  /** Which half faces the lantern: 1 = local +x, -1 = local -x. */
  litSide?: 1 | -1;
  /** Bakes a transform into the path, so silhouettes can share one element. */
  place?: LeafPlacement;
}

export interface Bead {
  x: number;
  y: number;
  r: number;
}

export interface LeafGeometry {
  outline: string;
  shadeHalf: string;
  litEdge: string;
  veins: string;
  specular: string;
  beads: Bead[];
  tip: Point;
}

/** Half-outline as (distance along the midrib, share of max half-width). */
const PROFILES: Record<LeafKind, readonly Point[]> = {
  taro: [
    [0.02, 0.02], [-0.12, 0.18], [-0.16, 0.44], [-0.03, 0.8], [0.18, 1],
    [0.4, 0.92], [0.62, 0.66], [0.82, 0.32], [1, 0],
  ],
  lance: [
    [0, 0.03], [0.08, 0.32], [0.25, 0.8], [0.45, 1], [0.65, 0.85], [0.84, 0.44], [1, 0],
  ],
  split: [
    [0.01, 0.02], [-0.08, 0.34], [0.03, 0.82], [0.15, 1], [0.21, 0.5], [0.28, 0.98],
    [0.42, 1], [0.46, 0.48], [0.53, 0.88], [0.65, 0.8], [0.68, 0.4], [0.76, 0.58],
    [0.9, 0.26], [1, 0],
  ],
};

function createPrng(seed: string): () => number {
  let state = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    state = Math.imul(state ^ seed.charCodeAt(i), 16777619);
  }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const fmt = (n: number): string => String(Math.round(n * 10) / 10 || 0);
const pt = (p: Point): string => `${fmt(p[0])} ${fmt(p[1])}`;

/** Catmull-Rom spline through `points`, written as cubic segments. */
function spline(points: readonly Point[]): string {
  let d = "";
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    const c1: Point = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2: Point = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += `C${pt(c1)} ${pt(c2)} ${pt(p2)}`;
  }
  return d;
}

export function rotatePoint([x, y]: Point, deg: number): Point {
  const a = (deg * Math.PI) / 180;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

export function generateLeaf(seed: string, options: LeafOptions): LeafGeometry {
  const { kind, length, width, bend = 0.12, litSide = 1, place } = options;
  const rand = createPrng(`${seed}:${kind}`);
  const half = width / 2;

  const toWorld = (p: Point): Point => {
    if (!place) return p;
    const r = rotatePoint(p, place.rotationDeg);
    return [r[0] + place.x, r[1] + place.y];
  };
  const mid = (t: number): Point => [bend * length * t * Math.abs(t), t * length];
  const at = (along: number, share: number, side: 1 | -1): Point => {
    const m = mid(along);
    const slope = 2 * bend * Math.abs(along);
    const norm = Math.sqrt(1 + slope * slope);
    const w = share * half * side;
    return toWorld([m[0] + w / norm, m[1] - (w * slope) / norm]);
  };

  const profile = PROFILES[kind];
  const side = (s: 1 | -1): Point[] =>
    profile.map(([along, share], i) => {
      const inner = i > 0 && i < profile.length - 1;
      const wobble = inner ? 0.93 + rand() * 0.14 : 1;
      return at(along + (inner ? (rand() - 0.5) * 0.02 : 0), share * wobble, s);
    });
  const lit = side(litSide);
  const dark = side(litSide === 1 ? -1 : 1);
  const spine = [0, 0.25, 0.5, 0.75, 1].map((t) => toWorld(mid(t)));

  const widthAt = (along: number): number => {
    for (let i = 1; i < profile.length; i += 1) {
      const [a0, w0] = profile[i - 1];
      const [a1, w1] = profile[i];
      if (a0 <= along && along <= a1) return w0 + ((w1 - w0) * (along - a0)) / (a1 - a0 || 1);
    }
    return 0;
  };

  let veins = `M${pt(spine[0])}${spline(spine)}`;
  for (let t = 0.08; t < 0.84; t += 0.115) {
    const start = t + (rand() - 0.5) * 0.03;
    for (const s of [1, -1] as const) {
      const end = Math.min(0.97, start + 0.15);
      const reach = widthAt(end) * 0.86;
      veins += `M${pt(toWorld(mid(start)))}Q${pt(at(start + 0.03, reach * 0.55, s))} ${pt(at(end, reach, s))}`;
    }
  }

  // Wet sheen: two thin lenses following the lit half.
  let specular = "";
  for (const [t0, t1, share] of [[0.16, 0.5, 0.5], [0.52, 0.72, 0.36]] as const) {
    const m = (t0 + t1) / 2;
    specular += `M${pt(at(t0, share, litSide))}Q${pt(at(m, share + 0.2, litSide))} ${pt(at(t1, share * 0.7, litSide))}Q${pt(at(m, share + 0.05, litSide))} ${pt(at(t0, share, litSide))}Z`;
  }

  const beads = Array.from({ length: 4 }, (): Bead => {
    const along = 0.2 + rand() * 0.6;
    const p = at(along, widthAt(along) * (0.2 + rand() * 0.55), rand() > 0.35 ? litSide : (-litSide as 1 | -1));
    return { x: p[0], y: p[1], r: length * (0.009 + rand() * 0.011) };
  });

  return {
    outline: `M${pt(lit[0])}${spline(lit)}L${pt(dark[dark.length - 1])}${spline([...dark].reverse())}Z`,
    shadeHalf: `M${pt(dark[0])}${spline(dark)}${spline([...spine].reverse())}Z`,
    litEdge: `M${pt(lit[0])}${spline(lit)}`,
    veins,
    specular,
    beads,
    tip: toWorld(mid(1)),
  };
}

/* ── Paper lantern ───────────────────────────────────────────────────────── */

export const LANTERN = { rx: 60, ry: 84, cut: 70 } as const;

export function lanternHalfWidth(y: number): number {
  const q = Math.min(1, Math.abs(y) / LANTERN.ry);
  return LANTERN.rx * Math.pow(1 - Math.pow(q, 2.15), 1 / 2.15);
}

export interface LanternGeometry {
  body: string;
  ribs: string;
  hoops: string;
  /** Every other paper panel, tinted to show separate sheets. */
  panels: string;
  fibres: string;
  /** Painted leaf sprig on the front of the paper. */
  sprig: string;
  sprigStem: string;
}

/** Ribs and hoops are projected from a turned barrel, so spacing tightens at the rim. */
export function generateLantern(seed: string, ribCount = 9, hoopCount = 7): LanternGeometry {
  const rand = createPrng(seed);
  const { cut } = LANTERN;
  const ys = Array.from({ length: 13 }, (_, i) => -cut + (i * 2 * cut) / 12);
  const meridian = (theta: number): Point[] =>
    ys.map((y) => [lanternHalfWidth(y) * Math.sin(theta), y]);
  const angle = (i: number) => -Math.PI / 2 + (Math.PI * i) / (ribCount - 1);

  const left = meridian(-Math.PI / 2);
  const right = meridian(Math.PI / 2);
  const between = (a: Point[], b: Point[]) =>
    `M${pt(a[0])}${spline(a)}L${pt(b[b.length - 1])}${spline([...b].reverse())}Z`;

  let ribs = "";
  let panels = "";
  for (let i = 0; i < ribCount; i += 1) {
    const m = meridian(angle(i));
    ribs += `M${pt(m[0])}${spline(m)}`;
    if (i % 2 === 0 && i < ribCount - 1) panels += between(m, meridian(angle(i + 1)));
  }

  let hoops = "";
  for (let i = 1; i <= hoopCount; i += 1) {
    const y = -cut + (i * 2 * cut) / (hoopCount + 1);
    const w = lanternHalfWidth(y);
    hoops += `M${fmt(-w)} ${fmt(y)}Q0 ${fmt(y + 7)} ${fmt(w)} ${fmt(y)}`;
  }

  let fibres = "";
  for (let i = 0; i < 70; i += 1) {
    const y = (rand() * 2 - 1) * (cut - 4);
    const x = (rand() * 2 - 1) * lanternHalfWidth(y) * 0.92;
    const a = rand() * Math.PI;
    const len = 3 + rand() * 8;
    fibres += `M${fmt(x)} ${fmt(y)}q${fmt(Math.cos(a) * len * 0.5 + rand() * 2)} ${fmt(Math.sin(a) * len * 0.5)} ${fmt(Math.cos(a) * len)} ${fmt(Math.sin(a) * len)}`;
  }

  // A sprig climbing the paper, leaves alternating along a curved stem.
  const stem: Point[] = [[-20, 46], [-9, 22], [-4, -4], [6, -30], [20, -50]];
  const sprig = stem
    .slice(1)
    .flatMap(([x, y], i) =>
      ([-1, 1] as const).map((s) =>
        generateLeaf(`${seed}-sprig-${i}-${s}`, {
          kind: "lance",
          length: 25 - i * 2.4,
          width: 8.5,
          bend: s * 0.14,
          place: { x, y: y + (s === 1 ? 5 : -2), rotationDeg: s === 1 ? -122 - i * 6 : 128 + i * 9 },
        }).outline,
      ),
    )
    .join("");

  return {
    body: between(left, right),
    ribs,
    hoops,
    panels,
    fibres,
    sprig,
    sprigStem: `M${pt(stem[0])}${spline(stem)}`,
  };
}
