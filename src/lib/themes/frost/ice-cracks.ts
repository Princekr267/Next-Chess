import { createRandom } from "../weather/weather-core";

/**
 * Pressure cracks in clear lake ice, grown rather than tiled: each one wanders
 * from a random start, snaps to a new heading now and then, and sheds thinner
 * branches. All coordinates are 0..1 across the sheet.
 */

type Point = readonly [number, number];

export interface IceCrack {
  points: Point[];
  /** Line width at the start, as a share of the sheet. It tapers to nothing. */
  width: number;
  /** 0 = through the whole sheet, 1 = first branch, 2 = hairline. */
  order: 0 | 1 | 2;
  /** Reach of the milky fracture plane beside the crack; 0 for a clean one. */
  plane: number;
  side: 1 | -1;
}

export interface IceBubble {
  x: number;
  y: number;
  r: number;
  depth: number;
}

export interface IceSheet {
  cracks: IceCrack[];
  bubbles: IceBubble[];
}

const STEP = 0.011;
const MAX_CRACKS = 170;

export function growIceSheet(seed: number): IceSheet {
  const rand = createRandom(seed);
  const between = (a: number, b: number) => a + (b - a) * rand();
  const cracks: IceCrack[] = [];

  const grow = (from: Point, heading: number, length: number, width: number, order: 0 | 1 | 2) => {
    if (cracks.length >= MAX_CRACKS) return;
    const crack: IceCrack = {
      points: [from],
      width,
      order,
      plane: order < 2 && rand() < 0.62 ? between(0.008, order === 0 ? 0.045 : 0.022) : 0,
      side: rand() < 0.5 ? 1 : -1,
    };
    cracks.push(crack);
    let [x, y] = from;
    let angle = heading;
    // A slow bend for the whole crack, on top of the small jitter at each step.
    const bow = between(-0.022, 0.022);
    const steps = Math.max(3, Math.round(length / STEP));
    let straight = Math.round(between(3, 12));
    for (let i = 0; i < steps; i += 1) {
      angle += bow + between(-0.09, 0.09);
      straight -= 1;
      if (straight <= 0) {
        // Ice breaks in straight runs, then snaps to a new heading.
        const snap = between(0.2, 0.75) * (rand() < 0.5 ? 1 : -1);
        angle = heading + (angle - heading) * 0.35 + snap;
        straight = Math.round(between(3, 15));
        if (order < 2 && rand() < 0.62) {
          const reach = length * between(0.16, 0.55) * (1 - i / steps);
          grow([x, y], angle - snap * between(1.5, 2.6), reach, width * between(0.3, 0.6), order === 0 ? 1 : 2);
        }
      }
      const pace = STEP * between(0.6, 1.4);
      x += Math.cos(angle) * pace;
      y += Math.sin(angle) * pace;
      crack.points.push([x, y]);
      if (x < -0.05 || x > 1.05 || y < -0.05 || y > 1.05) break;
    }
  };

  // Uneven headings and lengths: some cracks cross the sheet, others stop short.
  const count = 6 + Math.floor(rand() * 3);
  const turn = rand() * Math.PI * 2;
  for (let i = 0; i < count; i += 1) {
    const at = turn + ((i + between(-0.42, 0.42)) / count) * Math.PI * 2;
    const start = between(0.3, 0.5);
    const from: Point = [0.5 + Math.cos(at) * start, 0.5 + Math.sin(at) * start];
    const aim = at + Math.PI + between(-0.85, 0.85);
    grow(from, aim, between(0.35, 1.05), between(0.0016, 0.0034), 0);
  }
  // Stress stars, where something heavy once came down.
  const stars = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < stars; i += 1) {
    const at = rand() * Math.PI * 2;
    const far = between(0.22, 0.38);
    const hub: Point = [0.5 + Math.cos(at) * far, 0.5 + Math.sin(at) * far];
    const arms = 5 + Math.floor(rand() * 5);
    for (let k = 0; k < arms; k += 1) {
      grow(hub, ((k + between(-0.4, 0.4)) / arms) * Math.PI * 2, between(0.02, 0.12), between(0.0006, 0.0014), 2);
    }
  }

  const bubbles: IceBubble[] = [];
  for (let i = 0; i < 26; i += 1) {
    const cx = rand();
    const cy = rand();
    const n = 3 + Math.floor(rand() * 9);
    for (let k = 0; k < n; k += 1) {
      bubbles.push({
        x: cx + between(-0.028, 0.028),
        y: cy + between(-0.028, 0.028),
        r: 0.0006 + rand() * rand() * 0.0042,
        depth: rand(),
      });
    }
  }
  return { cracks, bubbles };
}

/**
 * Paints the sheet as light on black, for a shader to add over dark ice. Drawn
 * once per scene.
 */
export function paintIceSheet(ctx: CanvasRenderingContext2D, size: number, sheet: IceSheet): void {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, size, size);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.globalCompositeOperation = "lighter";

  // Milky planes: the break runs down through the ice at a slant.
  for (const { points, plane, side, order } of sheet.cracks) {
    if (plane === 0 || points.length < 3) continue;
    for (let i = 1; i < points.length; i += 1) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      const len = Math.hypot(x1 - x0, y1 - y0) || 1;
      const nx = (-(y1 - y0) / len) * side;
      const ny = ((x1 - x0) / len) * side;
      const u = i / points.length;
      const jag = 0.55 + 0.45 * Math.sin(i * 1.9 + points[0][0] * 90) * Math.sin(i * 0.63 + points[0][1] * 70);
      const reach = plane * Math.sin(Math.PI * Math.min(1, u * 1.08)) * jag;
      if (!(reach > 0.0008)) continue;
      const g = ctx.createLinearGradient(
        x0 * size, y0 * size, (x0 + nx * reach) * size, (y0 + ny * reach) * size,
      );
      const strength = order === 0 ? 0.34 : 0.22;
      g.addColorStop(0, `rgba(255,255,255,${strength})`);
      g.addColorStop(0.35, `rgba(255,255,255,${strength * 0.34})`);
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x0 * size, y0 * size);
      ctx.lineTo(x1 * size, y1 * size);
      ctx.lineTo((x1 + nx * reach) * size, (y1 + ny * reach) * size);
      ctx.lineTo((x0 + nx * reach) * size, (y0 + ny * reach) * size);
      ctx.fill();
    }
  }

  for (const { points, width, order } of sheet.cracks) {
    for (let i = 1; i < points.length; i += 1) {
      const u = i / points.length;
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      const taper = Math.pow(1 - u, 0.7) * (0.6 + 0.4 * Math.sin(i * 2.3 + x0 * 60));
      const line = Math.max(0.55, width * size * taper);
      ctx.beginPath();
      ctx.moveTo(x0 * size, y0 * size);
      ctx.lineTo(x1 * size, y1 * size);
      // A faint halo of crushed ice, then the bright break itself.
      ctx.strokeStyle = "rgba(255,255,255,0.09)";
      ctx.lineWidth = line * 4;
      ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${(order === 0 ? 0.88 : order === 1 ? 0.6 : 0.4) * (0.35 + taper * 0.65)})`;
      ctx.lineWidth = line;
      ctx.stroke();
    }
  }

  for (const { x, y, r, depth } of sheet.bubbles) {
    ctx.beginPath();
    ctx.arc(x * size, y * size, Math.max(0.6, r * size), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.05 + 0.13 * (1 - depth)})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255,255,255,${0.1 + 0.22 * (1 - depth)})`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
}
