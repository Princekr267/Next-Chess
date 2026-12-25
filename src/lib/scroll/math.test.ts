import { describe, expect, it } from "vitest";
import {
  chapterIndex,
  clamp01,
  interpolateKeyframes,
  lerp,
  segmentProgress,
  storyScroll,
} from "./math";

describe("scroll math primitives", () => {
  it("clamps invalid and out-of-range values into [0, 1]", () => {
    expect(clamp01(-0.5)).toBe(0);
    expect(clamp01(0)).toBe(0);
    expect(clamp01(0.42)).toBe(0.42);
    expect(clamp01(1.8)).toBe(1);
    expect(clamp01(Number.NaN)).toBe(0);
  });

  it("maps chapterIndex(P) accurately across boundaries", () => {
    expect(chapterIndex(0)).toBe(0);
    expect(chapterIndex(0.299)).toBe(0);
    expect(chapterIndex(0.3)).toBe(1);
    expect(chapterIndex(0.5)).toBe(1);
    expect(chapterIndex(0.699)).toBe(1);
    expect(chapterIndex(0.7)).toBe(2);
    expect(chapterIndex(1)).toBe(2);
  });

  it("interpolates keyframes at P = 0, .3, .5, .7, 1", () => {
    const stops = [
      { p: 0, value: 0 },
      { p: 0.3, value: 30 },
      { p: 0.7, value: 110 },
      { p: 1, value: 200 },
    ];
    expect(interpolateKeyframes(0, stops)).toBeCloseTo(0);
    expect(interpolateKeyframes(0.3, stops)).toBeCloseTo(30);
    expect(interpolateKeyframes(0.5, stops)).toBeCloseTo(70);
    expect(interpolateKeyframes(0.7, stops)).toBeCloseTo(110);
    expect(interpolateKeyframes(1, stops)).toBeCloseTo(200);
  });

  it("computes segmentProgress and lerp cleanly", () => {
    expect(segmentProgress(0.2, 0.3, 0.7)).toBe(0);
    expect(segmentProgress(0.5, 0.3, 0.7)).toBeCloseTo(0.5);
    expect(segmentProgress(0.9, 0.3, 0.7)).toBe(1);
    expect(lerp(10, 50, 0.25)).toBeCloseTo(20);
  });
});

describe("storyScroll", () => {
  it("runs the story first, then the hand-over, over a pinned section", () => {
    expect(storyScroll(0, 4000, 1000)).toEqual({ progress: 0, exit: 0 });
    expect(storyScroll(1050, 4000, 1000)).toEqual({ progress: 0.5, exit: 0 });
    expect(storyScroll(2550, 4000, 1000)).toEqual({ progress: 1, exit: 0.5 });
    expect(storyScroll(9999, 4000, 1000)).toEqual({ progress: 1, exit: 1 });
  });

  it("stays on the first chapter when reduced motion unpins the hero", () => {
    expect(storyScroll(500, 820, 1000)).toEqual({ progress: 0, exit: 0 });
  });
});
