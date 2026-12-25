import { describe, expect, it } from "vitest";
import { createRandom } from "../weather/weather-core";
import { stepGrain, throwSnow } from "./snow-spray";
import { dentDepth } from "./snowfield-runner";

describe("thrown snow", () => {
  it("goes up from where you clicked, and a brush throws less than a click", () => {
    const hit = throwSnow(200, 90, 1, createRandom(3));
    expect(hit.every((g) => g.vy < 0 && Math.abs(g.x - 200) < 30 && g.y <= 90)).toBe(true);
    expect(throwSnow(200, 90, 0.12, createRandom(3)).length).toBeLessThan(hit.length / 4);
  });

  it("all comes down again within a few seconds, close to where it left", () => {
    let grains = throwSnow(200, 90, 1, createRandom(8));
    const clumps = grains.filter((g) => g.kind === "clump");
    for (let t = 0; t < 3.2; t += 1 / 60) grains = grains.filter((g) => stepGrain(g, 1 / 60, 40));
    expect(grains).toHaveLength(0);
    for (const clump of clumps) {
      expect(clump.y).toBeGreaterThanOrEqual(clump.floor);
      expect(Math.abs(clump.x - 200)).toBeLessThan(420);
    }
  });
});

describe("dentDepth", () => {
  it("opens at once, stays for a while, then fills in without a jump", () => {
    expect(dentDepth(0)).toBe(0);
    expect(dentDepth(0.3)).toBeGreaterThan(0.95);
    expect(dentDepth(6)).toBeGreaterThan(0.95);
    expect(dentDepth(20)).toBe(0);
    for (let age = 1; age < 20; age += 0.05) expect(Math.abs(dentDepth(age + 0.05) - dentDepth(age))).toBeLessThan(0.02);
  });
});
