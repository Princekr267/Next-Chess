import { describe, expect, it } from "vitest";
import { snowDriftWind } from "./weather-core";

describe("snowDriftWind", () => {
  it("wanders slowly both ways and stays gentle", () => {
    const samples = Array.from({ length: 6000 }, (_, i) => snowDriftWind(i / 20));
    expect(Math.max(...samples)).toBeGreaterThan(8);
    expect(Math.min(...samples)).toBeLessThan(-8);
    expect(Math.max(...samples.map(Math.abs))).toBeLessThanOrEqual(20);
    samples.slice(1).forEach((w, i) => expect(Math.abs(w - samples[i])).toBeLessThan(0.3));
  });
});
