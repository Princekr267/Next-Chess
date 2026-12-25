import { GROUND_NOISE } from "../ground/ground-noise";

/**
 * Night water for Verdant's footer, as one fragment shader.
 *
 * The surface is a flat plane seen at a low angle. Its slope comes from drifting
 * noise and from rain rings, and it bends a reflection of the garden: dark
 * foliage and one warm lantern. Far water mirrors, near water is dark and deep.
 * Toward the text everything settles into the footer's own ground colour.
 */

export const POND_RINGS = 4;

export const POND_FRAGMENT = `
precision highp float;
uniform vec2 uSize;     // css px
uniform float uRatio;   // device px per css px
uniform float uShore;   // px of mist above the water line
uniform float uCalm;    // px below the water line where text begins
uniform float uTime;
uniform float uDrift;   // how far the current has carried the surface
uniform float uRain;    // 0..1 share of cells with a drop
uniform float uWind;
uniform float uScale;   // smaller stones and leaves on phones
uniform vec4 uRings[${POND_RINGS}]; // x, y, age (s), strength
uniform vec3 uGround;

${GROUND_NOISE}
// Swell: two sheets sliding past each other, stretched along the current.
float swell(vec2 w) {
  vec2 a = vec2(w.x * 0.011 - uDrift * 0.42, w.y * 0.019 + uTime * 0.05);
  a.y += (noise(a * 0.7 + 4.0) - 0.5) * 0.9;
  vec2 b = vec2(w.x * 0.027 - uDrift * 0.86, w.y * 0.05 - uTime * 0.09);
  return fbm(a) * 1.25 + noise(b) * 0.34 + noise(b * 2.3 + uTime * 0.2) * 0.13;
}

// Slope of an expanding ring, as a short fading wave train.
vec2 ring(vec2 d, float radius, float width, float fade) {
  float r = length(d) + 0.001;
  float q = (r - radius) / width;
  return (d / r) * sin(q * 5.2) * exp(-q * q) * fade;
}

vec2 rain(vec2 w, float cell, float seed) {
  vec2 id = floor(w / cell);
  vec2 slope = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 c = id + vec2(float(i), float(j));
    float h = hash(c + seed);
    float clock = uTime * (0.55 + h * 0.3) + h * 17.0;
    float beat = floor(clock), t = fract(clock);
    if (hash(c + beat * 3.1 + seed + 9.0) > uRain) continue;
    vec2 r = vec2(hash(c + beat * 1.7 + seed), hash(c.yx + beat * 2.3 + seed));
    slope += ring(w - (c + 0.2 + r * 0.6) * cell, t * cell * 0.72, cell * 0.11, (1.0 - t) * (1.0 - t));
  }
  return slope;
}

// What the water sees when it looks up: dusk between leaves, and the lantern.
vec3 garden(float x, float up, float lamp) {
  float leaves = fbm(vec2(x * 0.0085, up * 0.012));
  vec3 dusk = mix(vec3(0.020, 0.056, 0.044), vec3(0.085, 0.175, 0.145), smoothstep(0.34, 0.66, leaves));
  dusk *= mix(1.15, 0.7, smoothstep(0.0, 190.0, up));
  float dx = x - lamp;
  float halo = exp(-dx * dx / 52000.0) * exp(-up / 210.0);
  float wide = 20.0 * uScale + up * 0.07;
  float core = exp(-dx * dx / (wide * wide)) * smoothstep(-14.0, 16.0, up) * exp(-up / 92.0);
  return dusk + vec3(0.42, 0.225, 0.072) * halo * 0.5 + vec3(1.0, 0.63, 0.24) * core * 1.12;
}

// A wet river stone: x offset, y offset from the water line, half width.
vec4 stone(vec2 p, vec2 at, float size, float seed, float lamp, float bob) {
  vec2 q = (p - at) / vec2(size, size * 0.5);
  if (dot(q, q) > 1.9) return vec4(0.0);
  q.x += (noise(vec2(q.y * 1.4, seed)) - 0.5) * 0.34;
  q.y += (noise(vec2(q.x * 1.6 + seed, 2.0)) - 0.5) * 0.3;
  float r2 = dot(q, q);
  float line = 0.26 + (noise(vec2(p.x * 0.12, uTime * 0.7 + seed)) - 0.5) * 0.16 + bob;
  float soft = 1.7 / size;
  float cover = smoothstep(1.0 + soft * 2.0, 1.0 - soft * 2.0, r2) * smoothstep(line + soft * 2.0, line - soft, q.y);
  if (cover <= 0.0) return vec4(0.0);
  float grain = fbm(p * 0.16 / uScale + seed) - 0.5;
  float fine = noise(p * 0.75 + seed) - 0.5;
  vec3 n = normalize(vec3(q.x + grain * 0.7, q.y + grain * 0.55, sqrt(max(0.05, 1.0 - r2)) * 0.95));
  vec3 toLamp = normalize(vec3((lamp - at.x) / 260.0, -0.75, 0.62));
  float reach = 0.24 + 0.76 * exp(-abs(lamp - at.x) / 330.0);
  float warm = max(0.0, dot(n, toLamp)) * reach;
  float sky = max(0.0, -n.y * 0.75 + 0.3);
  float moss = smoothstep(0.1, 0.62, -n.y + grain * 1.5 + 0.06);
  vec3 body = mix(vec3(0.105, 0.125, 0.115), vec3(0.17, 0.19, 0.165), grain + 0.5) * (1.0 + fine * 0.3);
  body = mix(body, vec3(0.10, 0.185, 0.062) * (0.85 + fine * 0.9 + grain), moss * 0.88);
  vec3 lit = body * (vec3(0.30, 0.46, 0.42) * sky + vec3(2.3, 1.45, 0.68) * warm + 0.12);
  float shine = pow(max(0.0, dot(reflect(-toLamp, n), vec3(0.0, 0.0, 1.0))), 26.0) * (1.0 - moss * 0.75) * reach;
  lit += vec3(1.0, 0.75, 0.4) * shine * 0.6 + vec3(0.4, 0.55, 0.5) * pow(sky, 6.0) * 0.2 * (1.0 - moss);
  // Darker where the water keeps it soaked.
  lit *= mix(0.32, 1.0, smoothstep(line, line - 0.42, q.y));
  return vec4(lit, cover);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio;
  float y = p.y - uShore;
  float depth = max(y, 0.0);
  float lamp = uSize.x * 0.885;

  // Under the text the water is still: skip the expensive part.
  float calm = smoothstep(uCalm - 66.0, uCalm - 4.0, depth);
  if (calm >= 1.0) {
    vec2 q = vec2((p.x - uSize.x * 0.5) / (depth + 24.0) * 1.7 - uDrift * 0.86, 1500.0 / (depth + 24.0));
    float faint = noise(q) - noise(q + vec2(0.0, 0.25));
    gl_FragColor = vec4(uGround + vec3(0.5, 0.62, 0.56) * clamp(faint * 0.05, -0.012, 0.02) + (hash(gl_FragCoord.xy) - 0.5) / 160.0, 1.0);
    return;
  }

  // Screen to water plane.
  float s = 1.0 / (depth + 24.0);
  vec2 w = vec2((p.x - uSize.x * 0.5) * s * 62.0, 30000.0 * s);
  float detail = smoothstep(0.0, 34.0, depth);

  float e = 1.6;
  float h0 = swell(w);
  vec2 slope = vec2(swell(w + vec2(e, 0.0)) - h0, swell(w + vec2(0.0, e)) - h0) / e * 34.0;
  slope *= (0.35 + 0.65 * detail) * (0.72 + uWind * 0.28);
  // Rings too far away to see are not worked out.
  vec2 drops = depth < 5.0 ? vec2(0.0) : rain(w, 62.0, 1.0) + rain(w + 31.0, 97.0, 40.0) * 0.9;
  slope += drops * detail * 0.95;
  for (int i = 0; i < ${POND_RINGS}; i++) {
    vec4 g = uRings[i];
    if (g.w <= 0.0) continue;
    vec2 d = (p - g.xy) * vec2(1.0, 2.7);
    slope += ring(d, g.z * 74.0, 13.0, g.w) * 1.5;
  }

  // The further up the mirror, the longer the light is dragged.
  float up = depth * 1.05 + slope.y * (12.0 + depth * 0.42);
  float across = p.x + slope.x * (7.0 + depth * 0.24);
  vec3 seen = garden(across, max(0.0, up), lamp);
  float grazing = mix(0.96, 0.4, smoothstep(0.0, 150.0, depth));
  grazing = clamp(grazing - slope.y * 0.2, 0.12, 1.0);
  vec3 deep = vec3(0.012, 0.034, 0.030);
  vec3 col = mix(deep, seen * 1.35, grazing);

  // Crests catch a thread of light: warm by the lantern, cool elsewhere.
  float near = exp(-abs(p.x - lamp) / 210.0);
  float crest = smoothstep(0.30, 1.05, -slope.y + abs(slope.x) * 0.25);
  col += mix(vec3(0.115, 0.20, 0.172), vec3(0.72, 0.42, 0.15), near) * crest * detail * 0.36;
  col += vec3(0.22, 0.32, 0.29) * smoothstep(0.22, 0.75, length(drops)) * detail * 0.42;

  // Stones by the banks, each with its broken shadow in the water below.
  float k = uScale;
  vec4 stones = vec4(0.0);
  float shade = 0.0;
  for (int i = 0; i < 5; i++) {
    vec3 at = i == 0 ? vec3(uSize.x * 0.045 + 24.0, 44.0, 47.0) : i == 1 ? vec3(uSize.x * 0.045 + 98.0 * k, 60.0, 27.0)
      : i == 2 ? vec3(uSize.x * 0.61, 25.0, 17.0) : i == 3 ? vec3(uSize.x * 0.755, 50.0, 38.0) : vec3(uSize.x * 0.755 + 57.0 * k, 38.0, 20.0);
    vec2 c = vec2(at.x, uShore + at.y);
    float size = at.z * k;
    vec4 one = stone(p, c, size, float(i) * 5.3 + 1.0, lamp, h0 * 0.06);
    stones = mix(stones, vec4(one.rgb, 1.0), one.a);
    vec2 m = (p + vec2(slope.x * 6.0, slope.y * 5.0) - c - vec2(0.0, size * 0.42)) / vec2(size * 1.02, size * 0.62);
    shade = max(shade, smoothstep(1.0, 0.25, dot(m, m)) * step(c.y, p.y));
    // Water parts around it.
    vec2 b = (p - c - vec2(0.0, size * 0.13)) / vec2(size * 1.1, size * 0.33);
    float rim = abs(length(b) - 1.0 + slope.y * 0.05);
    col += vec3(0.26, 0.36, 0.32) * smoothstep(0.13, 0.0, rim) * step(c.y, p.y) * 0.34;
  }
  col *= 1.0 - shade * 0.72;
  col = mix(col, stones.rgb, stones.a);

  // Rain mist lies on the far water, and the far edge is lost in it.
  float mist = exp(-depth / 17.0) * (0.55 + 0.45 * fbm(vec2(p.x * 0.006 - uTime * 0.02, 3.0)));
  col = mix(col, vec3(0.085, 0.145, 0.122) + vec3(0.30, 0.175, 0.06) * exp(-pow((p.x - lamp) / 230.0, 2.0)), mist * 0.5 * (1.0 - stones.a));

  col = col / (1.0 + col * 0.32);
  col = pow(col, vec3(0.80));

  // Quiet, dark water under the text.
  vec3 still = uGround + (col - dot(col, vec3(0.333))) * 0.02 + vec3(0.5, 0.62, 0.56) * clamp(slope.y * -0.035, -0.012, 0.02);
  col = mix(col, still, calm);
  col += (hash(gl_FragCoord.xy) - 0.5) / 160.0;

  float edge = fbm(vec2(p.x * 0.011, 8.0)) * 14.0;
  float alpha = max(smoothstep(-22.0 + edge, 12.0 + edge * 0.4, y), stones.a);
  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * alpha, alpha);
}
`;
