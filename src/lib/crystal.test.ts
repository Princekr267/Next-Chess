import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import {
  checkCrackPaths,
  crystal,
  extractCrystalVertices,
  findCheckedKingSquare,
  squareToBoardCenter,
} from "./crystal";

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

  it("locates checked king square, maps orientation centers, and generates deterministic crack paths", () => {
    const startGame = new Chess();
    expect(findCheckedKingSquare(startGame)).toBeNull();

    // Scholar's mate precursor check on e8 after Bxf7+
    const checkGame = new Chess("rnbqkbnr/pppp1Bpp/8/4p3/4P3/8/PPPP1PPP/RNBQK1NR b KQkq - 0 2");
    expect(findCheckedKingSquare(checkGame)).toBe("e8");

    expect(squareToBoardCenter("e8", "white")).toEqual({ x: 450, y: 50 });
    expect(squareToBoardCenter("e8", "black")).toEqual({ x: 350, y: 750 });
    expect(squareToBoardCenter("a1", "white")).toEqual({ x: 50, y: 750 });

    const c1 = checkCrackPaths("e8:1", 450, 50);
    const c2 = checkCrackPaths("e8:1", 450, 50);
    expect(c1).toEqual(c2);
    expect(c1.length).toBeGreaterThanOrEqual(6);
    for (const seg of c1) {
      expect(seg.length).toBeGreaterThan(0);
      expect(seg.d).not.toMatch(/NaN|undefined/);
    }
  });
});
