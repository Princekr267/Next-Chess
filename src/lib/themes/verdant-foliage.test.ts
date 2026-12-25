import { describe, expect, it } from "vitest";
import {
  generateLantern,
  generateLeaf,
  LANTERN,
  lanternHalfWidth,
  type LeafKind,
} from "./verdant-foliage";

const KINDS: LeafKind[] = ["taro", "lance", "split"];
const leaf = (seed: string, kind: LeafKind = "taro") =>
  generateLeaf(seed, { kind, length: 200, width: 150 });

describe("generateLeaf", () => {
  it("is deterministic per seed and varies between seeds and kinds", () => {
    expect(leaf("a")).toEqual(leaf("a"));
    expect(leaf("a").outline).not.toBe(leaf("b").outline);
    expect(new Set(KINDS.map((k) => leaf("a", k).outline)).size).toBe(3);
  });

  it.each(KINDS)("draws finite, closed %s geometry", (kind) => {
    const g = leaf("a", kind);
    expect(g.outline.endsWith("Z")).toBe(true);
    expect(g.shadeHalf.endsWith("Z")).toBe(true);
    expect(JSON.stringify(g)).not.toMatch(/NaN|Infinity|null/);
    expect(g.tip[1]).toBe(200);
  });

  it("bakes placement into the path", () => {
    const g = generateLeaf("a", {
      kind: "lance", length: 100, width: 40, bend: 0,
      place: { x: 10, y: 20, rotationDeg: 90 },
    });
    expect(g.tip[0]).toBeCloseTo(-90);
    expect(g.tip[1]).toBeCloseTo(20);
  });
});

describe("lantern", () => {
  it("bulges at the middle and narrows to its rims", () => {
    expect(lanternHalfWidth(0)).toBe(LANTERN.rx);
    expect(lanternHalfWidth(LANTERN.cut)).toBeLessThan(LANTERN.rx * 0.75);
    expect(lanternHalfWidth(-20)).toBe(lanternHalfWidth(20));
  });

  it("draws the requested ribs and hoops deterministically", () => {
    const g = generateLantern("x", 9, 7);
    expect(g.ribs.match(/M/g)).toHaveLength(9);
    expect(g.hoops.match(/M/g)).toHaveLength(7);
    expect(g).toEqual(generateLantern("x", 9, 7));
    expect(JSON.stringify(g)).not.toMatch(/NaN|Infinity/);
  });
});
