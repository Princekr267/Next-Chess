import { describe, expect, it } from "vitest";
import { bladeProfile, shadeBlade, type BladeImage, type BladeKind, type BladeSpec } from "./blade-shader";

const KINDS: BladeKind[] = ["taro", "banana", "fern"];

function paint(over: Partial<BladeSpec> = {}): BladeImage {
  const job = shadeBlade({
    seed: 7, kind: "taro", length: 90, width: 60, light: [0.7, -0.7], sky: [0, -1],
    glow: 0.8, haze: 0, tone: 1, blur: 0, beads: 6, ...over,
  });
  let step = job.next();
  while (!step.done) step = job.next();
  return step.value;
}
const alphaAt = (b: BladeImage, x: number, y: number) => b.colour[(y * b.width + x) * 4 + 3];
const brightness = (b: BladeImage) => {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < b.colour.length; i += 4) {
    if (b.colour[i + 3] < 200) continue;
    sum += b.colour[i] + b.colour[i + 1] + b.colour[i + 2];
    n += 1;
  }
  return sum / n;
};

describe("bladeProfile", () => {
  it.each(KINDS)("%s stays within its width and closes at the tip", (kind) => {
    for (let t = -0.2; t <= 1.05; t += 0.01) {
      const w = bladeProfile(kind, t);
      expect(w).toBeGreaterThanOrEqual(0);
      expect(w).toBeLessThanOrEqual(1.1);
    }
    expect(bladeProfile(kind, 1)).toBe(0);
  });
});

describe("shadeBlade", () => {
  it.each(KINDS)("paints a solid %s blade with clear corners", (kind) => {
    const b = paint({ kind });
    expect(b.colour).toHaveLength(b.width * b.height * 4);
    expect(alphaAt(b, 0, 0)).toBe(0);
    expect(alphaAt(b, b.width - 1, b.height - 1)).toBe(0);
    // The stalk of a small fern is thinner than a pixel.
    expect(alphaAt(b, Math.floor(b.width / 2), b.stemRow + 40)).toBeGreaterThan(kind === "fern" ? 120 : 200);
  });

  it("is repeatable per seed and differs between seeds", () => {
    expect(paint()).toEqual(paint());
    expect(paint({ seed: 8 }).colour).not.toEqual(paint().colour);
  });

  it("is brighter close to the lantern", () => {
    expect(brightness(paint({ glow: 1 }))).toBeGreaterThan(brightness(paint({ glow: 0.2 })) * 1.2);
  });

  it("softens the outline of out-of-focus blades", () => {
    const soft = (b: BladeImage) => {
      let n = 0;
      for (let i = 3; i < b.colour.length; i += 4) if (b.colour[i] > 20 && b.colour[i] < 235) n += 1;
      return n;
    };
    expect(soft(paint({ blur: 5 }))).toBeGreaterThan(soft(paint()) * 3);
  });
});
