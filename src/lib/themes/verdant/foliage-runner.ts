import {
  createLeafSprings,
  dipLeaf,
  leafUnderDrop,
  stepLeafSprings,
} from "../weather/leaf-springs";
import type { WeatherCompanion } from "../weather/weather-companions";
import { createRandom, WIND_MAX } from "../weather/weather-core";
import { shadeBlade, type BladeImage, type BladeSpec } from "./blade-shader";
import { FOLIAGE, LANTERN_AT, type BladeDepth, type BladePlacement } from "./foliage-layout";

/** Slices each blade is drawn in. More slices give a smoother curve. */
const SLICES: Record<BladeDepth, number> = { far: 10, mid: 26, near: 14 };
/** Longest stretch of painting before giving the page a turn (ms). */
const BAKE_SLICE_MS = 6;
const WIND_SAMPLES = 64;
/** How long a gust takes to cross the screen (s). */
const GUST_CROSSING_SEC = 0.9;
const GRAVITY = 1500;
const DRIPS = 4;
const RAD = Math.PI / 180;

interface Sprite {
  colour: HTMLCanvasElement;
  gloss: HTMLCanvasElement | null;
  width: number;
  height: number;
  stemRow: number;
  /** Sprite pixels per scene pixel. */
  density: number;
}

/** Kept between pages, so moving around the site never repaints a leaf. */
const spriteCache = new Map<string, Sprite>();

function toCanvas(pixels: Uint8ClampedArray, width: number, height: number): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const image = ctx.createImageData(width, height);
  image.data.set(pixels);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** `v` turned by `deg`, matching how blades are placed. */
function turned(x: number, y: number, deg: number): [number, number] {
  const a = deg * RAD;
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
}

export function bladeSpec(
  leaf: BladePlacement,
  index: number,
  sceneW: number,
  sceneH: number,
  density: number,
): BladeSpec {
  const [dirX, dirY] = turned(0, 1, leaf.rotation + leaf.arc * 0.4);
  const atX = (leaf.x / 100) * sceneW + dirX * leaf.length * 0.5;
  const atY = (leaf.y / 100) * sceneH + dirY * leaf.length * 0.5;
  const toX = LANTERN_AT.x * sceneW - atX;
  const toY = LANTERN_AT.y * sceneH - atY;
  const distance = Math.hypot(toX, toY) || 1;
  const facing = -(leaf.rotation + leaf.arc * 0.4);
  const near = leaf.depth === "near";
  const far = leaf.depth === "far";
  return {
    seed: 9176 + index * 613,
    kind: leaf.kind,
    length: leaf.length * density,
    width: leaf.width * density,
    light: turned(toX / distance, toY / distance, facing),
    sky: turned(0, -1, facing),
    glow: Math.max(0.16, Math.min(1, 1.18 - distance / 1050)),
    haze: far ? 0.62 : 0,
    tone: near ? 0.5 : far ? 0.8 : 0.94,
    blur: near ? 6.5 * density : far ? 1.6 * density : 0,
    beads: leaf.depth !== "mid" ? 0 : leaf.kind === "fern" ? 26 : 58,
  };
}

interface FoliageOptions {
  /** Under the scale of the scene, from CSS. */
  scale: () => number;
  /** Skip the big blurred blades in front. */
  lite: boolean;
  onReady: () => void;
}

export interface FoliageRunner extends WeatherCompanion {
  /** Paints the current pose once, for still scenes. */
  redraw: () => void;
  dispose: () => void;
}

/**
 * Draws the garden on one canvas. Each blade is a painted sprite, laid out in
 * slices along a curve: gusts cross the screen from one side to the other,
 * blades bend from the stem and flutter toward the tip, and water runs down
 * the midrib and falls. The weather loop drives it, so it rests with the rain.
 */
