export type FrostCornerId = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export interface FrostTaperedCrack {
  /** Closed razor-tapered needle polygon (`M ... L ... Z`), tapering smoothly to 0 px at tip. */
  polygonD: string;
  /** Direction vector for corner-to-tip opacity gradient fade (`0..100` percentage). */
  x1Pct: number;
  y1Pct: number;
  x2Pct: number;
  y2Pct: number;
  peakOpacity: number;
  /** Soft asymmetrical subsurface delamination / milky weakened ice pocket alongside bend. */
  shearPocketD?: string;
  shearOpacity: number;
}

export interface FrostEdgeCrust {
  d: string;
  opacity: number;
}

export interface FrostMicroParticle {
  cx: number;
  cy: number;
  r: number;
  opacity: number;
}

export interface FrostCornerScene {
  id: FrostCornerId;
  width: number;
  height: number;
  crusts: FrostEdgeCrust[];
  cracks: FrostTaperedCrack[];
  particles: FrostMicroParticle[];
}

function hashSeed(seed: string | number): number {
  const input = String(seed);
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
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

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function toPoly(pts: Array<[number, number]>): string {
  return `${pts.map(([x, y], i) => `${i === 0 ? "M" : "L"}${r1(x)},${r1(y)}`).join(" ")} Z`;
}

/**
 * Generates an asymmetrical, fine-toothed frost rime edge inside a `w x h` corner box.
 * Always anchored in top-left local coords `(0,0)`; right/bottom corners mirror cleanly
 * inside distinct coordinate seeds so no two corners are symmetrical.
 */
function buildLocalEdgeCrust(
  rand: () => number,
  axis: "x" | "y",
  span: number,
  depth: number,
  jag: number,
): string {
  const steps = 28;
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const falloff = Math.pow(1 - t, 1.35);
    const tooth = (rand() - 0.3) * jag + (rand() < 0.25 ? rand() * jag * 0.9 : 0);
    const d = Math.max(0.4, (depth + tooth) * falloff);
    const p = t * span;
    pts.push(axis === "x" ? [p, d] : [d, p]);
  }
  pts.push(axis === "x" ? [span, 0] : [0, span]);
  pts.push([0, 0]);
  return toPoly(pts);
}

/**
 * Converts a spine polyline into a razor-tapered crystalline needle polygon
 * (`baseWidth` px wide at base -> `0 px` microscopic needle tip) plus an asymmetric
 * milky subsurface shear delamination plane along the primary bend.
 */
