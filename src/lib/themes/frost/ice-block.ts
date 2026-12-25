import type * as ThreeNamespace from "three";
import { createRandom } from "../weather/weather-core";

/** Cells across the shared table of random values. */
const GRID = 128;

const NOISE = `
  uniform sampler2D uNoise;
  float hash(vec2 q) { vec3 k = fract(vec3(q.xyx) * 0.1031); k += dot(k, k.yzx + 33.33); return fract((k.x + k.y) * k.z); }
  float noise(vec2 q) {
    vec2 i = floor(q), f = fract(q);
    // The texture unit blends the four corners; only the easing is ours.
    return texture2D(uNoise, (i + f * f * f * (f * (f * 6.0 - 15.0) + 10.0) + 0.5) / ${GRID.toFixed(1)}, -8.0).r;
  }
  float fbm(vec2 q) { return noise(q) * 0.55 + noise(q * 2.1 + 7.3) * 0.28 + noise(q * 4.3 + 3.1) * 0.17; }
`;

/** Random values that repeat, for cheap noise in the ice. */
export function createNoiseTable(T: typeof ThreeNamespace): ThreeNamespace.DataTexture {
  const rand = createRandom(20261226);
  const values = Uint8Array.from({ length: GRID * GRID }, () => Math.floor(rand() * 256));
  const table = new T.DataTexture(values, GRID, GRID, T.RedFormat);
  table.wrapS = table.wrapT = T.RepeatWrapping;
  table.minFilter = table.magFilter = T.LinearFilter;
  table.unpackAlignment = 1;
  table.needsUpdate = true;
  return table;
}

/**
 * Turns a lit material into a block of ice: dark and clear inside, bright where
 * its edges gather light, veined, with snow lying on whatever faces the sky.
 */
export function freezeMaterial(material: ThreeNamespace.MeshStandardMaterial, table: ThreeNamespace.Texture, seed: number): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNoise = { value: table };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vBlock;\nvarying vec3 vBlockUp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBlock = position;\nvBlockUp = normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vBlock;\nvarying vec3 vBlockUp;\nfloat blockSnow;\n${NOISE}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec2 along = vec2(vBlock.x + vBlock.z * 0.83 + ${seed.toFixed(1)}, vBlock.y);
        float inner = fbm(along * vec2(1.1, 2.6));
        float vein = smoothstep(0.035, 0.0, abs(noise(along * vec2(2.2, 3.4) + inner) - 0.5)) * smoothstep(0.45, 0.7, noise(along * 0.9 + 4.0));
        vec3 ice = mix(vec3(0.022, 0.070, 0.100), vec3(0.120, 0.245, 0.310), smoothstep(0.25, 0.80, inner)) + vec3(0.30, 0.42, 0.46) * vein * 0.7;
        float hang = noise(along * vec2(5.5, 1.0) + 20.0) * 0.34 + noise(along * vec2(15.0, 3.0)) * 0.12;
        blockSnow = smoothstep(0.62, 0.86, vBlockUp.y + hang - 0.18 - 0.55 * smoothstep(0.52, 0.72, noise(vBlock.xz * 1.3 + 8.0)));
        float lumps = noise(vBlock.xz * 5.0) * 0.16 + noise(vBlock.xz * 19.0) * 0.08;
        diffuseColor.rgb = mix(ice, vec3(0.70, 0.78, 0.84) + lumps, blockSnow);`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>
        roughnessFactor = mix(0.13 + inner * 0.16, 0.95, blockSnow);`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 2.4);
        totalEmissiveRadiance += (vec3(0.075, 0.165, 0.210) * rim + vec3(0.010, 0.032, 0.045)) * (1.0 - blockSnow);`);
  };
  // Without its own key, Three would reuse another block's program.
  material.customProgramCacheKey = () => `ice-block-${seed}`;
}