export function createFoliageRunner(canvas: HTMLCanvasElement, options: FoliageOptions): FoliageRunner | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const leaves = FOLIAGE.filter((leaf) => !options.lite || leaf.depth !== "near");
  const sprites: (Sprite | null)[] = leaves.map(() => null);
  // Springs answer the cursor and raindrops; blades further back only feel wind.
  const sprung = leaves.map((leaf, i) => (leaf.depth === "far" ? -1 : i)).filter((i) => i >= 0);
  const springs = createLeafSprings(sprung.length);
  const springOf = leaves.map((_, i) => sprung.indexOf(i));
  const rand = createRandom(5521);
  const phase = leaves.map(() => rand() * Math.PI * 2);
  const maxSlices = Math.max(...Object.values(SLICES)) + 1;
  // Midrib of every blade as last drawn, for the water running down it.
  const spineX = leaves.map(() => new Float32Array(maxSlices));
  const spineY = leaves.map(() => new Float32Array(maxSlices));

  const wind = new Float32Array(WIND_SAMPLES);
  let windAt = 0;
  let windClock = 0;
  let time = 0;
  let width = 0;
  let height = 0;
  let scale = 1;
  let dpr = 1;
  let covered = false;
  let ready = false;
  let disposed = false;
  let bakeTimer = 0;
  let bakeId = 0;

  const drips = Array.from({ length: DRIPS }, () => ({
    leaf: -1, at: 0, speed: 0, x: 0, y: 0, vy: 0, hang: 0, wait: rand() * 5, size: 1,
  }));
  const carriers = leaves.flatMap((leaf, i) => (leaf.depth === "mid" ? [i] : []));

  const bake = () => {
    const id = (bakeId += 1);
    window.clearTimeout(bakeTimer);
    const density = scale * dpr;
    const queue = leaves.map((leaf, i) => ({ leaf, i }));
    let job: { gen: Generator<void, BladeImage>; key: string; i: number; density: number } | null = null;

    const work = () => {
      if (disposed || id !== bakeId) return;
      const until = performance.now() + BAKE_SLICE_MS;
      while (performance.now() < until) {
        if (!job) {
          const next = queue.shift();
          if (!next) {
            ready = true;
            draw();
            options.onReady();
            return;
          }
          // Out-of-focus blades need far fewer pixels.
          const own = density * (next.leaf.depth === "near" ? 0.4 : next.leaf.depth === "far" ? 0.7 : 1);
          const key = `${next.leaf.id}@${own.toFixed(3)}`;
          const cached = spriteCache.get(key);
          if (cached) {
            sprites[next.i] = cached;
            continue;
          }
          const index = FOLIAGE.indexOf(next.leaf);
          job = { gen: shadeBlade(bladeSpec(next.leaf, index, 1280, 800, own)), key, i: next.i, density: own };
        }
        const { done, value } = job.gen.next();
        if (!done || !value) continue;
        const colour = toCanvas(value.colour, value.width, value.height);
        if (!colour) return;
        const isMid = leaves[job.i].depth === "mid";
        const sprite: Sprite = {
          colour,
          gloss: isMid ? toCanvas(value.gloss, value.width, value.height) : null,
          width: value.width,
          height: value.height,
          stemRow: value.stemRow,
          density: job.density / scale,
        };
        spriteCache.set(job.key, sprite);
        sprites[job.i] = sprite;
        job = null;
      }
      bakeTimer = window.setTimeout(work, 16);
    };
    bakeTimer = window.setTimeout(work, 60);
  };

  const fit = () => {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const nextScale = options.scale();
    const nextDpr = Math.min(1.25, window.devicePixelRatio || 1);
    if (w === width && h === height && nextScale === scale && nextDpr === dpr && bakeId > 0) return false;
    const rebake = nextScale !== scale || nextDpr !== dpr || bakeId === 0;
    width = w;
    height = h;
    scale = nextScale;
    dpr = nextDpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    if (rebake) bake();
    return true;
  };

  /** Wind as it was when the gust passed this part of the screen. */
  const windOver = (x: number): number => {
    const newest = wind[windAt];
    // Gusts mostly blow leftward, so they reach the right edge first.
    const across = newest <= 0 ? 1 - x / Math.max(1, width) : x / Math.max(1, width);
    const back = Math.round(Math.max(0, Math.min(1, across)) * GUST_CROSSING_SEC * 30);
    return wind[(windAt - Math.min(WIND_SAMPLES - 1, back) + WIND_SAMPLES) % WIND_SAMPLES];
  };

  const drawBlade = (i: number) => {
    const sprite = sprites[i];
    if (!sprite) return;
    const leaf = leaves[i];
    const spring = springOf[i];
    const slices = SLICES[leaf.depth];
    const stemX = (leaf.x / 100) * width + (spring >= 0 ? springs.shiftX[spring] * 0.4 : 0);
    const stemY = (leaf.y / 100) * height + (spring >= 0 ? springs.shiftY[spring] * 0.4 : 0);
    const gust = Math.max(-1, Math.min(1, windOver(stemX) / WIND_MAX));
    const push = spring >= 0 ? springs.turn[spring] : 0;
    const [, dirY] = turned(0, 1, leaf.rotation);
    // Torque of a sideways wind; weather keeps the garden breathing in between.
    const blown = -dirY * gust * 20 * leaf.flex;
    const breath = Math.sin(time * 0.62 + phase[i]) * 2.4 * leaf.flex;
    const bend = leaf.arc + blown + breath + push * 1.3;
    const flutter = (0.5 + Math.abs(gust) * 5.5) * leaf.flex;
    const base = leaf.rotation + push * 0.45 + blown * 0.18;

    const lengthPx = leaf.length * scale;
    const bladeW = (sprite.width / sprite.density);
    const lead = sprite.stemRow / sprite.density;
    const total = sprite.height / sprite.density;
    const step = total / slices;
    const rows = sprite.height / slices;
    let x = stemX;
    let y = stemY;
    // Lobes sit behind the stem, so start one lead-length back.
    const [backX, backY] = turned(0, -lead, base);
    x += backX;
    y += backY;

    for (let pass = 0; pass < (sprite.gloss ? 2 : 1); pass += 1) {
      let cx = x;
      let cy = y;
      const source = pass === 0 ? sprite.colour : sprite.gloss;
      if (!source) break;
      ctx.globalCompositeOperation = pass === 0 ? "source-over" : "lighter";
      for (let k = 0; k < slices; k += 1) {
        const u = Math.max(0, Math.min(1, (k * step - lead) / lengthPx));
        const ripple = Math.sin(time * 5.2 + phase[i] - u * 5) * flutter * u * u;
        const angle = (base + bend * u * (0.55 + 0.45 * u) + ripple) * RAD;
        // Rolling about the midrib narrows the blade and moves the shine.
        const roll = Math.sin(time * 1.15 + phase[i] * 1.7 - u * 2.4) * (0.16 + Math.abs(gust) * 0.5) * leaf.flex + gust * 0.35;
        const wide = 1 - Math.min(0.3, Math.abs(roll) * 0.34);
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        if (pass === 0) {
          spineX[i][k] = cx;
          spineY[i][k] = cy;
        } else {
          ctx.globalAlpha = Math.max(0, Math.min(0.85, 0.24 + roll * 1.1));
        }
        ctx.setTransform(cos * wide * dpr, sin * wide * dpr, -sin * dpr, cos * dpr, cx * dpr, cy * dpr);
        const tail = Math.min(rows + 2.5 * sprite.density, sprite.height - k * rows);
        ctx.drawImage(source, 0, k * rows, sprite.width, tail, -bladeW / 2, 0, bladeW, tail / sprite.density);
        cx += -sin * step;
        cy += cos * step;
      }
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = "source-over";
  };

  const drawDrip = (x: number, y: number, size: number, stretch: number) => {
    const r = size * Math.max(0.6, scale);
    ctx.setTransform(dpr, 0, 0, dpr * stretch, x * dpr, y * dpr);
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#17382b";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = "#d8efe2";
    ctx.beginPath();
    ctx.arc(-r * 0.1, r * 0.32, r * 0.56, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff3d4";
    ctx.beginPath();
    ctx.arc(r * 0.34, -r * 0.36, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  };

  const stepDrips = (dt: number) => {
    for (const d of drips) {
      if (d.leaf < 0) {
        d.wait -= dt;
        if (d.wait > 0) continue;
        d.leaf = carriers[Math.floor(rand() * carriers.length)];
        d.at = 0.28 + rand() * 0.3;
        d.speed = 0;
        d.vy = 0;
        d.hang = 0.5 + rand() * 0.9;
        d.size = 2 + rand() * 1.5;
      }
      if (d.vy === 0) {
        const slices = SLICES.mid;
        const xs = spineX[d.leaf];
        const ys = spineY[d.leaf];
        // Water waits, then breaks loose and gathers speed down the midrib.
        d.speed += (0.42 * Math.max(0, Math.sin(time * 1.9 + d.leaf)) - d.speed * 0.8) * dt;
        d.at = Math.min(0.985, d.at + d.speed * dt);
        const f = d.at * (slices - 1);
        const k = Math.min(slices - 2, Math.floor(f));
        d.x = xs[k] + (xs[k + 1] - xs[k]) * (f - k);
        d.y = ys[k] + (ys[k + 1] - ys[k]) * (f - k);
        if (d.at >= 0.985) d.hang -= dt;
        if (d.hang <= 0) {
          d.vy = 30;
          // The blade springs up as the weight leaves it.
          const spring = springOf[d.leaf];
          if (spring >= 0) springs.turnV[spring] -= springs.dirX[spring] * 9;
        }
      } else {
        d.vy += GRAVITY * dt;
        d.y += d.vy * dt;
        d.x += wind[windAt] * 0.12 * dt;
        if (d.y > height + 20) {
          d.leaf = -1;
          d.wait = 1.5 + rand() * 6;
          continue;
        }
      }
      drawDrip(d.x, d.y, d.size, d.vy > 0 ? 1.5 + Math.min(1.6, d.vy / 700) : 1 + (d.at >= 0.985 ? 0.35 : 0));
    }
  };

  function draw(dt = 0) {
    if (!ready || !ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < leaves.length; i += 1) {
      if (leaves[i].depth !== "near") drawBlade(i);
    }
    if (dt > 0) stepDrips(dt);
    for (let i = 0; i < leaves.length; i += 1) {
      if (leaves[i].depth === "near") drawBlade(i);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  const measure = (isCovered: boolean) => {
    covered = isCovered;
    fit();
    const box = canvas.getBoundingClientRect();
    for (let s = 0; s < springs.count; s += 1) {
      const leaf = leaves[sprung[s]];
      const [dirX, dirY] = turned(0, 1, leaf.rotation + leaf.arc * 0.5);
      springs.stemX[s] = box.left + (leaf.x / 100) * width;
      springs.stemY[s] = box.top + (leaf.y / 100) * height;
      springs.dirX[s] = dirX;
      springs.dirY[s] = dirY;
      springs.length[s] = leaf.length * scale;
    }
  };
  measure(false);

  return {
    measure,
    step: (dt, field, windNow) => {
      if (covered) return;
      time += dt;
      windClock += dt;
      while (windClock >= 1 / 30) {
        windClock -= 1 / 30;
        windAt = (windAt + 1) % WIND_SAMPLES;
        wind[windAt] = windNow;
      }
      stepLeafSprings(springs, dt, field, windNow);
      draw(dt);
    },
    hit: (x, prevY, y, depth) => {
      if (covered || !ready) return false;
      const i = leafUnderDrop(springs, x, prevY, y);
      if (i < 0) return false;
      dipLeaf(springs, i, depth);
      return true;
    },
    reset: () => {
      for (const list of [springs.turn, springs.turnV, springs.shiftX, springs.shiftXV, springs.shiftY, springs.shiftYV, wind]) {
        list.fill(0);
      }
      draw();
    },
    redraw: () => {
      fit();
      draw();
    },
    dispose: () => {
      disposed = true;
      window.clearTimeout(bakeTimer);
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
