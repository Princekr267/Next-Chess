import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FrostLanding } from "@/components/themes/landing/frost/FrostLanding";
import {
  crackDrawProgress,
  EVAL_SWING_THRESHOLD,
  frostLadderLevel,
  frostLayerOpacity,
  isJoinedLightOn,
  isMajorEvalSwing,
  SAMPLE_EVAL_POINTS,
  veinJoinProgress,
} from "./frost-story";

afterEach(() => {
  delete document.documentElement.dataset.reduceMotion;
});

describe("frost story math and sample evaluation", () => {
  it("staggers frost layer opacity down to 0 across P = 0..0.30", () => {
    expect(frostLayerOpacity(0, 0)).toBeCloseTo(1);
    expect(frostLayerOpacity(0.12, 0)).toBeLessThan(frostLayerOpacity(0.12, 3));
    for (let i = 0; i < 4; i += 1) {
      expect(frostLayerOpacity(0.3, i)).toBeCloseTo(0);
    }
  });

  it("maps ladder level and crack-draw progress across P = 0.30..0.70", () => {
    expect(frostLadderLevel(0.2)).toBe(0);
    expect(frostLadderLevel(0.3)).toBe(0);
    expect(frostLadderLevel(0.5)).toBe(2);
    expect(frostLadderLevel(0.7)).toBe(4);
    expect(crackDrawProgress(0.3)).toBeCloseTo(0);
    expect(crackDrawProgress(0.5)).toBeCloseTo(0.5);
    expect(crackDrawProgress(0.7)).toBeCloseTo(1);
  });

  it("draws the vein between panes and flips on the Guest lamp when joined", () => {
    expect(veinJoinProgress(0.65)).toBe(0);
    expect(veinJoinProgress(0.81)).toBeCloseTo(0.5);
    expect(veinJoinProgress(0.9)).toBe(1);
    expect(isJoinedLightOn(0.88)).toBe(false);
    expect(isJoinedLightOn(0.9)).toBe(true);
  });

  it("validates sample evaluation points and detects swing markers", () => {
    expect(SAMPLE_EVAL_POINTS.length).toBeGreaterThanOrEqual(8);
    let prevPly = -1;
    let swingCount = 0;
    SAMPLE_EVAL_POINTS.forEach((pt, idx) => {
      expect(Number.isFinite(pt.evalPawns)).toBe(true);
      expect(Math.abs(pt.evalPawns)).toBeLessThanOrEqual(6);
      expect(pt.ply).toBeGreaterThan(prevPly);
      prevPly = pt.ply;
      if (isMajorEvalSwing(idx)) swingCount += 1;
    });
    expect(EVAL_SWING_THRESHOLD).toBeGreaterThanOrEqual(1);
    expect(swingCount).toBeGreaterThanOrEqual(2);
  });

  it("renders a fully cleared static window page under reduced motion", () => {
    document.documentElement.dataset.reduceMotion = "true";
    const { container } = render(<FrostLanding />);
    expect(screen.getByText(/Quiet glass/i)).toBeTruthy();
    expect(screen.getByText(/Sample evaluation crack/i)).toBeTruthy();
    expect(screen.getByText(/Joined/i)).toBeTruthy();
    const masks = container.querySelectorAll(".frost-edge-mask");
    expect(masks.length).toBe(4);
  });
});
