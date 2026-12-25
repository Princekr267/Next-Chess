import { describe, expect, it } from "vitest";
import {
  DAY_INK_DARK,
  contrastRatio,
  NIGHT_CYCLE_PALETTE,
  NIGHT_INK_MUTED,
  NIGHT_INK_PRIMARY,
  sampleSunCycle,
} from "../sun-cycle";
import {
  buildCloud,
  CLOUD_SEEDS,
  cloudTones,
  leftLightShare,
  type CloudMasks,
} from "./cloud-field";
import { runChunk } from "./cloud-sprites";

const W = 140;
const H = 70;

function build(seed: number): { masks: CloudMasks; steps: number } {
  const work = buildCloud(seed, W, H);
  for (let steps = 1; ; steps += 1) {
    const next = work.next();
    if (next.done) return { masks: next.value, steps };
  }
}
const mean = (a: Uint8ClampedArray, keep: (x: number, y: number) => boolean) => {
  let sum = 0;
  let n = 0;
  a.forEach((v, i) => {
    if (keep(i % W, Math.floor(i / W))) {
      sum += v;
      n += 1;
    }
  });
  return sum / n;
};

describe("buildCloud", () => {
  const clouds = CLOUD_SEEDS.map((seed) => build(seed).masks);

  it("offers 5 to 7 shapes, each different and repeatable", () => {
    expect(CLOUD_SEEDS.length).toBeGreaterThanOrEqual(5);
    expect(CLOUD_SEEDS.length).toBeLessThanOrEqual(7);
    expect(new Set(clouds.map((c) => c.body.join())).size).toBe(clouds.length);
    expect(build(CLOUD_SEEDS[0]).masks.body).toEqual(clouds[0].body);
  });

  it("never touches the sprite edge, and has soft as well as solid parts", () => {
    for (const { body } of clouds) {
      expect(mean(body, (x, y) => x === 0 || y === 0 || x === W - 1 || y === H - 1)).toBe(0);
      const soft = body.filter((v) => v > 20 && v < 235).length;
      const solid = body.filter((v) => v >= 250).length;
      expect(solid).toBeGreaterThan(W * H * 0.08);
      expect(soft).toBeGreaterThan(W);
    }
  });

  it("is lit on top, dark below, and brighter on the side facing the sun", () => {
    for (const c of clouds) {
      const cover = (from: number, to: number) => (_: number, y: number) => y >= H * from && y < H * to;
      const share = (from: number, to: number) =>
        mean(c.litLeft, cover(from, to)) / mean(c.body, cover(from, to));
      expect(share(0.1, 0.45)).toBeGreaterThan(share(0.65, 0.85) * 1.4);
      expect(c.litLeft).not.toEqual(c.litRight);
      c.litLeft.forEach((v, i) => expect(v).toBeLessThanOrEqual(c.body[i]));
    }
  });

  it("pauses often enough to be spread over idle time", () => {
    expect(build(CLOUD_SEEDS[0]).steps).toBeGreaterThan((H / 5) * 2);
  });
});

describe("runChunk", () => {
  it("stops at the budget and picks up where it left off", () => {
    let clock = 0;
    function* work(): Generator<void, string> {
      for (let i = 0; i < 10; i += 1) {
        clock += 3;
        yield;
      }
      return "done";
    }
    const job = work();
    expect(runChunk(job, 8, () => clock).done).toBe(false);
    expect(clock).toBe(9);
    while (!runChunk(job, 8, () => clock).done);
    expect(clock).toBe(30);
  });
});

describe("cloudTones", () => {
  it("is whitish at sunrise and lit warmly from below at sunset", () => {
    expect(cloudTones(0, false).light).toBe("#ffffff");
    const dusk = cloudTones(1, false);
    expect(dusk.underStrength).toBeGreaterThan(cloudTones(0.5, false).underStrength * 3);
    expect(parseInt(dusk.under.slice(1, 3), 16)).toBeGreaterThan(parseInt(dusk.under.slice(5, 7), 16) + 60);
    expect(cloudTones(NaN, false)).toEqual(cloudTones(0.5, false));
  });

  it("moves the light from left to right across the day", () => {
    expect(leftLightShare(0)).toBe(1);
    expect(leftLightShare(0.5)).toBeCloseTo(0.5);
    expect(leftLightShare(1)).toBe(0);
  });

  it.each([0, 0.25, 0.5, 0.75, 1])("keeps sky text at 4.5:1 or better at t=%s", (t) => {
    const sky = sampleSunCycle(t);
    const tones = cloudTones(t, false);
    for (const behind of [sky.skyTop, sky.skyMid, sky.skyBottom, tones.light, tones.shade, tones.under]) {
      expect(contrastRatio(DAY_INK_DARK, behind)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps night text at 4.5:1 or better", () => {
    const tones = cloudTones(1, true);
    for (const behind of [NIGHT_CYCLE_PALETTE.skyTop, NIGHT_CYCLE_PALETTE.skyMid, tones.light, tones.shade, tones.under]) {
      expect(contrastRatio(NIGHT_INK_PRIMARY, behind)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(NIGHT_INK_MUTED, behind)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
