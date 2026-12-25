import { afterEach, describe, expect, it, vi } from "vitest";
import { followShare, mountSmoothStory, smoothDamp, type StoryPosition } from "./smooth-story";

const settle = (fps: number, seconds: number) => {
  const s = { value: 0, velocity: 0 };
  for (let i = 0; i < fps * seconds; i += 1) smoothDamp(s, 1, 0.3, 1 / fps);
  return s.value;
};

describe("smoothDamp", () => {
  it("reaches the target without passing it", () => {
    const s = { value: 0, velocity: 0 };
    let peak = 0;
    for (let i = 0; i < 240; i += 1) {
      smoothDamp(s, 1, 0.3, 1 / 60);
      peak = Math.max(peak, s.value);
    }
    expect(s.value).toBeCloseTo(1, 3);
    expect(peak).toBeLessThanOrEqual(1);
  });

  it("moves the same distance at 30, 60 and 144 frames per second", () => {
    expect(settle(30, 0.4)).toBeCloseTo(settle(144, 0.4), 2);
    expect(settle(60, 0.4)).toBeCloseTo(settle(144, 0.4), 2);
  });

  it("starts gently instead of jumping", () => {
    const s = { value: 0, velocity: 0 };
    smoothDamp(s, 1, 0.3, 1 / 60);
    expect(s.value).toBeLessThan(0.02);
  });

  it("ignores empty frames", () => {
    const s = { value: 0.4, velocity: 0 };
    smoothDamp(s, 1, 0.3, 0);
    expect(s.value).toBe(0.4);
    expect(followShare(4, 0)).toBe(0);
  });
});

describe("mountSmoothStory", () => {
  afterEach(() => vi.unstubAllGlobals());

  const run = (instant: boolean) => {
    const queue: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (cb: FrameRequestCallback) => queue.push(cb));
    vi.stubGlobal("cancelAnimationFrame", vi.fn());
    let target: StoryPosition = { progress: 0, exit: 0 };
    const seen: number[] = [];
    const stop = mountSmoothStory({
      read: () => target,
      write: (p) => seen.push(p.progress),
      instant,
    });
    target = { progress: 0.5, exit: 0 };
    window.dispatchEvent(new Event("scroll"));
    let now = performance.now();
    let frames = 0;
    while (queue.length > 0 && frames < 600) {
      now += 16;
      frames += 1;
      queue.shift()!(now);
    }
    stop();
    return { seen, frames, left: queue.length };
  };

  it("eases to the scroll position, then stops asking for frames", () => {
    const { seen, frames, left } = run(false);
    expect(seen[0]).toBe(0);
    expect(seen.at(-1)).toBe(0.5);
    expect(frames).toBeGreaterThan(20);
    expect(frames).toBeLessThan(300);
    expect(left).toBe(0);
  });

  it("follows exactly when motion is reduced", () => {
    expect(run(true).seen).toEqual([0, 0.5]);
  });
});
