/**
 * A distant lightning bolt as SVG path data, in a 100 x 100 box. The channel is
 * split at random midpoints, so every strike has its own shape.
 */

export interface Bolt {
  channel: string;
  branches: string[];
}

type Point = readonly [number, number];

function jag(a: Point, b: Point, sway: number, rand: () => number, depth: number): Point[] {
  if (depth === 0) return [b];
  const mid: Point = [(a[0] + b[0]) / 2 + (rand() - 0.5) * sway, (a[1] + b[1]) / 2 + (rand() - 0.5) * sway * 0.3];
  return [...jag(a, mid, sway * 0.55, rand, depth - 1), ...jag(mid, b, sway * 0.55, rand, depth - 1)];
}

const toPath = (points: readonly Point[]) =>
  points.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`).join("");

export function growBolt(rand: () => number): Bolt {
  const top: Point = [38 + rand() * 24, 0];
  const foot: Point = [26 + rand() * 48, 74 + rand() * 24];
  const channel = [top, ...jag(top, foot, 26, rand, 5)];
  const count = 2 + Math.floor(rand() * 3);
  const branches = Array.from({ length: count }, () => {
    const from = channel[4 + Math.floor(rand() * (channel.length - 12))];
    const side = rand() < 0.5 ? -1 : 1;
    const to: Point = [from[0] + side * (10 + rand() * 18), Math.min(100, from[1] + 12 + rand() * 20)];
    return toPath([from, ...jag(from, to, 9, rand, 3)]);
  });
  return { channel: toPath(channel), branches };
}
