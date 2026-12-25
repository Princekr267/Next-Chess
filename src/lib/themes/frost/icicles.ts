import { createRandom } from "../weather/weather-core";

export interface Icicle {
  x: number;
  length: number;
  /** Closed outline of the ice. */
  body: string;
  /** Bright streak down the lit side. */
  shine: string;
}

export interface IcicleFringe {
  icicles: Icicle[];
  /** Lumpy snow the ice hangs from. */
  ledge: string;
  /** Underside of the ledge, for its shadow line. */
  lip: string;
}

const n = (v: number) => v.toFixed(1);

/** Smooth curve through points (Catmull-Rom as cubic segments). */
function curve(points: readonly (readonly [number, number])[]): string {
  let d = "";
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[Math.max(0, i - 1)];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    d +=
      `C${n(p1[0] + (p2[0] - p0[0]) / 6)} ${n(p1[1] + (p2[1] - p0[1]) / 6)} ` +
      `${n(p2[0] - (p3[0] - p1[0]) / 6)} ${n(p2[1] - (p3[1] - p1[1]) / 6)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return d;
}

const LEVELS = 9;

/**
 * One icicle. Real ones flare where they join the ledge, thin quickly, then run
 * long and slim with faint growth rings, a slight lean and a rounded tip.
 */
function icicle(x: number, top: number, width: number, length: number, rand: () => number): Icicle {
  const phase = rand() * 6.28;
  const lean = (rand() - 0.5) * length * 0.05;
  const half = (t: number) => {
    const taper = 0.78 * Math.pow(1 - t, 0.82) + 0.05;
    const flare = 0.9 * Math.exp(-t * 14);
    const rings = 1 + 0.09 * Math.sin(t * (9 + length * 0.12) + phase);
    return (width / 2) * (taper * rings + flare);
  };
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  const shine: [number, number][] = [];
  for (let i = 0; i <= LEVELS; i += 1) {
    const t = (i / LEVELS) ** 1.15;
    const cx = x + lean * t * t;
    const y = top + t * length;
    left.push([cx - half(t), y]);
    right.push([cx + half(t), y]);
    if (t > 0.08 && t < 0.9) shine.push([cx - half(t) * 0.36, y]);
  }
  const [tipL, tipR] = [left[LEVELS], right[LEVELS]];
  const tipX = (tipL[0] + tipR[0]) / 2;
  return {
    x,
    length,
    body:
      `M${n(left[0][0])} ${n(left[0][1])}${curve(left)}` +
      `Q${n(tipX)} ${n(tipL[1] + 3)} ${n(tipR[0])} ${n(tipR[1])}${curve([...right].reverse())}Z`,
    shine: `M${n(shine[0][0])} ${n(shine[0][1])}${curve(shine)}`,
  };
}

/**
 * A row of icicles that grow in clusters, as they do along a real eave.
 * `calm` marks a stretch (centre, half-width) kept short, for text or a nav.
 */
export function createIcicleFringe(options: {
  width: number;
  seed: number;
  ledge: number;
  maxLength: number;
  calm?: readonly [number, number];
  /** Height of snow heaped above the ledge; 0 for a flat top at the screen edge. */
  crown?: number;
}): IcicleFringe {
  const { width, seed, ledge, maxLength, calm, crown = 0 } = options;
  const rand = createRandom(seed);
  const wave = [rand() * 6.28, rand() * 6.28];
  const icicles: Icicle[] = [];
  const scale = Math.max(0.45, maxLength / 100);

  const inset = crown > 0 ? 22 : 6;
  let x = inset + rand() * 20;
  while (x < width - inset) {
    const cluster =
      0.5 +
      0.32 * Math.sin((x / (150 * scale)) + wave[0]) +
      0.18 * Math.sin((x / (61 * scale)) + wave[1]);
    let size = Math.max(0.1, cluster) ** 1.7 * (0.55 + rand() * 0.6);
    if (calm && Math.abs(x - calm[0]) < calm[1]) size *= 0.3;
    const length = Math.min(maxLength, 8 * scale + size * maxLength);
    const thick = (4.5 + Math.sqrt(length) * 1.15) * (0.8 + rand() * 0.4);
    icicles.push(icicle(x, ledge * 0.55, thick, length, rand));
    x += thick * (0.75 + rand() * 0.7) + (rand() < 0.3 ? rand() * 54 * scale : rand() * 9 * scale);
  }

  const lipPoints: [number, number][] = [];
  const steps = Math.max(8, Math.round(width / (44 * scale)));
  for (let i = 0; i <= steps; i += 1) {
    // A heap of snow thins out to nothing at both ends; a screen-wide eave doesn't.
    const end = crown > 0 && (i === 0 || i === steps);
    lipPoints.push([(i / steps) * width, end ? 0 : ledge * (0.62 + rand() * 0.38)]);
  }
  const lip = `M${n(lipPoints[0][0])} ${n(lipPoints[0][1])}${curve(lipPoints)}`;
  const heap: [number, number][] = [];
  for (let i = steps; i >= 0; i -= 1) {
    const edge = Math.min(1, Math.min(i, steps - i) / 1.5);
    heap.push([(i / steps) * width, -crown * edge * (0.45 + rand() * 0.55)]);
  }
  const top = crown > 0 ? `L${n(width)} 0${curve(heap)}` : `L${n(width)} 0L0 0`;
  return { icicles, ledge: `${lip}${top}Z`, lip };
}
