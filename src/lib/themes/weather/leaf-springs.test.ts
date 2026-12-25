import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createLeafSprings,
  dipLeaf,
  leafUnderDrop,
  LEAF_MAX_TURN_DEG,
  settle,
  stepLeafSprings,
} from "./leaf-springs";
import { getWeatherCompanions, registerWeatherCompanion } from "./weather-companions";
import { createForceField, naturalWind, WIND_MAX } from "./weather-core";

const DT = 1 / 30;

/** One leaf growing right from (100, 200), 300 px long. */
function oneLeaf() {
  const s = createLeafSprings(1);
  s.stemX[0] = 100;
  s.stemY[0] = 200;
  s.dirX[0] = 1;
  s.length[0] = 300;
  return s;
}

describe("leaf springs", () => {
  it.each([1 / 45, 1 / 30, 1 / 10])("settles without crossing rest (dt %f)", (dt) => {
    const value = new Float32Array([6]);
    const velocity = new Float32Array(1);
    let previous = 6;
    for (let t = 0; t < 2; t += dt) {
      settle(value, velocity, 0, 0, dt);
      expect(value[0]).toBeGreaterThanOrEqual(0);
      expect(value[0]).toBeLessThanOrEqual(previous);
      previous = value[0];
    }
    expect(value[0]).toBeLessThan(0.02);
  });

  it("dips once when a drop lands, then returns to rest with no rebound", () => {
    const s = oneLeaf();
    dipLeaf(s, 0, 2);
    let peak = 0;
    for (let i = 0; i < 75; i += 1) {
      stepLeafSprings(s, DT, null, 0);
      peak = Math.max(peak, s.turn[0]);
      expect(s.turn[0]).toBeGreaterThanOrEqual(-1e-6);
    }
    expect(peak).toBeGreaterThan(0.4);
    expect(peak).toBeLessThan(3);
    expect(Math.abs(s.turn[0])).toBeLessThan(0.02);
  });

  it("bends away from the pointer within its limit, and ignores a distant one", () => {
    const field = Object.assign(createForceField(), { x: 300, y: 230, strength: 1, vy: -900 });
    const s = oneLeaf();
    for (let i = 0; i < 60; i += 1) stepLeafSprings(s, DT, field, 0);
    expect(s.turn[0]).toBeLessThan(-0.5);
    expect(Math.abs(s.turn[0])).toBeLessThanOrEqual(LEAF_MAX_TURN_DEG);
    field.y = 900;
    for (let i = 0; i < 90; i += 1) stepLeafSprings(s, DT, field, 0);
    expect(Math.abs(s.turn[0])).toBeLessThan(0.05);
  });

  it("answers wind when there is no pointer", () => {
    const s = oneLeaf();
    for (let i = 0; i < 60; i += 1) stepLeafSprings(s, DT, null, WIND_MAX);
    expect(s.shiftX[0]).toBeGreaterThan(3);
  });

  it("finds the leaf a drop crossed, once", () => {
    const s = oneLeaf();
    expect(leafUnderDrop(s, 250, 190, 210)).toBe(0);
    expect(leafUnderDrop(s, 250, 210, 230)).toBe(-1);
    expect(leafUnderDrop(s, 600, 190, 210)).toBe(-1);
  });

  it("never drives more than 12 leaves", () => {
    expect(createLeafSprings(40).count).toBe(12);
  });
});

describe("naturalWind", () => {
  it("drifts smoothly, gusts now and then, and stays in range", () => {
    let gusts = 0;
    let previous = naturalWind(0);
    for (let t = DT; t < 600; t += DT) {
      const w = naturalWind(t);
      expect(Math.abs(w)).toBeLessThanOrEqual(WIND_MAX);
      expect(Math.abs(w - previous)).toBeLessThan(8);
      if (Math.abs(w) > 60 && Math.abs(previous) <= 60) gusts += 1;
      previous = w;
    }
    expect(gusts).toBeGreaterThan(20);
    expect(gusts).toBeLessThan(110);
  });
});

describe("weather companions", () => {
  afterEach(() => expect(getWeatherCompanions().size).toBe(0));

  it("resets a companion when it leaves", () => {
    const reset = vi.fn();
    const leave = registerWeatherCompanion({ measure() {}, step() {}, hit: () => false, reset });
    expect(getWeatherCompanions().size).toBe(1);
    leave();
    expect(reset).toHaveBeenCalledTimes(1);
  });
});
