import { describe, expect, it } from "vitest";
import { POWER_TIER_THRESHOLDS, resolvePowerTier } from "./power-tier";

describe("resolvePowerTier", () => {
  it("selects high tier for capable desktop devices", () => {
    const res = resolvePowerTier({
      hardwareConcurrency: 8,
      deviceMemoryGb: 16,
      coarsePointer: false,
      viewportWidth: 1280,
      measuredAvgFrameMs: 16,
    });
    expect(res.tier).toBe("high");
    expect(res.maxDpr).toBe(2);
    expect(res.shadows).toBe(true);
    expect(res.particleScale).toBe(1);
    expect(res.showP5Touches).toBe(true);
    expect(res.useSvgFallback).toBe(false);
  });

  it("drops to low tier on low concurrency, low memory, small coarse screens, or slow frames", () => {
    expect(resolvePowerTier({ hardwareConcurrency: POWER_TIER_THRESHOLDS.lowConcurrency }).tier).toBe("low");
    expect(resolvePowerTier({ deviceMemoryGb: POWER_TIER_THRESHOLDS.lowMemoryGb }).tier).toBe("low");
    expect(
      resolvePowerTier({ coarsePointer: true, viewportWidth: 390 }).tier,
    ).toBe("low");
    expect(resolvePowerTier({ measuredAvgFrameMs: 32 }).tier).toBe("low");
    expect(resolvePowerTier({ reduceEffects: true }).tier).toBe("low");
    expect(resolvePowerTier({ reduceMotion: true }).tier).toBe("low");

    const low = resolvePowerTier({ hardwareConcurrency: 4 });
    expect(low.maxDpr).toBe(1);
    expect(low.shadows).toBe(false);
    expect(low.particleScale).toBe(0);
    expect(low.showP5Touches).toBe(false);
    expect(low.useSvgFallback).toBe(false);
  });

  it("drops to SVG fallback on critical hardware or frame times", () => {
    expect(resolvePowerTier({ hardwareConcurrency: 2 }).useSvgFallback).toBe(true);
    expect(resolvePowerTier({ deviceMemoryGb: 2 }).useSvgFallback).toBe(true);
    expect(resolvePowerTier({ measuredAvgFrameMs: 50 }).useSvgFallback).toBe(true);
  });
});
