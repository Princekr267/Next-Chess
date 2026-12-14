import { describe, expect, it } from "vitest";
import { sampleSnowRidgeHeights, snowRidge } from "./snow-ridge";

describe("snowRidge procedural tileable snow cap generator", () => {
  it("is deterministic for identical seed and options", () => {
    const a = snowRidge("next-chess-ledge", { periodPx: 640, minH: 2, maxH: 9 });
    const b = snowRidge("next-chess-ledge", { periodPx: 640, minH: 2, maxH: 9 });
    const c = snowRidge("other-ledge", { periodPx: 640, minH: 2, maxH: 9 });

    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("wraps seamlessly (start height equals end height within epsilon) with all heights in bounds", () => {
    const minH = 2;
    const maxH = 9;
    const heights = sampleSnowRidgeHeights("next-chess-ledge", {
      periodPx: 640,
      minH,
      maxH,
    });

    expect(heights.length).toBeGreaterThanOrEqual(17);
    expect(heights.length).toBeLessThanOrEqual(129);
    expect(Math.abs(heights[0] - heights[heights.length - 1])).toBeLessThanOrEqual(0.001);

    for (const h of heights) {
      expect(Number.isFinite(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(minH - 0.001);
      expect(h).toBeLessThanOrEqual(maxH + 0.001);
    }
  });

  it("never outputs NaN/Infinity and keeps SVG path vertex count bounded", () => {
    const d = snowRidge("next-chess-ledge", { periodPx: 640, minH: 2, maxH: 9 });
    expect(d).not.toMatch(/NaN|Infinity|undefined/);

    const points = d.match(/[ML]\s*-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?/g) ?? [];
    expect(points.length).toBeLessThanOrEqual(140);
    expect(points.length).toBeGreaterThanOrEqual(18);
  });
});
