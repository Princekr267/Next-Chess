import { describe, expect, it } from "vitest";
import { growIceSheet } from "./ice-cracks";

describe("growIceSheet", () => {
  it("is repeatable per seed and different for every seed", () => {
    expect(growIceSheet(5)).toEqual(growIceSheet(5));
    const firsts = [1, 2, 3, 4, 5].map((s) => JSON.stringify(growIceSheet(s).cracks[0].points[1]));
    expect(new Set(firsts).size).toBe(5);
  });

  it("stays bounded and finite for any seed", () => {
    for (let seed = 0; seed < 60; seed += 1) {
      const { cracks, bubbles } = growIceSheet(seed * 7717);
      expect(cracks.length).toBeGreaterThan(20);
      expect(cracks.length).toBeLessThanOrEqual(170);
      expect(bubbles.length).toBeLessThan(320);
      for (const c of cracks) {
        expect(c.points.length).toBeLessThan(110);
        expect(c.points.flat().every((v) => v > -0.2 && v < 1.2)).toBe(true);
      }
    }
  });

  it("does not repeat: headings and lengths are spread out", () => {
    const main = growIceSheet(91).cracks.filter((c) => c.order === 0);
    const lengths = main.map((c) => c.points.length);
    expect(Math.max(...lengths) / Math.min(...lengths)).toBeGreaterThan(1.2);
    expect(main.length).toBeGreaterThanOrEqual(6);
  });
});
