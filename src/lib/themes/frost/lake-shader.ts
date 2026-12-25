import { GROUND_NOISE } from "../ground/ground-noise";

/**
 * A frozen lake at night for Frost's footer, as one fragment shader.
 *
 * Clear black ice seen at a low angle. Cracks are drawn once at the surface and
 * once as a pale sheet falling away beneath it, which is what gives ice its
 * depth. Bubbles hang in it, snow lies on it in patches, and the wind drags
 * loose snow across. On the far shore: firs, and one lit window.
 */
export const LAKE_FRAGMENT = `
precision highp float;
uniform vec2 uSize;     // css px
uniform float uRatio;   // device px per css px
uniform float uShore;   // px of far shore above the ice
uniform float uCalm;    // px below the shore line where text begins
uniform float uTime;
uniform float uDrift;   // how far the wind has carried the loose snow
uniform float uGust;    // 0..1
uniform float uScale;   // smaller rocks on phones
uniform vec3 uTouch;    // pointer x, y, strength
uniform vec3 uGround;

${GROUND_NOISE}

vec2 hash2(vec2 p) { return vec2(hash(p), hash(p.yx + 41.7)); }

// Distance to the nearest edge between cells, and that edge's direction.
vec3 cracks(vec2 p) {
  vec2 n = floor(p), f = fract(p);
  vec2 mr = vec2(0.0);
  float md = 9.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + hash2(n + g) - f;
    float d = dot(r, r);
    if (d < md) { md = d; mr = r; }
  }
  vec3 best = vec3(9.0, 0.0, 1.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    vec2 r = g + hash2(n + g) - f;
    vec2 e = r - mr;
    if (dot(e, e) < 0.0001) continue;
    e = normalize(e);
    float d = dot(0.5 * (mr + r), e);
    if (d < best.x) best = vec3(d, e);
  }
  return best;
}

// Pointed firs along the far shore, as a height in px.
float firs(float x, float cell, float seed, float tall) {
  float h = 0.0;
  for (int i = -1; i <= 1; i++) {
    float c = floor(x / cell) + float(i);
    float r = hash(vec2(c, seed));
    float top = tall * (0.45 + 0.55 * r) * step(0.12, hash(vec2(c, seed + 3.0)));
    float d = abs(x - (c + 0.25 + r * 0.5) * cell);
    float up = top - d * (2.3 + r * 0.8);
    // Boughs step in and out on the way up.
    up += (fract(up * 0.19 + r) - 0.5) * 3.4 * smoothstep(0.0, 6.0, d + 2.0);
    h = max(h, up);
  }
  return h;
}

// A rock with fresh snow on its back. Returns colour and cover.
vec4 rock(vec2 p, vec2 at, float size, float seed, float lamp) {
  vec2 q = (p - at) / vec2(size, size * 0.56);
  if (dot(q, q) > 2.0) return vec4(0.0);
  q.x += (noise(vec2(q.y * 1.5, seed)) - 0.5) * 0.36;
  q.y += (noise(vec2(q.x * 1.7 + seed, 2.0)) - 0.5) * 0.3;
  float r2 = dot(q, q);
  float soft = 1.7 / size;
  float line = 0.34 + (noise(vec2(p.x * 0.08, seed)) - 0.5) * 0.2;
  float cover = smoothstep(1.0 + soft * 2.0, 1.0 - soft * 2.0, r2) * smoothstep(line + soft * 3.0, line - soft, q.y);
  if (cover <= 0.0) return vec4(0.0);
  float grain = fbm(p * 0.13 / uScale + seed) - 0.5;
  float fine = noise(p * 0.8 + seed) - 0.5;
  vec3 n = normalize(vec3(q.x + grain * 0.6, q.y + grain * 0.5, sqrt(max(0.05, 1.0 - r2))));
  float side = sign(lamp - at.x);
  float reach = exp(-abs(lamp - at.x) / 420.0);
  float snow = smoothstep(-0.02, 0.2, -n.y * 0.9 + grain * 0.55 - 0.16);
  vec3 stoneCol = mix(vec3(0.055, 0.080, 0.100), vec3(0.120, 0.155, 0.180), grain + 0.5) * (1.0 + fine * 0.5);
  float sky = clamp(-n.y * 0.7 + 0.35, 0.0, 1.0);
  float warm = max(0.0, dot(n, normalize(vec3(side, -0.35, 0.5)))) * reach;
  vec3 snowCol = mix(vec3(0.20, 0.32, 0.42), vec3(0.80, 0.90, 0.96), smoothstep(0.1, 0.95, sky + fine * 0.10)) + vec3(0.42, 0.24, 0.08) * warm;
  vec3 col = mix(stoneCol * (0.5 + sky), snowCol, snow);
  col *= mix(0.55, 1.0, smoothstep(line, line - 0.4, q.y));
  return vec4(col, cover);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio;
  float y = p.y - uShore;
  float depth = max(y, 0.0);
  float lamp = uSize.x * 0.79;
  float calm = smoothstep(uCalm - 58.0, uCalm + 6.0, depth);

  // Far shore: two ranks of firs standing in frozen mist.
  if (y < 0.0) {
    float up = -y;
    float haze = exp(-up / 30.0);
    float far = firs(p.x + 11.0, 17.0, 5.0, 27.0) + noise(vec2(p.x * 0.012, 1.0)) * 12.0 - 4.0;
    float near = firs(p.x, 25.0, 9.0, 40.0) * smoothstep(0.42, 0.62, noise(vec2(p.x * 0.0046, 7.0))) + 2.0;
    vec3 air = mix(vec3(0.085, 0.130, 0.165), vec3(0.21, 0.29, 0.345), haze);
    float glow = exp(-pow((p.x - lamp) / 90.0, 2.0) - up / 26.0);
    air += vec3(0.42, 0.24, 0.09) * glow * 0.6;
    float a1 = smoothstep(-0.9, 0.9, far - up), a2 = smoothstep(-0.9, 0.9, near - up);
    vec3 col = mix(air, mix(vec3(0.075, 0.115, 0.145), air, haze * 0.55), a1);
    // Snow lies on the boughs that face the sky.
    float rime = smoothstep(0.5, 0.85, noise(vec2(p.x * 0.55, up * 0.8)));
    col = mix(col, mix(vec3(0.030, 0.052, 0.070) + vec3(0.17, 0.225, 0.26) * rime, air, haze * 0.30), a2);
    // A cabin: roof under snow, one warm window.
    vec2 h = vec2(p.x - lamp, up);
    float wall = step(abs(h.x), 13.0) * step(h.y, 11.0);
    float roof = step(h.y, 20.0 - abs(h.x) * 0.56) * step(10.5, h.y);
    float cap = roof * step(16.0 - abs(h.x) * 0.56, h.y);
    col = mix(col, vec3(0.034, 0.045, 0.055), max(wall, roof));
    col = mix(col, vec3(0.62, 0.73, 0.80), cap);
    float pane = step(abs(h.x + 3.0), 3.6) * step(abs(h.y - 5.2), 2.8) * (1.0 - step(abs(h.x + 3.0), 0.5));
    col = mix(col, vec3(1.0, 0.74, 0.36), pane);
    float body = max(max(a1 * 0.85, a2), max(wall, roof));
    float alpha = max(body, max(haze * 0.72, glow * 0.6)) * smoothstep(uShore, uShore - 12.0, up);
    gl_FragColor = vec4(col * alpha, alpha);
    return;
  }

  // Screen to ice plane, and how much plane one pixel covers.
  float s = 1.0 / (depth + 24.0);
  vec2 w = vec2((p.x - uSize.x * 0.5) * s * 62.0, 30000.0 * s);
  vec2 unit = vec2(62.0 * s, 30000.0 * s * s);
  float detail = smoothstep(3.0, 40.0, depth);

  float cloud = fbm(w * vec2(0.011, 0.007) + 3.0);
  vec3 col = mix(vec3(0.018, 0.045, 0.066), vec3(0.060, 0.135, 0.175), smoothstep(0.32, 0.72, cloud));
  // Night sky mirrored at the far end.
  col += vec3(0.115, 0.175, 0.210) * exp(-depth / 34.0);

  // The window's light, drawn long across the ice.
  float dx = (p.x - lamp + 3.0) + (noise(vec2(depth * 0.22, 4.0)) - 0.5) * 7.0;
  float wide = 6.0 + depth * 0.16;
  float streak = exp(-dx * dx / (wide * wide)) * exp(-depth / 66.0);
  col += vec3(0.95, 0.56, 0.20) * streak * (0.55 + 0.45 * noise(vec2(p.x * 0.1, depth * 0.5)));
  col += vec3(0.30, 0.17, 0.06) * exp(-dx * dx / 16000.0) * exp(-depth / 60.0) * 0.7;

  vec2 touch = (p - uTouch.xy) * vec2(1.0, 1.9);
  float torch = exp(-dot(touch, touch) / 9000.0) * uTouch.z;

  if (calm < 1.0) {
    vec2 warp = (vec2(fbm(w * 0.021), fbm(w * 0.021 + 17.0)) - 0.5) * 30.0;
    // Large fractures
    vec3 big = cracks((w + warp) / 92.0);
    float px = big.x * 92.0 / length(big.yz * unit);
    float some = smoothstep(0.30, 0.52, noise(w * 0.017 + 9.0));
    float line = smoothstep(1.5, 0.15, px) * mix(0.35, 1.0, some);
    // The sheet below: only on the side it leans to, fading with depth.
    float lean = clamp(dot(big.yz, vec2(0.28, 0.96)), 0.0, 1.0);
    float grainy = 0.55 + 0.45 * noise(vec2(w.x * 0.35, w.y * 0.05));
    float sheet = lean * exp(-px / (3.0 + depth * 0.13)) * grainy * some;
    // Fine ones between them
    vec3 small = cracks((w - warp * 0.6) / 33.0 + 20.0);
    float fine = smoothstep(1.1, 0.1, small.x * 33.0 / length(small.yz * unit)) * smoothstep(0.50, 0.70, noise(w * 0.026 + 31.0));
    col += vec3(0.16, 0.34, 0.42) * sheet * detail * 0.85;
    col += vec3(0.62, 0.80, 0.88) * (line * 0.62 + fine * 0.26) * detail * (0.7 + 0.5 * exp(-abs(dx) / 260.0));
    col += (vec3(0.42, 0.68, 0.80) * (line * 0.9 + fine * 0.7 + sheet * 0.8) + vec3(0.020, 0.050, 0.065)) * torch;

    // Breath caught on its way up, one disc above another
    vec2 cell = floor(w / 27.0);
    float pick = hash(cell + 3.0);
    if (pick < 0.42 * smoothstep(0.50, 0.66, noise(w * 0.012 + 50.0))) {
      vec2 c = (cell + 0.32 + hash2(cell) * 0.36) * 27.0;
      for (int i = 0; i < 3; i++) {
        float k = float(i);
        float size = (6.8 - k * 1.7) * (0.55 + pick * 1.3);
        float d = length(w - c - vec2(k * 1.2, -k * 8.0)) / size;
        float disc = smoothstep(1.0, 0.86, d) * (0.34 + 0.66 * smoothstep(0.35, 0.95, d));
        col += vec3(0.36, 0.52, 0.60) * disc * (0.52 - k * 0.14) * detail;
      }
    }

    // Wind-packed snow lying in long patches
    float lie = fbm(w * vec2(0.0075, 0.012) + 71.0) + (fbm(w * vec2(0.05, 0.09)) - 0.5) * 0.20;
    float patchy = smoothstep(0.545, 0.60, lie);
    float ridge = noise(w * vec2(0.055, 0.17) + 5.0);
    vec3 snow = mix(vec3(0.23, 0.35, 0.44), vec3(0.64, 0.77, 0.85), smoothstep(0.2, 0.8, ridge) * 0.75 + smoothstep(0.56, 0.68, lie) * 0.25);
    snow += vec3(0.50, 0.29, 0.10) * exp(-dx * dx / 14000.0) * exp(-depth / 90.0);
    col = mix(col, snow, patchy * 0.86);
  }

  // Loose snow streaming low over the ice
  vec2 run = vec2(w.x * 0.0085 - uDrift, w.y * 0.030 + 0.35 * sin(w.x * 0.006 + uTime * 0.12));
  float veil = smoothstep(0.50, 0.80, noise(run) * 0.62 + noise(run * vec2(2.7, 2.2) - vec2(uDrift * 0.6, 0.0)) * 0.38);
  float thread = smoothstep(0.55, 0.9, noise(vec2(w.x * 0.026 - uDrift * 2.9, w.y * 0.21)));
  float blown = veil * (0.35 + 0.65 * thread) * (0.32 + 0.68 * uGust) * smoothstep(0.0, 14.0, depth);
  // Parts around the pointer, like snow around a boot
  blown *= 1.0 - 0.8 * exp(-dot(touch, touch) / 2600.0) * uTouch.z;
  col = mix(col, vec3(0.60, 0.73, 0.81) + vec3(0.25, 0.10, -0.05) * exp(-abs(dx) / 120.0), blown * 0.46);

  // Rocks frozen in by the banks, with snow blown up against them
  float k = uScale;
  for (int i = 0; i < 5; i++) {
    vec3 at = i == 0 ? vec3(uSize.x * 0.045 + 22.0, 40.0, 50.0) : i == 1 ? vec3(uSize.x * 0.045 + 104.0 * k, 58.0, 26.0)
      : i == 2 ? vec3(uSize.x * 0.40, 22.0, 15.0) : i == 3 ? vec3(uSize.x * 0.93, 46.0, 44.0) : vec3(uSize.x * 0.93 - 66.0 * k, 60.0, 22.0);
    vec2 c = vec2(at.x, uShore + at.y);
    float size = at.z * k;
    vec2 b = (p - c - vec2(size * 0.16, size * 0.24)) / vec2(size * 1.5, size * 0.36);
    float heap = smoothstep(1.0, 0.35, dot(b, b) + (noise(p * 0.11 + at.x) - 0.5) * 0.5);
    col = mix(col, mix(vec3(0.24, 0.36, 0.45), vec3(0.62, 0.75, 0.83), smoothstep(0.7, -0.6, b.y)), heap * 0.9);
    vec4 one = rock(p, c, size, float(i) * 4.7 + 2.0, lamp);
    col = mix(col, one.rgb, one.a);
  }

  // A few crystals catch the light, each for a moment
  vec2 g = floor(p / 5.0);
  float star = hash(g + 77.0);
  if (star > 0.988) {
    vec2 o = p - (g + 0.5) * 5.0;
    float on = pow(max(0.0, sin(uTime * (0.7 + star * 40.0 - 39.0) + star * 900.0)), 14.0);
    col += vec3(0.75, 0.90, 1.0) * on * (1.0 - calm) * detail * (exp(-dot(o, o) * 0.9) + 0.35 * exp(-abs(o.x) * 1.4 - abs(o.y) * 5.0));
  }

  // Frozen mist over the far edge
  float mist = exp(-depth / 13.0);
  col = mix(col, vec3(0.21, 0.29, 0.345) + vec3(0.40, 0.23, 0.08) * exp(-pow((p.x - lamp) / 110.0, 2.0)), mist * 0.72);

  // Dark, quiet ice under the text
  col = mix(col, uGround + (col - 0.12) * 0.045, calm);
  col += (hash(gl_FragCoord.xy) - 0.5) / 180.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;
