import {
  clearFog,
  createFogField,
  createFogNoise,
  FOG_BUDGET_MS,
  FOG_FPS,
  FOG_TINT,
  fogGridSize,
  paintFog,
  partFog,
  refillFog,
  stepFog,
  type FogField,
} from "./fog-field";
import type { WeatherCompanion } from "./weather-companions";
import {
  createRandom,
  INITIAL_QUALITY,
  nextQuality,
  QUALITY_CONFIG,
  type ForceField,
} from "./weather-core";

const MIN_FRAME_MS = 1000 / FOG_FPS - 1;
const QUALITY = { ...QUALITY_CONFIG, budgetMs: FOG_BUDGET_MS };
/** Pressure passes at full quality; fewer passes mean looser curls. */
const FULL_PASSES = 10;
/** Slower than this (px/s) the cursor is resting. */
const MIN_POINTER_SPEED = 12;
/** How fast wiped fog closes again. Slow, so the stroke's own shape stays visible. */
const REFILL_RATE = 0.17;
/** Average half-width of the stroke the cursor wipes, in px. It wanders on both sides of this. */
const STROKE_RADIUS_PX = 66;
/** Soft edge beside the board column, in px. */
const COLUMN_FEATHER_PX = 48;

/**
 * Fog that rests over the whole page, drifts, and parts around the cursor. The
 * weather engine starts it and supplies the pointer; it then keeps its own
 * 30 fps loop, and stops while the page is covered or hidden.
 */
export function createFogRunner(
  canvas: HTMLCanvasElement,
  tint: readonly [number, number, number] = FOG_TINT,
): WeatherCompanion {
  const noise = createFogNoise(createRandom(4211));
  const grain = { noise, seed: 0 };
  const ctx = canvas.getContext("2d");
  let fog: FogField | null = null;
  let image: ImageData | null = null;
  let viewW = 0;
  let viewH = 0;
  let covered = false;
  let clearX0 = 0;
  let clearX1 = 0;
  let field: ForceField | null = null;
  let wind = 0;
  let lastX = 0;
  let lastY = 0;
  let rafId = 0;
  let last = 0;
  let quality = INITIAL_QUALITY;
  let avgMs = 0;
  let timeSec = 0;

  const fit = () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (!ctx || (fog && w === viewW && h === viewH)) return;
    viewW = w;
    viewH = h;
    const { cols, rows } = fogGridSize(w, h);
    if (fog && fog.cols === cols && fog.rows === rows) return;
    canvas.width = cols;
    canvas.height = rows;
    fog = createFogField(cols, rows);
    image = ctx.createImageData(cols, rows);
  };

  const stop = () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    if (fog) clearFog(fog);
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  };

  const pointerStirs = (f: ForceField) =>
    f.strength > 0.05 &&
    Math.hypot(f.vx, f.vy) > MIN_POINTER_SPEED &&
    !(clearX1 > clearX0 && f.x >= clearX0 && f.x <= clearX1);

  /** Distance wiped so far, in radii. Drives how the stroke wanders. */
  let travelled = 0;

  /** Wipes the path since the last step. A resting cursor wipes nothing. */
  const part = (f: FogField, p: ForceField, dt: number) => {
    const sx = f.cols / viewW;
    const sy = f.rows / viewH;
    const gx = p.x * sx;
    const gy = p.y * sy;
    const base = STROKE_RADIUS_PX * sx;
    const pace = Math.hypot(p.vx, p.vy);
    const moved = Math.hypot(gx - lastX, gy - lastY);
    const steps = Math.max(1, Math.min(14, Math.ceil(moved / (base * 0.4))));
    const amount = Math.min(1, (pace / 200) * 14 * dt);
    const sideX = -p.vy / Math.max(1, pace);
    const sideY = p.vx / Math.max(1, pace);
    for (let k = 1; k <= steps; k += 1) {
      const x = lastX + ((gx - lastX) * k) / steps;
      const y = lastY + ((gy - lastY) * k) / steps;
      travelled += moved / steps / base;
      // Width and centre wander with distance, so every sweep leaves its own streak.
      const width = base * (0.95 + 0.35 * Math.sin(travelled * 0.9) + 0.22 * Math.sin(travelled * 2.3 + 1.7));
      const off = base * (0.32 * Math.sin(travelled * 1.3 + 0.6) + 0.18 * Math.sin(travelled * 3.1));
      grain.seed = travelled * 3.7;
      partFog(f, x + sideX * off, y + sideY * off, p.vx * sx * 0.16, p.vy * sy * 0.16, width, amount, grain);
    }
    lastX = gx;
    lastY = gy;
  };

  const frame = (now: number) => {
    rafId = window.requestAnimationFrame(frame);
    const elapsed = now - last;
    if (elapsed < MIN_FRAME_MS) return;
    last = now;
    if (!fog || !image || !ctx || document.hidden) return;
    if (window.innerWidth !== viewW || window.innerHeight !== viewH) {
      fit();
      refillFog(fog, noise, timeSec, 1000, 1);
    }
    const dt = Math.min(0.05, elapsed / 1000);

    const started = performance.now();
    timeSec += dt;
    if (field && pointerStirs(field)) part(fog, field, dt);
    else if (field) {
      lastX = (field.x * fog.cols) / viewW;
      lastY = (field.y * fog.rows) / viewH;
    }
    // Scrolling blows the fog along, which is also what phones get.
    const drift = wind * 0.4 * (fog.cols / viewW);
    stepFog(fog, dt, Math.round(FULL_PASSES * quality.level), drift);
    refillFog(fog, noise, timeSec, REFILL_RATE, dt);
    paintFog(fog, image.data, tint);
    ctx.putImageData(image, 0, 0);
    avgMs += (performance.now() - started - avgMs) * 0.1;
    quality = nextQuality(quality, avgMs, elapsed, QUALITY);
  };

  return {
    measure: (isCovered, clear) => {
      covered = isCovered;
      const x0 = clear?.clearX0 ?? 0;
      const x1 = clear?.clearX1 ?? 0;
      if (x0 !== clearX0 || x1 !== clearX1) {
        clearX0 = x0;
        clearX1 = x1;
        canvas.style.maskImage =
          x1 > x0
            ? `linear-gradient(90deg, black ${x0 - COLUMN_FEATHER_PX}px, transparent ${x0}px, ` +
              `transparent ${x1}px, black ${x1 + COLUMN_FEATHER_PX}px)`
            : "";
      }
      if (covered && rafId) stop();
    },
    step: (_dt, nextField, nextWind) => {
      field = nextField;
      wind = nextWind;
      if (rafId || covered) return;
      fit();
      if (!fog) return;
      // Starts whole rather than creeping in from nothing.
      refillFog(fog, noise, timeSec, 1000, 1);
      last = performance.now();
      rafId = window.requestAnimationFrame(frame);
    },
    hit: () => false,
    reset: stop,
  };
}
