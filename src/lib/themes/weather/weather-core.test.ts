import { describe, expect, it, vi } from "vitest";
import {
  computeGroundY,
  createEnv,
  createForceField,
  createParticles,
  createRandom,
  forceFalloff,
  INITIAL_QUALITY,
  isWeatherAllowed,
  nextQuality,
  particleCount,
  spawnX,
  stepParticles,
  WEATHER_PRESETS,
  WIND_MAX,
  windFromScroll,
  type WeatherKind,
} from "./weather-core";

function setup(kind: WeatherKind) {
  const preset = WEATHER_PRESETS[kind];
  const env = createEnv(createForceField(150));
  env.width = 1000;
  env.groundY = 700;
  const rand = createRandom(1);
  return { preset, env, rand, buf: createParticles(preset, env, rand) };
}

describe("computeGroundY", () => {
  it("is the footer top while visible, else the viewport bottom", () => {
    expect(computeGroundY(800, 640)).toBe(640);
    expect(computeGroundY(800, 1200)).toBe(800);
    expect(computeGroundY(800, null)).toBe(800);
    expect(computeGroundY(800, -50)).toBe(0);
  });
});

describe("forceFalloff", () => {
  it("falls smoothly from 1 to 0 and never leaves that range", () => {
    expect(forceFalloff(0, 100)).toBe(1);
    expect(forceFalloff(100, 100)).toBe(0);
    expect(forceFalloff(500, 100)).toBe(0);
    expect(forceFalloff(10, 0)).toBe(0);
    let prev = 1;
    for (let d = 5; d <= 100; d += 5) {
      const f = forceFalloff(d, 100);
      expect(f).toBeLessThan(prev);
      prev = f;
    }
  });
});

describe("windFromScroll", () => {
  it("follows scroll direction, clamps, and dies away", () => {
    let wind = 0;
    for (let i = 0; i < 60; i += 1) wind = windFromScroll(wind, 1e6, 1 / 30);
    expect(wind).toBeGreaterThan(WIND_MAX * 0.9);
    expect(wind).toBeLessThanOrEqual(WIND_MAX);
    expect(windFromScroll(0, -2000, 1 / 30)).toBeLessThan(0);
    for (let i = 0; i < 200; i += 1) wind = windFromScroll(wind, 0, 1 / 30);
    expect(wind).toBe(0);
  });
});

