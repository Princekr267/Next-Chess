import { afterEach, describe, expect, it, vi } from "vitest";
import { STORM_LEVELS } from "../weather/storm";
import { parseGround } from "../ground/ground-runner";
import { createPondRunner, rainShare } from "./pond-runner";

const layout = () => ({ shore: 34, calm: 128, ground: [0, 0, 0] as const });

/** A WebGL context that accepts every call and records the draws. */
function fakeGl(draws: () => void, linked = true) {
  return new Proxy({}, {
    get: (_t, key) => {
      if (key === "drawArrays") return draws;
      if (key === "getProgramParameter") return () => linked;
      if (key === "isContextLost") return () => false;
      return typeof key === "string" && key === key.toUpperCase() ? 1 : () => ({});
    },
  });
}

afterEach(() => vi.restoreAllMocks());

describe("pond", () => {
  it("reads the footer's ground colour in either form", () => {
    expect(parseGround(" #ff0080")).toEqual([1, 0, 128 / 255]);
    expect(parseGround("rgb(255, 0, 51)")).toEqual([1, 0, 0.2]);
    expect(parseGround("")).toHaveLength(3);
  });

  it("takes more drops at every rain level, and never fills completely", () => {
    const shares = STORM_LEVELS.map((level) => rainShare(level.rain.density));
    expect([...shares].sort((a, b) => a - b)).toEqual(shares);
    expect(shares[shares.length - 1]).toBeLessThan(1);
  });

  it("gives up quietly without WebGL or a working shader", () => {
    const canvas = document.createElement("canvas");
    const get = vi.spyOn(canvas, "getContext").mockReturnValue(null);
    expect(createPondRunner(canvas, layout, STORM_LEVELS[2].rain)).toBeNull();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    get.mockReturnValue(fakeGl(() => {}, false) as never);
    expect(createPondRunner(canvas, layout, STORM_LEVELS[2].rain)).toBeNull();
  });

  it("draws one still picture, loops only while running, and stops on dispose", () => {
    const frames = new Set<number>();
    let id = 0;
    vi.spyOn(window, "requestAnimationFrame").mockImplementation(() => {
      frames.add((id += 1));
      return id;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation((n) => void frames.delete(n));
    const draws = vi.fn();
    const canvas = document.createElement("canvas");
    Object.defineProperty(canvas, "clientWidth", { value: 800 });
    Object.defineProperty(canvas, "clientHeight", { value: 240 });
    vi.spyOn(canvas, "getContext").mockReturnValue(fakeGl(draws) as never);

    const runner = createPondRunner(canvas, layout, STORM_LEVELS[2].rain)!;
    expect(draws).toHaveBeenCalledTimes(1);
    expect(frames.size).toBe(0);
    // A still pond shows a new rain level straight away.
    runner.setRain(STORM_LEVELS[4].rain);
    expect(draws).toHaveBeenCalledTimes(2);
    runner.setRunning(true);
    runner.setRunning(true);
    expect(frames.size).toBe(1);
    runner.setRunning(false);
    expect(frames.size).toBe(0);
    runner.setRunning(true);
    runner.dispose();
    expect(frames.size).toBe(0);
  });
});
