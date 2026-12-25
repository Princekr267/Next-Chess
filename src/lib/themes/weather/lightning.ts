/**
 * Lightning. `growStrike` makes the shape in pixels, so its kinks look the same
 * on every screen; `paintStrike` draws it once and the caller fades the canvas.
 */

export type Point = readonly [x: number, y: number];

export interface Arc {
  points: Point[];
  /** Core width in pixels at the start of the arc; it thins out toward the end. */
  width: number;
  /** Brightness at the start of the arc (0..1). */
  light: number;
}

export interface Strike {
  /** The first arc is the main channel; the others branch off it. */
  arcs: Arc[];
}

/** Moves each midpoint sideways in proportion to its own length, like a real discharge. */
function jag(a: Point, b: Point, rand: () => number, depth: number): Point[] {
  if (depth === 0) return [b];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const push = (rand() - 0.5) * 0.42;
  const slide = 0.5 + (rand() - 0.5) * 0.24;
  const mid: Point = [a[0] + dx * slide - dy * push, a[1] + dy * slide + dx * push];
  return [...jag(a, mid, rand, depth - 1), ...jag(mid, b, rand, depth - 1)];
}

function branch(from: Arc, startAt: number, reach: number, rand: () => number, generation: number): Arc[] {
  const index = Math.floor(startAt * (from.points.length - 1));
  const start = from.points[index];
  const ahead = from.points[Math.min(from.points.length - 1, index + 8)];
  const heading = Math.atan2(ahead[1] - start[1], ahead[0] - start[0]);
  const turn = (rand() < 0.5 ? -1 : 1) * (0.3 + rand() * 0.6);
  // Branches spread, but always keep falling.
  const angle = Math.min(Math.PI - 0.25, Math.max(0.25, heading + turn));
  const end: Point = [start[0] + Math.cos(angle) * reach, start[1] + Math.sin(angle) * reach];
  const arc: Arc = {
    points: [start, ...jag(start, end, rand, generation === 1 ? 5 : 4)],
    width: from.width * (0.4 + rand() * 0.16),
    light: from.light * (0.55 + rand() * 0.2),
  };
  if (generation >= 3) return [arc];
  const twigs = Math.floor(rand() * (4 - generation));
  return [
    arc,
    ...Array.from({ length: twigs }, () =>
      branch(arc, 0.25 + rand() * 0.55, reach * (0.3 + rand() * 0.3), rand, generation + 1),
    ).flat(),
  ];
}

/** A strike that enters above the screen at `x` pixels and runs out past its lower edge. */
export function growStrike(rand: () => number, x: number, width: number, height: number): Strike {
  const top: Point = [x, -12];
  const foot: Point = [x + (rand() - 0.5) * Math.min(width * 0.5, height * 0.55), height * (1.03 + rand() * 0.12)];
  const main: Arc = { points: [top, ...jag(top, foot, rand, 7)], width: 2.8, light: 1 };
  const count = 5 + Math.floor(rand() * 4);
  const branches = Array.from({ length: count }, (_, i) => {
    const at = 0.1 + ((i + rand()) / count) * 0.72;
    return branch(main, at, height * (0.14 + rand() * 0.24) * (1.15 - at * 0.7), rand, 1);
  }).flat();
  return { arcs: [main, ...branches] };
}

/** Soft halos first, then the white-hot core. `blur` is in screen pixels. */
const PASSES = [
  { spread: 1.6, colour: "96, 156, 230", alpha: 0.5, blur: 46 },
  { spread: 1.4, colour: "140, 192, 250", alpha: 0.6, blur: 14 },
  { spread: 1, colour: "255, 255, 255", alpha: 1, blur: 4 },
] as const;

/** Each arc is stroked in a few lengths, so it can thin and fade on the way. */
const LENGTHS = 5;

function strokeArc(ctx: CanvasRenderingContext2D, arc: Arc, isMain: boolean): void {
  const per = Math.ceil((arc.points.length - 1) / LENGTHS);
  for (const { spread, colour, alpha, blur } of PASSES) {
    ctx.shadowBlur = blur;
    ctx.shadowColor = `rgba(${colour}, ${arc.light * 0.9})`;
    for (let part = 0; part < LENGTHS; part += 1) {
      const points = arc.points.slice(part * per, (part + 1) * per + 1);
      if (points.length < 2) break;
      const left = 1 - (part / LENGTHS) * (isMain ? 0.35 : 0.85);
      ctx.strokeStyle = `rgba(${colour}, ${alpha * arc.light * left})`;
      ctx.lineWidth = Math.max(0.6, arc.width * left * spread);
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (const [px, py] of points.slice(1)) ctx.lineTo(px, py);
      ctx.stroke();
    }
  }
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, alpha: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  light.addColorStop(0, `rgba(196, 220, 246, ${alpha})`);
  light.addColorStop(0.45, `rgba(140, 180, 222, ${alpha * 0.4})`);
  light.addColorStop(1, "rgba(110, 150, 200, 0)");
  ctx.fillStyle = light;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

/** Clouds lit from inside where the bolt leaves them, the bolt, and a glow low down where it lands. */
export function paintStrike(ctx: CanvasRenderingContext2D, strike: Strike, rand: () => number, height: number): void {
  const [main, ...branches] = strike.arcs;
  const [x] = main.points[0];
  const foot = main.points[main.points.length - 1];
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let i = 0; i < 6; i += 1) {
    const rx = height * (0.18 + rand() * 0.34);
    glow(ctx, x + (rand() - 0.5) * height * 0.7, height * rand() * 0.1, rx, rx * (0.28 + rand() * 0.25), 0.1 + rand() * 0.14);
  }
  glow(ctx, foot[0], height, height * 0.5, height * 0.16, 0.34);
  for (const arc of branches) strokeArc(ctx, arc, false);
  strokeArc(ctx, main, true);
  ctx.shadowBlur = 0;
}
