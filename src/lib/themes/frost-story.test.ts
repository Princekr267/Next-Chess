import { describe, expect, it } from "vitest";
import {
  frostActiveTierIndex,
  frostGaugeFill,
  frostTileOpacity,
  frostVeilOpacity,
} from "./frost-story";

describe("frost story math", () => {
  it("clears the frosted window veil monotonically from P = 0 to 0.6", () => {
    expect(frostVeilOpacity(0)).toBeCloseTo(0.46);
    expect(frostVeilOpacity(0.3)).toBeCloseTo(0.25);
    expect(frostVeilOpacity(0.6)).toBeCloseTo(0.04);
    expect(frostVeilOpacity(1)).toBeCloseTo(0.04);
  });

  it("fills the etched frost gauge across the 5 bot tiers", () => {
    expect(frostGaugeFill(0.2)).toBe(0);
    expect(frostGaugeFill(0.3)).toBe(0);
    expect(frostGaugeFill(0.5)).toBeCloseTo(0.5);
    expect(frostGaugeFill(0.7)).toBe(1);
    expect(frostActiveTierIndex(0.3)).toBe(0);
    expect(frostActiveTierIndex(0.5)).toBe(2);
    expect(frostActiveTierIndex(0.7)).toBe(4);
  });

  it("staggers frost room-code tile reveal opacity", () => {
    expect(frostTileOpacity(0.6, 0)).toBeCloseTo(0.2);
    expect(frostTileOpacity(0.78, 0)).toBeGreaterThan(frostTileOpacity(0.78, 5));
    for (let i = 0; i < 6; i += 1) {
      expect(frostTileOpacity(1, i)).toBeCloseTo(1);
    }
  });
});
