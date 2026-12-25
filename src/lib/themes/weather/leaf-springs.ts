/**
 * Damped springs for Verdant's nearest leaves. Pure apart from writing into its
 * own pre-allocated arrays. Critical damping: leaves settle without a bounce.
 */
import { WIND_MAX, type ForceField } from "./weather-core";

export const MAX_SPRING_LEAVES = 12;
/** Natural frequency (rad/s): settles in roughly one second. */
export const LEAF_OMEGA = 5.5;
export const LEAF_MAX_TURN_DEG = 9;
export const LEAF_MAX_SHIFT_PX = 14;
const POINTER_REACH_PX = 170;

export interface LeafSprings {
  count: number;
  /** Stem position and unit direction toward the tip, in viewport px. */
  stemX: Float32Array;
  stemY: Float32Array;
  dirX: Float32Array;
  dirY: Float32Array;
  length: Float32Array;
  /** Offsets from rest: degrees and px, each with a velocity. */
  turn: Float32Array;
  turnV: Float32Array;
  shiftX: Float32Array;
  shiftXV: Float32Array;
  shiftY: Float32Array;
  shiftYV: Float32Array;
}

export function createLeafSprings(count: number): LeafSprings {
  const n = Math.min(count, MAX_SPRING_LEAVES);
  const make = () => new Float32Array(n);
  return {
    count: n,
    stemX: make(), stemY: make(), dirX: make(), dirY: make(), length: make(),
    turn: make(), turnV: make(),
    shiftX: make(), shiftXV: make(), shiftY: make(), shiftYV: make(),
  };
}

/** Exact critically damped step, so it stays stable at any frame time. */
export function settle(
  value: Float32Array,
  velocity: Float32Array,
  i: number,
  target: number,
  dtSec: number,
  omega: number = LEAF_OMEGA,
): void {
  const d = value[i] - target;
  const j = velocity[i] + omega * d;
  const decay = Math.exp(-omega * dtSec);
  value[i] = target + (d + j * dtSec) * decay;
  velocity[i] = (velocity[i] - omega * j * dtSec) * decay;
}

const clamp = (v: number, max: number) => Math.max(-max, Math.min(max, v));

/** `field` is null on touch devices, where leaves answer to wind alone. */
export function stepLeafSprings(
  s: LeafSprings,
  dtSec: number,
  field: ForceField | null,
  wind: number,
): void {
  for (let i = 0; i < s.count; i += 1) {
    const dirX = s.dirX[i];
    const dirY = s.dirY[i];
    const gust = clamp(wind / WIND_MAX, 1);
    // Torque of a sideways wind on a blade pointing along (dirX, dirY).
    let turn = -dirY * gust * 5;
    let shiftX = gust * 5;
    let shiftY = 0;

    if (field && field.strength > 0.001) {
      // Nearest point on the blade to the pointer.
      const along = Math.max(
        0,
        Math.min(
          s.length[i],
          (field.x - s.stemX[i]) * dirX + (field.y - s.stemY[i]) * dirY,
        ),
      );
      const dx = s.stemX[i] + dirX * along - field.x;
      const dy = s.stemY[i] + dirY * along - field.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const f = field.falloff(dist, POINTER_REACH_PX) * field.strength;
      if (f > 0) {
        // Softened direction: passing over the midrib must not flip the push.
        const soft = 1 / (dist + 24);
        const pushX = dx * soft + clamp(field.vx / 900, 1) * 0.6;
        const pushY = dy * soft + clamp(field.vy / 900, 1) * 0.6;
        turn += (dirX * pushY - dirY * pushX) * f * 9;
        shiftX += pushX * f * 12;
        shiftY += pushY * f * 12;
      }
    }

    settle(s.turn, s.turnV, i, clamp(turn, LEAF_MAX_TURN_DEG), dtSec);
    settle(s.shiftX, s.shiftXV, i, clamp(shiftX, LEAF_MAX_SHIFT_PX), dtSec);
    settle(s.shiftY, s.shiftYV, i, clamp(shiftY, LEAF_MAX_SHIFT_PX), dtSec);
  }
}

/** Index of the leaf whose blade a drop crossed while falling, or -1. */
export function leafUnderDrop(s: LeafSprings, x: number, prevY: number, y: number): number {
  for (let i = 0; i < s.count; i += 1) {
    const spanX = s.dirX[i] * s.length[i];
    if (Math.abs(spanX) < 24) continue; // Hanging blades shed drops.
    const t = (x - s.stemX[i]) / spanX;
    if (t < 0.12 || t > 0.95) continue;
    const bladeY = s.stemY[i] + s.dirY[i] * s.length[i] * t;
    if (prevY < bladeY && y >= bladeY) return i;
  }
  return -1;
}

/** Small downward impulse, larger for nearer drops. */
export function dipLeaf(s: LeafSprings, i: number, depth: number): void {
  const weight = depth === 2 ? 1 : 0.6;
  s.turnV[i] += s.dirX[i] * 16 * weight;
  s.shiftYV[i] += 26 * weight;
}
