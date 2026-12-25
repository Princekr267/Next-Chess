import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { contrastRatio } from "../contrast";
import {
  advect,
  createFogField,
  createFogNoise,
  FOG_MAX_COLS,
  FOG_MAX_ROWS,
  FOG_PEAK_OPACITY,
  FOG_TINT,
  FOG_TINT_LANDING,
  fogGridSize,
  paintFog,
  partFog,
  refillFog,
  stepFog,
} from "./fog-field";
import { createFogRunner } from "./fog-runner";
import { createForceField, createRandom, glintAlpha, GLINT_MAX, snowSwirl } from "./weather-core";

const DT = 1 / 30;
const sum = (a: Float32Array) => a.reduce((x, y) => x + y, 0);

const NOISE = createFogNoise(createRandom(3));

function stirred() {
  const f = createFogField(48, 27);
  f.density.fill(0.8);
  for (let i = 0; i < 24; i += 1) {
    partFog(f, 10 + i, 13, 40, 6, 5, 0.4);
    stepFog(f, DT, 10);
  }
  return f;
}

describe("fogGridSize", () => {
  it("stays within the cap with near-square cells", () => {
    for (const [w, h] of [[1280, 800], [3440, 1080], [360, 780], [768, 1024]]) {
      const { cols, rows } = fogGridSize(w, h);
      expect(cols).toBeLessThanOrEqual(FOG_MAX_COLS);
      expect(rows).toBeLessThanOrEqual(FOG_MAX_ROWS);
      expect(Math.abs(w / cols / (h / rows) - 1)).toBeLessThan(0.05);
    }
  });
});

describe("advect", () => {
  it("never leaves the range of its input, even at absurd speeds", () => {
    const f = createFogField(24, 16);
    for (let i = 0; i < f.density.length; i += 1) {
      f.density[i] = (i * 37) % 101 / 100;
      f.u[i] = Math.sin(i) * 5000;
      f.v[i] = Math.cos(i * 1.7) * 5000;
    }
    const out = new Float32Array(f.density.length);
    advect(f, f.density, out, DT, 300);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(Math.min(...f.density));
    expect(Math.max(...out)).toBeLessThanOrEqual(Math.max(...f.density));
  });

  it("carries density downstream", () => {
    const f = createFogField(24, 16);
    f.density[8 * 24 + 5] = 1;
    f.u.fill(30);
    const out = new Float32Array(f.density.length);
    advect(f, f.density, out, 0.1);
    expect(out[8 * 24 + 8]).toBeCloseTo(1);
    expect(out[8 * 24 + 5]).toBeCloseTo(0);
  });
});

describe("stepFog", () => {
  it("keeps density within 0..1 and finite while being stirred hard", () => {
    const f = createFogField(48, 27);
    for (let i = 0; i < 300; i += 1) {
      refillFog(f, NOISE, i, 2, 0.05);
      partFog(f, 24 + 20 * Math.sin(i), 13, 1e6 * Math.cos(i), -1e6, 7, 5);
      stepFog(f, 0.05, 10, 20);
      expect(f.peak).toBeLessThanOrEqual(1);
    }
    expect([...f.density].every((d) => d >= 0 && d <= 1)).toBe(true);
    expect([...f.u, ...f.v].every(Number.isFinite)).toBe(true);
  });

  it("parts along the path, heaps up beside it, and closes again within 15 s", () => {
    const f = stirred();
    const onPath = 13 * 48 + 28;
    expect(f.density[onPath]).toBeLessThan(0.3);
    expect(Math.max(...f.density)).toBeGreaterThan(0.8);
    for (let i = 0; i < 15 / DT; i += 1) {
      stepFog(f, DT, 10);
      refillFog(f, NOISE, 0, 0.3, DT);
    }
    const rest = createFogField(48, 27);
    refillFog(rest, NOISE, 0, 1000, 1);
    expect(Math.abs(f.density[onPath] - rest.density[onPath])).toBeLessThan(0.15);
  });

  it("curls: a straight push also produces sideways motion", () => {
    const f = createFogField(48, 27);
    partFog(f, 24, 13, 40, 0, 6, 1);
    stepFog(f, DT, 10);
    expect(Math.max(...f.v)).toBeGreaterThan(0.3);
    expect(Math.min(...f.v)).toBeLessThan(-0.3);
  });
});

describe("resting fog", () => {
  it("covers most of the screen, unevenly, and keeps drifting", () => {
    const f = createFogField(96, 54);
    refillFog(f, NOISE, 0, 1000, 1);
    const visible = [...f.density].filter((d) => d > 0.15).length / f.density.length;
    expect(visible).toBeGreaterThan(0.6);
    expect(Math.min(...f.density)).toBeGreaterThanOrEqual(0);
    expect(f.peak).toBeLessThanOrEqual(1);
    const before = f.density.slice();
    refillFog(f, NOISE, 10, 1000, 1);
    expect(sum(f.density.map((d, i) => Math.abs(d - before[i])))).toBeGreaterThan(50);
  });
});

