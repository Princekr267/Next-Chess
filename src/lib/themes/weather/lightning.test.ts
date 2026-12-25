import { describe, expect, it } from "vitest";
import { growStrike } from "./lightning";
import { createRandom } from "./weather-core";

describe("growStrike", () => {
  it("runs from above the screen down toward the ground, with branches", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const { arcs } = growStrike(createRandom(seed), 400, 1440, 900);
      const [main, ...branches] = arcs;
      expect(main.points[0][1]).toBeLessThan(0);
      expect(main.points[main.points.length - 1][1]).toBeGreaterThan(900);
      expect(arcs.flatMap((a) => a.points).flat().every(Number.isFinite)).toBe(true);
      expect(branches.length).toBeGreaterThanOrEqual(5);
      expect(branches.length).toBeLessThanOrEqual(60);
    }
  });

  it("makes every branch thinner, dimmer and rooted on another arc", () => {
    const { arcs } = growStrike(createRandom(4), 300, 1280, 800);
    const [main, ...branches] = arcs;
    for (const arc of branches) {
      expect(arc.width).toBeLessThan(main.width);
      expect(arc.light).toBeLessThan(main.light);
      expect(arcs.some((other) => other !== arc && other.points.includes(arc.points[0]))).toBe(true);
      expect(arc.points[arc.points.length - 1][1]).toBeGreaterThan(arc.points[0][1]);
    }
  });

  it("never draws the same strike twice in a row", () => {
    const rand = createRandom(9);
    const grow = () => growStrike(rand, 400, 1440, 900).arcs[0].points;
    expect(grow()).not.toEqual(grow());
  });
});