describe("stepParticles", () => {
  it.each(["rain", "snow"] as const)("lands %s on the footer with an x position", (kind) => {
    const { preset, env, rand, buf } = setup(kind);
    env.groundIsFooter = true;
    const onLand = vi.fn();
    buf.y[0] = 699.9;
    stepParticles(buf, 1, 1 / 30, preset, env, rand, onLand);
    expect(onLand).toHaveBeenCalledTimes(1);
    expect(onLand.mock.calls[0][0]).toBeGreaterThan(-50);
    expect(buf.y[0]).toBeLessThanOrEqual(0);
  });

  it("falls away silently when the footer is offscreen or scrolls past a particle", () => {
    const { preset, env, rand, buf } = setup("rain");
    const onLand = vi.fn();
    buf.y[0] = 699.9;
    stepParticles(buf, 1, 1 / 30, preset, env, rand, onLand);
    env.groundIsFooter = true;
    env.groundY = 300;
    buf.y[0] = 500;
    stepParticles(buf, 1, 1 / 30, preset, env, rand, onLand);
    expect(onLand).not.toHaveBeenCalled();
    expect(buf.y[0]).toBeLessThanOrEqual(0);
  });

  it("pushes snow away from the pointer and gusts rain sideways only", () => {
    for (const kind of ["snow", "rain"] as const) {
      const run = (strength: number) => {
        const { preset, env, rand, buf } = setup(kind);
        Object.assign(env.field, { x: 500, y: 300, vx: 600, strength });
        buf.x[0] = 540;
        buf.y[0] = 280;
        stepParticles(buf, 1, 1 / 30, preset, env, rand, () => {});
        return [buf.vx[0], buf.vy[0]];
      };
      const [vx, vy] = run(1);
      const [vx0, vy0] = run(0);
      expect(vx).toBeGreaterThan(vx0);
      if (kind === "rain") expect(vy).toBe(vy0);
      else expect(vy).not.toBe(vy0);
    }
  });

  it("leaves snow alone while the pointer rests", () => {
    const run = (strength: number) => {
      const { preset, env, rand, buf } = setup("snow");
      Object.assign(env.field, { x: 500, y: 300, strength });
      buf.x[0] = 540;
      buf.y[0] = 280;
      stepParticles(buf, 1, 1 / 30, preset, env, rand, () => {});
      return [buf.vx[0], buf.vy[0]];
    };
    expect(run(1)).toEqual(run(0));
  });

  it("applies no force from a pointer over the board column", () => {
    const run = (strength: number) => {
      const { preset, env, rand, buf } = setup("snow");
      Object.assign(env, { clearX0: 400, clearX1: 520 });
      Object.assign(env.field, { x: 500, y: 300, strength });
      buf.x[0] = 540;
      buf.y[0] = 300;
      stepParticles(buf, 1, 1 / 30, preset, env, rand, () => {});
      return buf.vx[0];
    };
    expect(run(1)).toBe(run(0));
  });

  it("stays finite over a long run and never replaces its arrays", () => {
    const { preset, env, rand, buf } = setup("snow");
    const { x, y } = buf;
    env.groundIsFooter = true;
    for (let i = 0; i < 3000; i += 1) {
      env.timeSec += 1 / 30;
      stepParticles(buf, buf.capacity, 1 / 30, preset, env, rand, () => {});
    }
    expect(buf.x).toBe(x);
    expect(buf.y).toBe(y);
    expect([...x, ...y].every(Number.isFinite)).toBe(true);
    expect(Math.max(...y)).toBeLessThan(env.groundY);
  });
});

describe("spawnX and particleCount", () => {
  it("never spawns inside the board column", () => {
    for (let r = 0; r < 1; r += 0.01) {
      const x = spawnX(r, 1000, 300, 700);
      expect(x < 300 || x >= 700).toBe(true);
    }
  });

  it("respects desktop caps, mobile density and the calmer game screen", () => {
    const desktop = { mobile: false, game: false, quality: 1 };
    expect(particleCount(WEATHER_PRESETS.rain, desktop)).toBe(120);
    expect(particleCount(WEATHER_PRESETS.snow, desktop)).toBe(150);
    expect(particleCount(WEATHER_PRESETS.rain, { ...desktop, mobile: true })).toBe(48);
    expect(particleCount(WEATHER_PRESETS.snow, { ...desktop, game: true })).toBeLessThan(75);
  });
});

describe("nextQuality", () => {
  const run = (state: typeof INITIAL_QUALITY, cost: number, ms: number) => {
    let s = state;
    for (let t = 0; t < ms; t += 50) s = nextQuality(s, cost, 50);
    return s;
  };

  it("halves after one second over budget, but not on a short spike", () => {
    expect(run(INITIAL_QUALITY, 3, 900).level).toBe(1);
    expect(run(INITIAL_QUALITY, 3, 1000).level).toBe(0.5);
    expect(run(INITIAL_QUALITY, 9, 60_000).level).toBe(0.25);
  });

  it("restores only after a sustained quiet spell, with a dead band between", () => {
    const halved = run(INITIAL_QUALITY, 3, 1000);
    expect(run(halved, 1.5, 60_000).level).toBe(0.5);
    expect(run(halved, 0.5, 5900).level).toBe(0.5);
    expect(run(halved, 0.5, 6000).level).toBe(1);
  });
});

describe("isWeatherAllowed", () => {
  it("turns off for reduced motion, reduced effects and low-power tiers", () => {
    const ok = { reduceMotion: false, reduceEffects: false, tier: "high" as const };
    expect(isWeatherAllowed(ok)).toBe(true);
    expect(isWeatherAllowed({ ...ok, reduceMotion: true })).toBe(false);
    expect(isWeatherAllowed({ ...ok, reduceEffects: true })).toBe(false);
    expect(isWeatherAllowed({ ...ok, tier: "low" })).toBe(false);
  });
});