function buildTaperedCrack(
  rand: () => number,
  originX: number,
  originY: number,
  angleRad: number,
  lengthPx: number,
  baseHalfWidth: number,
  peakOpacity: number,
  boxW: number,
  boxH: number,
  withShearPocket: boolean,
): {
  primary: FrostTaperedCrack;
  twigs: FrostTaperedCrack[];
  sparkles: FrostMicroParticle[];
} {
  const segments = 11;
  const segLen = lengthPx / segments;
  const curveBias = (rand() < 0.5 ? -1 : 1) * (0.04 + rand() * 0.055);

  let x = originX;
  let y = originY;
  let angle = angleRad;
  const spine: Array<[number, number]> = [[x, y]];
  const angles: number[] = [angle];

  for (let i = 0; i < segments; i += 1) {
    angle += curveBias + (rand() - 0.5) * 0.32;
    const step = segLen * (0.72 + rand() * 0.54);
    x += Math.cos(angle) * step;
    y += Math.sin(angle) * step;
    spine.push([x, y]);
    angles.push(angle);
  }

  const leftEdge: Array<[number, number]> = [];
  const rightEdge: Array<[number, number]> = [];

  for (let i = 0; i < spine.length; i += 1) {
    const t = i / (spine.length - 1);
    const halfW = baseHalfWidth * Math.pow(1 - t, 1.45);
    const a = angles[i];
    const nx = -Math.sin(a);
    const ny = Math.cos(a);
    leftEdge.push([spine[i][0] + nx * halfW, spine[i][1] + ny * halfW]);
    rightEdge.unshift([spine[i][0] - nx * halfW, spine[i][1] - ny * halfW]);
  }

  // Subsurface milky weakened-ice shear pocket hugging ONE flank of bends (3D internal ice depth)
  let shearPocketD: string | undefined;
  if (withShearPocket && spine.length >= 7) {
    const flankPts: Array<[number, number]> = [];
    const backPts: Array<[number, number]> = [];
    const shearSide = rand() < 0.5 ? 1 : -1;
    for (let i = 1; i <= 6; i += 1) {
      const localT = (i - 1) / 5;
      const spread = (8 + rand() * 10) * Math.sin(localT * Math.PI);
      const a = angles[i];
      flankPts.push(spine[i]);
      backPts.unshift([
        spine[i][0] + Math.cos(a + shearSide * 1.42) * spread,
        spine[i][1] + Math.sin(a + shearSide * 1.42) * spread,
      ]);
    }
    shearPocketD = toPoly([...flankPts, ...backPts]);
  }

  const endPt = spine[spine.length - 1];
  const primary: FrostTaperedCrack = {
    polygonD: toPoly([...leftEdge, ...rightEdge]),
    x1Pct: r1((originX / boxW) * 100),
    y1Pct: r1((originY / boxH) * 100),
    x2Pct: r1((endPt[0] / boxW) * 100),
    y2Pct: r1((endPt[1] / boxH) * 100),
    peakOpacity,
    shearPocketD,
    shearOpacity: withShearPocket ? 0.14 : 0,
  };

  // Delicate secondary hairline offshoots + micro particles along weakened zone
  const twigs: FrostTaperedCrack[] = [];
  const sparkles: FrostMicroParticle[] = [];

  for (let idx = 2; idx <= 6; idx += 2) {
    if (rand() < 0.28) continue;
    const base = spine[idx];
    const side = rand() < 0.5 ? -1 : 1;
    const ta = angles[idx] + side * (0.36 + rand() * 0.42);
    const tLen = lengthPx * (0.18 + rand() * 0.18);
    const tSegs = 4;
    let tx = base[0];
    let ty = base[1];
    let curA = ta;
    const tSpine: Array<[number, number]> = [[tx, ty]];
    const tAngles: number[] = [curA];
    for (let s = 0; s < tSegs; s += 1) {
      curA += (rand() - 0.5) * 0.24;
      tx += Math.cos(curA) * (tLen / tSegs);
      ty += Math.sin(curA) * (tLen / tSegs);
      tSpine.push([tx, ty]);
      tAngles.push(curA);
    }
    const tl: Array<[number, number]> = [];
    const tr: Array<[number, number]> = [];
    for (let s = 0; s < tSpine.length; s += 1) {
      const hw = Math.max(0.05, baseHalfWidth * 0.55 * Math.pow(1 - s / (tSpine.length - 1), 1.5));
      const nx = -Math.sin(tAngles[s]);
      const ny = Math.cos(tAngles[s]);
      tl.push([tSpine[s][0] + nx * hw, tSpine[s][1] + ny * hw]);
      tr.unshift([tSpine[s][0] - nx * hw, tSpine[s][1] - ny * hw]);
    }
    const tEnd = tSpine[tSpine.length - 1];
    twigs.push({
      polygonD: toPoly([...tl, ...tr]),
      x1Pct: r1((base[0] / boxW) * 100),
      y1Pct: r1((base[1] / boxH) * 100),
      x2Pct: r1((tEnd[0] / boxW) * 100),
      y2Pct: r1((tEnd[1] / boxH) * 100),
      peakOpacity: r1(peakOpacity * 0.65),
      shearOpacity: 0,
    });

    if (rand() < 0.7) {
      sparkles.push({
        cx: r1(base[0] + (rand() - 0.5) * 14),
        cy: r1(base[1] + (rand() - 0.5) * 14),
        r: r1(0.45 + rand() * 0.7),
        opacity: r1(0.14 + rand() * 0.2),
      });
    }
  }

  return { primary, twigs, sparkles };
}

