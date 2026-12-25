import { describe, expect, it, vi } from "vitest";
import { createDrift, DRIFT_UNIFORM, FOOTER_DRIFTS, FOOTER_SKYLINE } from "./snow-drift";
import {
  createEnv,
  createForceField,
  createParticles,
  createRandom,
  groundYAt,
  sampleProfile,
  snowDriftWind,
  stepParticles,
  WEATHER_PRESETS,
} from "./weather-core";

describe("snowdrift shapes", () => {
  it("is repeatable and stays inside its height range", () => {
    const shape = { min: 0.2, max: 0.7, crests: 2 };
    const { profile } = createDrift(9, shape);
    expect(profile).toEqual(createDrift(9, shape).profile);
    expect(profile).not.toEqual(createDrift(10, shape).profile);
    expect(Math.min(...profile)).toBeCloseTo(0.2);
    expect(Math.max(...profile)).toBeCloseTo(0.7);
  });

  it("rests flakes on whichever drift is highest", () => {
    FOOTER_SKYLINE.forEach((h, i) => {
      for (const { profile } of FOOTER_DRIFTS) expect(h).toBeGreaterThanOrEqual(profile[i]);
    });
  });

  it("interpolates and clamps at both ends", () => {
    const p = Float32Array.from([0, 1, 0]);
    expect(sampleProfile(p, 0.25)).toBeCloseTo(0.5);
    expect(sampleProfile(p, -3)).toBe(0);
    expect(sampleProfile(p, 1)).toBe(0);
  });

  it("paints the same crests that flakes land on", () => {
    // What the shader works out from its uniforms, at every point of the skyline
    const last = FOOTER_SKYLINE.length - 1;
    FOOTER_SKYLINE.forEach((landing, i) => {
      const painted = [0, 1, 2].map((drift) => {
        const wave = (k: number) => DRIFT_UNIFORM.subarray((drift * 3 + k) * 4, (drift * 3 + k + 1) * 4);
        const sum = [0, 1, 2].reduce((total, k) => {
          const t = (i / last) * wave(k)[0] * Math.PI * 2 + wave(k)[2];
          return total + wave(k)[1] * Math.sin(t + 0.55 * Math.sin(t));
        }, 0);
        return wave(0)[3] + wave(1)[3] * sum;
      });
      expect(Math.max(...painted)).toBeCloseTo(landing, 4);
    });
  });
});

describe("landing on the drift", () => {
  const setup = () => {
    const preset = WEATHER_PRESETS.snow;
    const env = createEnv(createForceField());
    Object.assign(env, { width: 1000, groundY: 800 });
    env.surface = { left: 0, width: 1000, base: 700, height: 100, profile: Float32Array.from([0, 1, 0]) };
    const rand = createRandom(1);
    return { preset, env, rand, buf: createParticles(preset, env, rand) };
  };

  it("follows the crest, but never drops below the viewport", () => {
    const { env } = setup();
    expect(groundYAt(env, 500)).toBeCloseTo(600);
    expect(groundYAt(env, 0)).toBeCloseTo(700);
    env.surface!.base = 2000;
    expect(groundYAt(env, 500)).toBe(800);
  });

  it("puffs at the crest height, and not when the drift is below the screen", () => {
    const { preset, env, rand, buf } = setup();
    const onLand = vi.fn();
    buf.x[0] = 500;
    buf.y[0] = groundYAt(env, 500) - 0.05;
    stepParticles(buf, 1, 1 / 30, preset, env, rand, onLand);
    expect(onLand).toHaveBeenCalledTimes(1);

    env.surface!.base = 2000;
    buf.x[0] = 500;
    buf.y[0] = 799.95;
    stepParticles(buf, 1, 1 / 30, preset, env, rand, onLand);
    expect(onLand).toHaveBeenCalledTimes(1);
    expect(buf.y[0]).toBeLessThanOrEqual(0);
  });
});

describe("snowDriftWind", () => {
  it("wanders slowly both ways and stays gentle", () => {
    const samples = Array.from({ length: 6000 }, (_, i) => snowDriftWind(i / 20));
    expect(Math.max(...samples)).toBeGreaterThan(8);
    expect(Math.min(...samples)).toBeLessThan(-8);
    expect(Math.max(...samples.map(Math.abs))).toBeLessThanOrEqual(20);
    samples.slice(1).forEach((w, i) => expect(Math.abs(w - samples[i])).toBeLessThan(0.3));
  });
});
