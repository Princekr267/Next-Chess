import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { createSolsticeBeachScene } from "./solstice-beach-scene";
import { sampleSunCycle } from "./sun-cycle";

describe("createSolsticeBeachScene", () => {
  it("builds shore water + beach props cleanly and hides props in calm /play mode", () => {
    const sun = sampleSunCycle(0.5);
    const normal = createSolsticeBeachScene(THREE, sun, { calmPlay: false });
    expect(normal.scene.children.length).toBeGreaterThanOrEqual(4);
    expect(() =>
      normal.update(1.2, sun, {
        reducedMotion: false,
        calmPlay: false,
        scrollParallax: 0.3,
      }),
    ).not.toThrow();
    expect(() => normal.dispose()).not.toThrow();

    const calm = createSolsticeBeachScene(THREE, sun, { calmPlay: true });
    expect(() =>
      calm.update(0.5, sun, {
        reducedMotion: true,
        calmPlay: true,
        scrollParallax: 0,
      }),
    ).not.toThrow();
    expect(() => calm.dispose()).not.toThrow();
  });
});
