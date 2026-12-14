import { describe, expect, it } from "vitest";
import { crystal, extractCrystalVertices } from "./crystal";

describe("crystal generator (6-fold rotational & mirror symmetry)", () => {
  it("is deterministic for identical seed and options", () => {
    const a = crystal("winter-king", { arms: 6, depth: 2 });
    const b = crystal("winter-king", { arms: 6, depth: 2 });
    const c = crystal("other-seed", { arms: 6, depth: 2 });

    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  it("maps every vertex onto another vertex under 60-degree rotation within epsilon", () => {
    const pathData = crystal("next-chess-symmetry", { arms: 6, depth: 3 });
    const vertices = extractCrystalVertices(pathData);
    expect(vertices.length).toBeGreaterThan(24);

    const cos60 = Math.cos(Math.PI / 3);
    const sin60 = Math.sin(Math.PI / 3);
    const epsilon = 0.01;

    for (const v of vertices) {
      const rx = v.x * cos60 - v.y * sin60;
      const ry = v.x * sin60 + v.y * cos60;
      const hasMatch = vertices.some(
        (candidate) =>
          Math.hypot(candidate.x - rx, candidate.y - ry) <= epsilon,
      );
      expect(hasMatch).toBe(true);
    }
  });

  it("keeps vertex count strictly bounded even for large depth inputs", () => {
    const d1 = extractCrystalVertices(crystal("a", { arms: 6, depth: 1 }));
    const d2 = extractCrystalVertices(crystal("a", { arms: 6, depth: 2 }));
    const d3 = extractCrystalVertices(crystal("a", { arms: 6, depth: 3 }));
    const dOver = extractCrystalVertices(crystal("a", { arms: 6, depth: 99 }));

    expect(d1.length).toBeLessThanOrEqual(80);
    expect(d2.length).toBeLessThanOrEqual(110);
    expect(d3.length).toBeLessThanOrEqual(140);
    expect(dOver.length).toBe(d3.length);
  });
});