describe("fog legibility", () => {
  // Lightest colours of Frost's page gradient, and the text set directly on it.
  const pages = [[0x14, 0x1c, 0x23], [0x1a, 0x25, 0x2e]];
  const inks = ["#f2f7fa", "#dce8f0", "#c7dae6", "#90a1b9"];

  it("keeps page text at 4.5:1 or better under the densest fog", () => {
    expect(FOG_PEAK_OPACITY).toBeLessThanOrEqual(0.35);
    for (const page of pages) {
      const mixed = page.map((c, i) => c + (FOG_TINT[i] - c) * FOG_PEAK_OPACITY);
      const hex = `#${mixed.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
      for (const ink of inks) expect(contrastRatio(ink, hex)).toBeGreaterThanOrEqual(4.5);
      // The landing's "coming soon" row is set at 70% opacity.
      const dim = [0xc7, 0xda, 0xe6].map((c, i) => Math.round(c * 0.7 + mixed[i] * 0.3));
      const dimHex = `#${dim.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
      expect(contrastRatio(dimHex, hex)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the landing's lighter text readable under its brighter fog", () => {
    // Lightest stops of the hero's sky; its text never uses the greyer inks.
    for (const page of [[0x26, 0x39, 0x48], [0x1c, 0x2d, 0x3b]]) {
      const mixed = page.map((c, i) => c + (FOG_TINT_LANDING[i] - c) * FOG_PEAK_OPACITY);
      const hex = `#${mixed.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("")}`;
      for (const ink of ["#f2f7fa", "#dce8f0", "#c7dae6"]) {
        expect(contrastRatio(ink, hex)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("paints density as alpha only", () => {
    const f = createFogField(8, 8);
    f.density[3] = 1;
    const rgba = new Uint8ClampedArray(8 * 8 * 4);
    paintFog(f, rgba);
    expect([...rgba.slice(12, 16)]).toEqual([...FOG_TINT, 255]);
    expect(rgba[3]).toBe(0);
  });
});

describe("snow around the pointer", () => {
  it("turns flakes opposite ways on each side of the path, and not at rest", () => {
    expect(snowSwirl(400, 0, 0, 1)).toBeGreaterThan(0);
    expect(snowSwirl(400, 0, 0, -1)).toBeLessThan(0);
    expect(snowSwirl(400, 0, 1, 0)).toBeCloseTo(0);
    expect(Math.abs(snowSwirl(0, 0, 0, 1))).toBe(0);
    expect(snowSwirl(1e6, 0, 0, 1)).toBe(1);
  });

  it("glints only near the pointer, and faintly", () => {
    expect(glintAlpha(0, 1, 1)).toBe(0);
    for (let t = 0; t < 10; t += 0.1) {
      const a = glintAlpha(1, t, 0.4);
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(GLINT_MAX);
    }
  });
});

describe("createFogRunner", () => {
  let queue: Map<number, FrameRequestCallback>;
  let now: number;
  const tick = (ms: number) => {
    now += ms;
    const due = [...queue.values()];
    queue.clear();
    for (const cb of due) cb(now);
  };

  beforeEach(() => {
    queue = new Map();
    now = 0;
    let id = 0;
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => {
      id += 1;
      queue.set(id, cb);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (n: number) => queue.delete(n));
    vi.spyOn(performance, "now").mockImplementation(() => now);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: () => {},
      clearRect: () => {},
    } as never);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const moving = () =>
    Object.assign(createForceField(140), { x: 300, y: 300, vx: 500, vy: 0, strength: 1 });

  it("lies there from the first weather step and stops only when reset", () => {
    const fog = createFogRunner(document.createElement("canvas"));
    fog.measure(false);
    expect(queue.size).toBe(0);
    fog.step(DT, null, 0);
    expect(queue.size).toBe(1);
    for (let i = 0; i < 60; i += 1) tick(34);
    expect(queue.size).toBe(1);
    fog.reset();
    expect(queue.size).toBe(0);
  });

  it("clears where the cursor passes and leaves the rest alone", () => {
    const frames: Uint8ClampedArray[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      putImageData: (image: ImageData) => frames.push(image.data.slice()),
      clearRect: () => {},
    } as never);
    const canvas = document.createElement("canvas");
    const fog = createFogRunner(canvas);
    const field = moving();
    fog.measure(false);
    fog.step(DT, field, 0);
    const alphaAt = (x: number, y: number) => {
      const col = Math.round((x / window.innerWidth) * canvas.width);
      const row = Math.round((y / window.innerHeight) * canvas.height);
      return frames[frames.length - 1][(row * canvas.width + col) * 4 + 3];
    };
    for (let i = 0; i < 40; i += 1) {
      field.x = 200 + i * 10;
      tick(34);
    }
    const swept = [400, 480, 560].map((x) => alphaAt(x, 300));
    const away = [400, 480, 560].map((x) => alphaAt(x, 700));
    expect(Math.max(...swept)).toBeLessThan(Math.max(...away) * 0.6);
  });

  it("masks the board column and stops while the page is covered", () => {
    const canvas = document.createElement("canvas");
    const fog = createFogRunner(canvas);
    fog.measure(false, { clearX0: 200, clearX1: 600 });
    expect(canvas.style.maskImage).toContain("transparent 200px");
    fog.step(DT, moving(), 0);
    expect(queue.size).toBe(1);
    fog.measure(true);
    expect(queue.size).toBe(0);
    fog.step(DT, moving(), 0);
    expect(queue.size).toBe(0);
  });
});
