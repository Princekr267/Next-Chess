import { createGroundRunner, type GroundLayout } from "../ground/ground-runner";
import type { RainLook } from "../weather/storm";
import { POND_FRAGMENT, POND_RINGS } from "./pond-shader";

/** A pointer leaves one ring per this much travel, like a finger trailed in water. */
const RING_EVERY_PX = 46;
const RING_LIFE_S = 1.9;
/** How quickly the pond follows the rain slider (1/s). */
const SETTLE = 1.6;

export interface PondRunner {
  setRain: (look: RainLook) => void;
  setRunning: (running: boolean) => void;
  touch: (x: number, y: number) => void;
  dispose: () => void;
}

/** Share of the pond's cells that carry a raindrop. */
export function rainShare(density: number): number {
  return Math.min(0.85, 0.1 + density * 0.3);
}

/** Verdant's pond. Returns null without WebGL. */
export function createPondRunner(
  canvas: HTMLCanvasElement,
  readLayout: () => GroundLayout,
  firstRain: RainLook,
): PondRunner | null {
  let target = firstRain;
  const look = { ...firstRain };
  // Start mid-flow, so the first still picture already has rings and drift.
  let time = 23.4;
  let drift = 9;
  const rings = new Float32Array(POND_RINGS * 4);
  let nextRing = 0;
  let lastX = -1e4;
  let lastY = -1e4;

  const runner = createGroundRunner(canvas, readLayout, {
    fragment: POND_FRAGMENT,
    step: (dt) => {
      const settle = 1 - Math.exp(-SETTLE * dt);
      look.density += (target.density - look.density) * settle;
      look.fall += (target.fall - look.fall) * settle;
      look.wind += (target.wind - look.wind) * settle;
      time += dt;
      // Harder rain feeds a faster current.
      drift += dt * 0.55 * look.fall * look.fall;
      for (let i = 0; i < rings.length; i += 4) {
        rings[i + 2] += dt;
        const left = 1 - rings[i + 2] / RING_LIFE_S;
        rings[i + 3] = rings[i + 3] > 0 && left > 0 ? left * left : 0;
      }
    },
    uniforms: () => ({ uTime: time, uDrift: drift, uRain: rainShare(look.density), uWind: look.wind, uRings: rings }),
  });
  if (!runner) return null;

  return {
    setRunning: runner.setRunning,
    dispose: runner.dispose,
    setRain: (next) => {
      target = next;
      if (runner.isRunning()) return;
      Object.assign(look, next);
      runner.draw();
    },
    touch: (x, y) => {
      if (!runner.isRunning() || Math.hypot(x - lastX, y - lastY) < RING_EVERY_PX) return;
      lastX = x;
      lastY = y;
      rings.set([x, y, 0, 1], nextRing * 4);
      nextRing = (nextRing + 1) % POND_RINGS;
    },
  };
}
