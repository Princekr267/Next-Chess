import { createGroundRunner, type GroundLayout } from "../ground/ground-runner";
import { LAKE_FRAGMENT } from "./lake-shader";

/** How quickly the light under the pointer comes and goes (1/s). */
const TOUCH_SETTLE = 5;
/** Seconds of stillness before it fades. */
const TOUCH_HOLD_S = 1.4;

/** Wind strength, 0..1: long lulls with a few stronger breaths. */
export function gustAt(time: number): number {
  const wave = Math.sin(time * 0.31) * 0.5 + Math.sin(time * 0.13 + 1.7) * 0.35 + Math.sin(time * 0.83 + 0.4) * 0.15;
  const t = Math.max(0, Math.min(1, (wave + 0.55) / 1.4));
  return t * t * (3 - 2 * t);
}

export interface LakeRunner {
  setRunning: (running: boolean) => void;
  touch: (x: number, y: number) => void;
  dispose: () => void;
}

/** Frost's frozen lake. Returns null without WebGL. */
export function createLakeRunner(canvas: HTMLCanvasElement, readLayout: () => GroundLayout): LakeRunner | null {
  // Starts in a gust, so the still picture has snow on the move.
  let time = 5;
  let drift = 3;
  const touch = { x: -1e4, y: -1e4, strength: 0, age: Infinity };

  const runner = createGroundRunner(canvas, readLayout, {
    fragment: LAKE_FRAGMENT,
    step: (dt) => {
      time += dt;
      drift += dt * (0.1 + 0.5 * gustAt(time));
      touch.age += dt;
      const target = touch.age < TOUCH_HOLD_S ? 1 : 0;
      touch.strength += (target - touch.strength) * (1 - Math.exp(-TOUCH_SETTLE * dt));
    },
    uniforms: () => ({ uTime: time, uDrift: drift, uGust: gustAt(time), uTouch: [touch.x, touch.y, touch.strength] }),
  });
  if (!runner) return null;

  return {
    setRunning: runner.setRunning,
    dispose: runner.dispose,
    touch: (x, y) => {
      if (!runner.isRunning()) return;
      touch.x = x;
      touch.y = y;
      touch.age = 0;
    },
  };
}
