import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FrostLanding } from "@/components/themes/landing/frost/FrostLanding";
import {
  EVAL_SWING_THRESHOLD,
  isMajorEvalSwing,
  SAMPLE_EVAL_POINTS,
} from "./frost-story";

afterEach(() => {
  delete document.documentElement.dataset.reduceMotion;
});

describe("frost sample evaluation and static render", () => {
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

  it("renders the full-bleed static winter window page under reduced motion", () => {
    document.documentElement.dataset.reduceMotion = "true";
    render(<FrostLanding />);
    expect(screen.getAllByText(/Quiet glass/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Sample evaluation crack/i)).toBeTruthy();
    expect(screen.getByLabelText(/Sample game evaluation curve/i)).toBeTruthy();
  });
});