/**
 * Generates four compact, asymmetric pixel-exact corner frost + cracked-ice SVGs
 * anchored cleanly in viewport corners with generous padding so crack tips feather smoothly.
 */
export function generateCornerFrostScenes(
  seed: string | number = "next-chess-corner-frost-v3",
): Record<FrostCornerId, FrostCornerScene> {
  const specs: Array<{
    id: FrostCornerId;
    width: number;
    height: number;
    xCrust: number;
    yCrust: number;
    cracks: Array<[number, number, number, number, number, number, boolean]>;
  }> = [
    {
      id: "topLeft",
      width: 440,
      height: 320,
      xCrust: 320,
      yCrust: 210,
      cracks: [
        [14, 0, 0.68, 285, 0.92, 0.58, true],
        [0, 38, 0.34, 210, 0.72, 0.46, false],
        [118, 0, 0.96, 155, 0.6, 0.4, false],
        [0, 118, 0.22, 138, 0.52, 0.34, false],
        [215, 0, 1.12, 92, 0.42, 0.28, false],
      ],
    },
    {
      id: "topRight",
      width: 380,
      height: 280,
      xCrust: 260,
      yCrust: 175,
      cracks: [
        [20, 0, 0.78, 235, 0.82, 0.54, true],
        [0, 32, 0.38, 170, 0.62, 0.42, false],
        [138, 0, 1.04, 115, 0.5, 0.34, false],
        [0, 98, 0.26, 108, 0.42, 0.28, false],
      ],
    },
    {
      id: "bottomLeft",
      width: 380,
      height: 270,
      xCrust: 255,
      yCrust: 170,
      cracks: [
        [22, 0, 0.72, 225, 0.78, 0.5, true],
        [0, 30, 0.35, 165, 0.58, 0.38, false],
        [128, 0, 0.98, 110, 0.46, 0.3, false],
        [0, 102, 0.2, 96, 0.4, 0.26, false],
      ],
    },
    {
      id: "bottomRight",
      width: 460,
      height: 330,
      xCrust: 345,
      yCrust: 225,
      cracks: [
        [18, 0, 0.66, 295, 0.96, 0.6, true],
        [0, 42, 0.32, 215, 0.72, 0.48, true],
        [112, 0, 0.96, 160, 0.6, 0.4, false],
        [0, 128, 0.18, 138, 0.5, 0.32, false],
        [224, 0, 1.14, 96, 0.42, 0.28, false],
      ],
    },
  ];

  const out = {} as Record<FrostCornerId, FrostCornerScene>;

  for (const spec of specs) {
    const rand = createPrng(`${seed}:${spec.id}`);
    const crusts: FrostEdgeCrust[] = [
      { d: buildLocalEdgeCrust(rand, "x", spec.xCrust, 7.5, 6), opacity: 0.14 },
      { d: buildLocalEdgeCrust(rand, "x", spec.xCrust * 0.72, 4, 4.5), opacity: 0.22 },
      { d: buildLocalEdgeCrust(rand, "y", spec.yCrust, 6.5, 5.5), opacity: 0.12 },
    ];

    const cracks: FrostTaperedCrack[] = [];
    const particles: FrostMicroParticle[] = [];

    for (const [ox, oy, ang, len, hw, op, shear] of spec.cracks) {
      const res = buildTaperedCrack(
        rand,
        ox,
        oy,
        ang,
        len,
        hw,
        op,
        spec.width,
        spec.height,
        shear,
      );
      cracks.push(res.primary, ...res.twigs);
      particles.push(...res.sparkles);
    }

    out[spec.id] = {
      id: spec.id,
      width: spec.width,
      height: spec.height,
      crusts,
      cracks,
      particles,
    };
  }

  return out;
}
