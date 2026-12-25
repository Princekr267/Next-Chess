/**
 * Snow thrown up by a click: clumps that arc and drop, fine grains that hang in
 * the air, and soft puffs. Drawn on its own canvas, which runs only while
 * something is in the air.
 */
const MAX_GRAINS = 520;
const TAU = Math.PI * 2;
export const SPRAY_HEADROOM = 170;

type Kind = "puff" | "clump" | "grain";

export interface Grain {
  kind: Kind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  life: number;
  /** Where it comes to rest. */
  floor: number;
  seed: number;
}

const GRAVITY: Record<Kind, number> = { puff: 26, clump: 760, grain: 300 };
const DRAG: Record<Kind, number> = { puff: 2.6, clump: 0.35, grain: 1.7 };

/** Moves one grain on. Returns false once it has landed or faded. */
export function stepGrain(g: Grain, dt: number, wind: number): boolean {
  const drag = Math.exp(-DRAG[g.kind] * dt);
  const carried = g.kind === "clump" ? wind * 0.1 : wind;
  g.vx = carried + (g.vx - carried) * drag;
  g.vy = g.vy * drag + GRAVITY[g.kind] * dt;
  g.x += g.vx * dt;
  g.y += g.vy * dt;
  g.age += dt;
  return g.age < g.life && (g.vy < 0 || g.y < g.floor);
}

/** The snow one hit throws up. `power` is 1 for a click, less for a brush. */
export function throwSnow(x: number, y: number, power: number, rand: () => number): Grain[] {
  const add = (kind: Kind, count: number, speed: [number, number], size: [number, number], life: [number, number]) =>
    Array.from({ length: Math.round(count * power) }, (): Grain => {
      // A fan opening upwards, thickest in the middle
      const angle = (rand() + rand() - 1) * 1.15;
      const v = (speed[0] + (speed[1] - speed[0]) * rand() ** 1.4) * (0.55 + 0.45 * power);
      return {
        kind,
        x: x + (rand() - 0.5) * (kind === "puff" ? 46 : 22) * power,
        y: y - rand() * 3,
        vx: Math.sin(angle) * v,
        vy: -Math.cos(angle) * v,
        size: size[0] + (size[1] - size[0]) * rand() ** 2,
        age: 0,
        life: life[0] + (life[1] - life[0]) * rand(),
        floor: y - 5 + rand() * 24,
        seed: rand(),
      };
    });
  return [
    ...add("puff", 14, [30, 190], [14, 34], [0.8, 1.8]),
    ...add("clump", 24, [120, 400], [1.6, 5.2], [2, 3]),
    ...add("grain", 84, [40, 420], [0.5, 1.7], [0.9, 2.4]),
  ];
}

function softDot(): HTMLCanvasElement {
  const dot = document.createElement("canvas");
  dot.width = dot.height = 64;
  const ctx = dot.getContext("2d");
  if (!ctx) return dot;
  const fill = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, "rgba(240, 247, 252, 0.9)");
  fill.addColorStop(0.45, "rgba(226, 238, 247, 0.38)");
  fill.addColorStop(1, "rgba(214, 230, 242, 0)");
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, 64, 64);
  return dot;
}

/** Small lumps, lit from the upper left like the field they come from. */
function lumps(): HTMLCanvasElement[] {
  return [0, 1, 2].map((variant) => {
    const lump = document.createElement("canvas");
    lump.width = lump.height = 32;
    const ctx = lump.getContext("2d");
    if (!ctx) return lump;
    const fill = ctx.createRadialGradient(11, 10, 1, 16, 16, 15);
    fill.addColorStop(0, "#ffffff");
    fill.addColorStop(0.5, "#dfebf4");
    fill.addColorStop(1, "#8fabc4");
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (let i = 0; i <= 10; i += 1) {
      const a = (i / 10) * TAU;
      const r = 12 + 2.6 * Math.sin(a * 3 + variant * 2.1) + 1.4 * Math.sin(a * 5 + variant);
      ctx.lineTo(16 + Math.cos(a) * r, 16 + Math.sin(a) * r * 0.86);
    }
    ctx.fill();
    return lump;
  });
}

export interface SnowSpray {
  /** Throws snow from a point given in the snow canvas's own px. */
  burst: (x: number, y: number, power: number) => void;
  dispose: () => void;
}

export function createSnowSpray(snow: HTMLCanvasElement, wind: () => number): SnowSpray | null {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  canvas.className = "frost-spray";
  snow.after(canvas);
  const puff = softDot();
  const clumps = lumps();
  let grains: Grain[] = [];
  let rafId = 0;
  let last = 0;

  const paint = () => {
    const ratio = canvas.width / Math.max(1, canvas.clientWidth);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(ratio, 0, 0, ratio, 0, SPRAY_HEADROOM * ratio);
    for (const g of grains) {
      const t = g.age / g.life;
      if (g.kind === "puff") {
        const r = g.size * (0.6 + 2.1 * Math.sqrt(t));
        ctx.globalAlpha = 0.44 * Math.min(1, g.age * 9) * (1 - t) ** 1.4;
        ctx.drawImage(puff, g.x - r, g.y - r * 0.8, r * 2, r * 1.6);
      } else if (g.kind === "clump") {
        ctx.globalAlpha = 1;
        const r = g.size;
        ctx.drawImage(clumps[Math.floor(g.seed * 3)], g.x - r, g.y - r, r * 2, r * 2);
      } else {
        // Grains flash as they turn in the light.
        const flash = 0.5 + 0.5 * Math.sin(g.age * (9 + g.seed * 14) + g.seed * 40);
        ctx.globalAlpha = (1 - t * t) * (0.45 + 0.55 * flash);
        ctx.fillStyle = "#f4faff";
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.size, 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };

  const frame = (now: number) => {
    const dt = Math.min(0.034, (now - last) / 1000);
    last = now;
    const drift = wind();
    grains = grains.filter((g) => stepGrain(g, dt, drift));
    paint();
    rafId = grains.length ? window.requestAnimationFrame(frame) : 0;
  };

  return {
    burst: (x, y, power) => {
      grains = [...grains, ...throwSnow(x, y, power, Math.random)].slice(-MAX_GRAINS);
      if (rafId) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      last = performance.now();
      rafId = window.requestAnimationFrame(frame);
    },
    dispose: () => {
      window.cancelAnimationFrame(rafId);
      canvas.remove();
    },
  };
}
