import { describe, expect, it } from "vitest";
import { growBolt } from "./lightning";
import { createRandom } from "./weather-core";

describe("growBolt", () => {
  it("runs from the sky downward with a few side branches", () => {
    for (let seed = 1; seed <= 60; seed += 1) {
      const { channel, branches } = growBolt(createRandom(seed));
      const points = channel.slice(1).split("L").map((p) => p.split(" ").map(Number));
      expect(points[0][1]).toBe(0);
      expect(points[points.length - 1][1]).toBeGreaterThan(70);
      expect(points.flat().every(Number.isFinite)).toBe(true);
      expect(branches.length).toBeGreaterThanOrEqual(2);
      expect(branches.length).toBeLessThanOrEqual(4);
    }
  });

  it("never draws the same strike twice in a row", () => {
    const rand = createRandom(9);
    expect(growBolt(rand).channel).not.toBe(growBolt(rand).channel);
  });
});
