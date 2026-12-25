import { createGroundRunner, type GroundLayout } from "../ground/ground-runner";
import { DRIFT_MIN_WIDTH, DRIFT_UNIFORM, driftHeight, FOOTER_DRIFTS } from "../weather/snow-drift";
import { createSnowSpray } from "./snow-spray";
import { DENT_SLOTS, SNOWFIELD_FRAGMENT } from "./snowfield-shader";

/** How quickly the light under the pointer comes and goes (1/s). */
const TOUCH_SETTLE = 5;
/** Seconds of stillness before it fades. */
const TOUCH_HOLD_S = 1.4;
/** Seconds a dent stays open, and seconds until new snow has filled it. */
const DENT_OPEN_S = 7;
const DENT_GONE_S = 20;
/** Seconds until a knocked-off cap of snow is back. */
const CAP_BACK_S = 24;
/** Pointer speed (px/s) that kicks up a little powder, and the pause between kicks. */
const BRUSH_SPEED = 700;
const BRUSH_GAP_MS = 90;
const PHONE_PX = 640;

/** Wind strength, 0..1: long lulls with a few stronger breaths. */
export function gustAt(time: number): number {
  const wave = Math.sin(time * 0.31) * 0.5 + Math.sin(time * 0.13 + 1.7) * 0.35 + Math.sin(time * 0.83 + 0.4) * 0.15;
  const t = Math.max(0, Math.min(1, (wave + 0.55) / 1.4));
  return t * t * (3 - 2 * t);
}

/** How deep a dent is, 0..1, `age` seconds after it was made. */
export function dentDepth(age: number): number {
  const fill = Math.max(0, Math.min(1, (age - DENT_OPEN_S) / (DENT_GONE_S - DENT_OPEN_S)));
  return (1 - Math.exp(-age * 16)) * (1 - fill * fill * (3 - 2 * fill));
}

export interface SnowfieldRunner {
  setRunning: (running: boolean) => void;
  touch: (x: number, y: number) => void;
  /** A click. Ignored where there is no snow, or while the scene is still. */
  press: (x: number, y: number) => void;
  dispose: () => void;
}

/** Frost's snowfield. Returns null without WebGL. */
export function createSnowfieldRunner(canvas: HTMLCanvasElement, readLayout: () => GroundLayout): SnowfieldRunner | null {
  // Starts in a gust, so the still picture has powder on the move.
  let time = 5;
  let blow = 3;
  let layout = readLayout();
  const touch = { x: -1e4, y: -1e4, strength: 0, age: Infinity };
  const dents = Array.from({ length: DENT_SLOTS }, () => ({ x: 0, y: 0, radius: 1, age: Infinity }));
  const dentValues = new Float32Array(DENT_SLOTS * 4);
  const capAge = { pawn: Infinity, rook: Infinity };
  let nextDent = 0;
  let lastBrush = 0;
  let lastMove = 0;

  const rise = () => layout.shore + layout.calm;
  const span = () => Math.max(DRIFT_MIN_WIDTH, canvas.clientWidth);
  /** Top of the snow at `x`, in canvas px. `drift` picks one; otherwise the highest you can click. */
  const snowTop = (x: number, drift?: 0 | 1 | 2) => {
    const heights = (drift === undefined ? [1, 2] : [drift]).map((i) => driftHeight(FOOTER_DRIFTS[i], x / span()));
    return rise() * (1 - Math.max(...heights));
  };
  const piece = (kind: "pawn" | "rook") => {
    const small = canvas.clientWidth < PHONE_PX;
    const x = canvas.clientWidth * (kind === "pawn" ? 0.15 : small ? 0.84 : 0.9);
    const height = (kind === "pawn" ? 78 : 92) * (small ? 0.74 : 1);
    return { x, y: snowTop(x, 2) + height * 0.2, height };
  };
  const cap = (age: number) => (age === Infinity ? 1 : Math.max(0, Math.min(1, (age - CAP_BACK_S * 0.4) / (CAP_BACK_S * 0.6))));

  const runner = createGroundRunner(canvas, () => (layout = readLayout()), {
    fragment: SNOWFIELD_FRAGMENT,
    maxRatio: 1.5,
    step: (dt) => {
      time += dt;
      blow += dt * (0.08 + 0.36 * gustAt(time));
      touch.age += dt;
      capAge.pawn += dt;
      capAge.rook += dt;
      for (const dent of dents) dent.age += dt;
      const target = touch.age < TOUCH_HOLD_S ? 1 : 0;
      touch.strength += (target - touch.strength) * (1 - Math.exp(-TOUCH_SETTLE * dt));
    },
    uniforms: () => {
      dents.forEach((d, i) => dentValues.set([d.x, d.y, d.radius, d.age < DENT_GONE_S ? dentDepth(d.age) : 0], i * 4));
      const pawn = piece("pawn");
      const rook = piece("rook");
      return {
        uTime: time,
        uBlow: blow,
        uGust: gustAt(time),
        uTouch: [touch.x, touch.y, touch.strength],
        uCrest: DRIFT_UNIFORM,
        uDents: dentValues,
        uPawn: new Float32Array([pawn.x, pawn.y, pawn.height, cap(capAge.pawn)]),
        uRook: new Float32Array([rook.x, rook.y, rook.height, cap(capAge.rook)]),
        uSpan: span(),
        uRise: rise(),
      };
    },
  });
  if (!runner) return null;
  const spray = createSnowSpray(canvas, () => 14 + 60 * gustAt(time));

  return {
    setRunning: runner.setRunning,
    dispose: () => {
      spray?.dispose();
      runner.dispose();
    },
    touch: (x, y) => {
      if (!runner.isRunning()) return;
      const now = performance.now();
      const speed = Math.hypot(x - touch.x, y - touch.y) / Math.max(1, now - lastMove) * 1000;
      const top = snowTop(x);
      lastMove = now;
      Object.assign(touch, { x, y, age: 0 });
      if (speed > BRUSH_SPEED && speed < 1e4 && now - lastBrush > BRUSH_GAP_MS && y > top && y < rise()) {
        lastBrush = now;
        spray?.burst(x, y, 0.12);
      }
    },
    press: (x, y) => {
      if (!runner.isRunning()) return;
      for (const kind of ["pawn", "rook"] as const) {
        const at = piece(kind);
        const hit = Math.abs(x - at.x) < at.height * 0.34 && y < at.y - at.height * 0.2 && y > at.y - at.height * 1.1;
        if (!hit) continue;
        // Knock the snow off its head.
        if (cap(capAge[kind]) > 0.4) {
          spray?.burst(at.x, at.y - at.height * 0.95, 0.5);
          capAge[kind] = 0;
        } else spray?.burst(x, y, 0.15);
        return;
      }
      if (y < snowTop(x) - 3 || x < 0 || x > canvas.clientWidth) return;
      // Nearer snow is closer to the eye, so it opens wider.
      const near = Math.max(0, Math.min(1, (y - snowTop(x, 1)) / 90));
      dents[nextDent] = { x, y, radius: (17 + 15 * near) * (0.9 + Math.random() * 0.25), age: 0 };
      nextDent = (nextDent + 1) % DENT_SLOTS;
      spray?.burst(x, y, 1);
    },
  };
}
