import { GROUND_NOISE } from "../ground/ground-noise";

/** Dents the snow can hold at once. */
export const DENT_SLOTS = 10;

/**
 * Fresh snow at the edge of a wood, for Frost's footer, as one fragment shader.
 * Moonlight comes low from the left. A pawn and a rook have been left out in
 * it. The crest lines are the ones in `snow-drift.ts`, so falling flakes rest
 * on the snow that is drawn.
 */
export const SNOWFIELD_FRAGMENT = `
precision highp float;
uniform vec2 uSize;      // css px
uniform float uRatio;    // device px per css px
uniform float uShore;    // px of scenery above the footer's top edge
uniform float uCalm;     // px below that edge where text begins
uniform float uScale;    // smaller trees and pieces on phones
uniform float uTime;
uniform float uBlow;     // how far the wind has carried the loose powder
uniform float uGust;     // 0..1
uniform float uSpan;     // px the crest lines are stretched over
uniform float uRise;     // px the drift heights are a share of
uniform vec4 uCrest[9];  // three waves per drift, back to front: freq, amp, phase, (offset, scale, 0)
uniform vec4 uDents[${DENT_SLOTS}]; // x, y, radius, depth 0..1
uniform vec4 uPawn;      // x, foot y, height, snow on top 0..1
uniform vec4 uRook;
uniform vec3 uTouch;     // pointer x, y, strength
uniform vec3 uGround;

${GROUND_NOISE}

const vec3 MOON = vec3(-0.62, -0.56, 0.55);

float wave(vec4 w, float u) {
  float t = u * w.x * 6.2831853 + w.z;
  return w.y * sin(t + 0.55 * sin(t));
}
// Height of a crest in px, up from the foot of the drifts.
float crest(vec4 a, vec4 b, vec4 c, float x) {
  float u = x / uSpan;
  return (a.w + b.w * (wave(a, u) + wave(b, u) + wave(c, u))) * uRise;
}

// A scoop with a soft thrown-up rim: height, and its slope on screen.
vec3 dent(vec2 p, vec4 k) {
  vec2 q = (p - k.xy) * vec2(1.0, 2.0) / k.z;
  float r2 = dot(q, q);
  if (r2 > 5.0) return vec3(0.0);
  float r = sqrt(r2) + (noise(p * 0.13 + k.xy) - 0.5) * 0.52;
  float bowl = exp(-r * r * 2.1);
  float rim = 0.38 * exp(-(r - 1.12) * (r - 1.12) * 7.0);
  float slope = 4.2 * r * bowl - 14.0 * (r - 1.12) * rim;
  return vec3(rim - bowl, slope * q / max(0.05, sqrt(r2)) * vec2(1.0, 2.0) / k.z) * k.w;
}
vec3 dents(vec2 p) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${DENT_SLOTS}; i++) if (uDents[i].w > 0.001) sum += dent(p, uDents[i]);
  return sum;
}

// Pillows over whatever lies buried, then finer lumps. A height in px.
float relief(vec2 q, float seed) {
  float pillow = noise(q * vec2(0.0070, 0.020) + seed) * 21.0;
  float lump = noise(q * vec2(0.021, 0.052) + seed + 9.0) * 5.2;
  float crumb = noise(q * vec2(0.11, 0.22) + seed + 4.0) * 0.62;
  return pillow + lump + crumb;
}

// Colour of one drift, d px below its crest.
vec3 snow(vec2 p, float d, float slope, float seed, float near, vec3 hole) {
  vec2 q = vec2(p.x, d * (0.85 + 8.0 / (d + 12.0))) / mix(0.62, 1.12, near);
  float h = relief(q, seed);
  vec2 g = vec2(relief(q + vec2(2.0, 0.0), seed) - h, relief(q + vec2(0.0, 2.0), seed) - h) * 0.5;
  g += hole.yz * 9.0;
  float crown = exp(-d / 20.0);
  vec3 n = normalize(vec3(-g.x * 1.35 + slope * 0.9 * (0.3 + 0.7 * crown), -0.36 - crown * 0.40 - g.y * 0.80, 0.80));
  float lit = clamp(dot(n, normalize(MOON)), 0.0, 1.0);

  vec3 col = mix(vec3(0.395, 0.500, 0.620), vec3(0.690, 0.775, 0.850), smoothstep(0.05, 0.62, lit));
  col = mix(col, vec3(0.950, 0.970, 0.985), smoothstep(0.52, 0.98, lit));
  // Light carries through the thin lip of the crest.
  col += vec3(0.09, 0.10, 0.10) * exp(-d / 2.6) * smoothstep(0.2, 0.8, lit);
  // Deep in a scoop, only blue light is left.
  col *= 1.0 - vec3(0.34, 0.24, 0.14) * clamp(-hole.x * 1.15, 0.0, 1.0);
  // Crystals up close
  float grain = hash(floor(p * uRatio) + seed) - 0.5;
  float coarse = noise(p * 0.85 + seed) - 0.5;
  return col + grain * mix(0.020, 0.050, near) + coarse * mix(0.015, 0.045, near);
}

// One rank of firs with snow on their boughs. Colour and cover.
vec4 firs(vec2 at, float cell, float seed, float tall, vec3 air, float haze) {
  vec4 found = vec4(0.0);
  for (int i = -1; i <= 1; i++) {
    float c = floor(at.x / cell) + float(i);
    float r = hash(vec2(c, seed)), r2 = hash(vec2(c, seed + 3.0));
    if (r2 < 0.20) continue;
    float high = tall * (0.52 + 0.48 * r);
    float v = 1.0 - at.y / high;
    if (v < 0.0 || v > 1.12) continue;
    float dx = at.x - (c + 0.28 + r2 * 0.44) * cell;
    float tiers = floor(5.0 + r * 3.0);
    // Boughs droop, so each tier hangs lower at its tips.
    float reach = high * (0.045 + 0.27 * v);
    float hang = v * tiers - abs(dx) / reach * 0.42 + (noise(vec2(dx * 0.6 + c * 9.0, v * 16.0)) - 0.5) * 0.34;
    float tier = fract(hang);
    float wide = reach * (0.50 + 0.50 * tier) * smoothstep(0.0, 0.05, v);
    float soft = 0.9 / uRatio;
    float body = smoothstep(soft, -soft, abs(dx) - wide);
    if (body <= 0.0) continue;
    float load = smoothstep(0.62, 0.12, tier) * smoothstep(0.30, 0.55, noise(vec2(dx * 0.32 + c * 5.0, v * 11.0)) + 0.22);
    float side = 0.62 + 0.38 * smoothstep(0.5, -0.8, dx / max(1.0, wide));
    vec3 needles = vec3(0.034, 0.062, 0.078) * (0.7 + 0.6 * tier);
    vec3 col = mix(needles, vec3(0.70, 0.80, 0.88) * side, load * 0.92);
    col = mix(col, air, haze * (0.62 + 0.38 * smoothstep(0.3, 1.0, v)));
    found = mix(found, vec4(col, 1.0), body);
  }
  return found;
}

// Half-widths of the turned pieces, foot (0) to top (1), as a share of height.
float pawnShape(float t) {
  float body = mix(0.27, 0.105, smoothstep(0.02, 0.60, t));
  body = max(body, 0.33 * smoothstep(0.17, 0.10, t));
  float collar = 0.195 * sqrt(max(0.0, 1.0 - pow((t - 0.605) / 0.045, 2.0)));
  float head = sqrt(max(0.0, 0.0335 - pow(t - 0.812, 2.0)));
  return max(max(body * step(t, 0.70), collar), head);
}
float rookShape(float t) {
  float body = mix(0.285, 0.170, smoothstep(0.02, 0.50, t));
  body = max(body, 0.34 * smoothstep(0.17, 0.10, t));
  float collar = 0.235 * sqrt(max(0.0, 1.0 - pow((t - 0.655) / 0.035, 2.0)));
  float top = mix(0.185, 0.250, smoothstep(0.70, 0.79, t)) * step(0.68, t) * step(t, 0.985);
  return max(max(body * step(t, 0.72), collar), top);
}
float shapeOf(float t, float kind) { return kind < 0.5 ? pawnShape(t) : rookShape(t); }

// A turned piece of dark polished stone with snow lying on it. Colour and cover.
vec4 piece(vec2 p, vec4 at, float kind) {
  vec2 q = vec2(p.x - at.x, at.y - p.y) / at.z;
  float lean = kind < 0.5 ? 0.10 : -0.07;
  q = vec2(q.x - q.y * lean, q.y + q.x * lean);
  if (abs(q.x) > 0.42 || q.y < -0.05 || q.y > 1.22) return vec4(0.0);
  float soft = 0.8 / (at.z * uRatio);
  float t = q.y;
  float r = t > 1.0 ? 0.0 : shapeOf(t, kind);
  float cover = r > 0.0 ? smoothstep(soft, -soft, abs(q.x) - r) : 0.0;
  // The rook's battlements
  if (kind > 0.5 && t > 0.885) cover *= smoothstep(-soft, soft, abs(abs(q.x) - 0.105) - 0.034);

  float nx = clamp(q.x / max(r, 0.01), -1.0, 1.0);
  float dr = (shapeOf(min(t + 0.012, 0.995), kind) - shapeOf(max(t - 0.012, 0.0), kind)) / 0.024;
  vec3 n = normalize(vec3(nx, clamp(dr, -2.5, 2.5) * 0.75, sqrt(max(0.02, 1.0 - nx * nx))));
  float moon = max(0.0, dot(n, normalize(MOON)));
  vec3 col = vec3(0.030, 0.044, 0.060) + vec3(0.110, 0.155, 0.205) * moon;
  col += vec3(0.62, 0.76, 0.88) * pow(max(0.0, dot(n, normalize(vec3(-0.60, -0.34, 0.72)))), 34.0) * 0.85;
  // Snow all round throws light back up; the edges catch it most.
  float edge = pow(abs(nx), 3.0);
  col += vec3(0.20, 0.29, 0.38) * edge * (0.45 + 0.55 * smoothstep(0.7, 0.0, t));

  // Snow on every ledge that faces the sky, and heaped on top
  float bite = (noise(q * 26.0 + kind * 7.0) - 0.5) * 0.030;
  float ledge = kind < 0.5 ? 0.645 : 0.690;
  float onLedge = smoothstep(0.022, 0.010, abs(t - ledge - 0.004 + bite * 0.5)) * step(abs(q.x), 0.19 + kind * 0.045);
  float base = smoothstep(0.215, 0.195, t + bite + abs(q.x) * 0.10);
  float topY = kind < 0.5 ? 0.905 : 0.985;
  vec2 c = vec2(q.x + 0.012, t - topY) / vec2(kind < 0.5 ? 0.150 : 0.262, kind < 0.5 ? 0.105 : 0.088);
  c.y += c.x * c.x * (kind < 0.5 ? 0.62 : 0.10);
  float cap = smoothstep(1.0 + soft * 8.0, 1.0 - soft * 8.0, dot(c, c) + bite * 7.0) * step(-0.42 + bite * 9.0, c.y);
  cap *= smoothstep(0.0, 0.35, at.w - (hash(floor(q * 30.0)) * 0.3));
  float fallen = max(max(onLedge, base) * cover, cap);
  float bright = clamp(0.52 - c.x * 0.30 + c.y * 0.32, 0.0, 1.0);
  vec3 white = mix(vec3(0.46, 0.57, 0.69), vec3(0.96, 0.98, 0.99), mix(0.62 - nx * 0.30, bright, step(0.5, cap)));
  col = mix(col, white, fallen);
  return vec4(col, max(cover, cap));
}

// Dry grass that the snow has not covered.
float grass(vec2 p, vec2 foot, float size, float seed) {
  vec2 q = p - foot;
  if (abs(q.x) > size || q.y > 6.0 || q.y < -size * 1.1) return 0.0;
  float ink = 0.0;
  for (int i = 0; i < 6; i++) {
    float k = float(i), r = hash(vec2(seed, k));
    float v = clamp(-q.y / (size * (0.45 + 0.55 * r)), -0.2, 1.05);
    if (v > 1.0) continue;
    float sway = sin(uTime * (0.9 + r) + k) * (0.6 + 2.2 * uGust);
    float x = (r - 0.5) * size * 0.34 + (hash(vec2(k, seed + 2.0)) - 0.42) * size * 0.95 * v * v + sway * v * v;
    ink = max(ink, smoothstep(1.15, 0.25, abs(q.x - x) + v * 0.35) * (1.0 - 0.4 * v));
  }
  return ink;
}

// Crystals that catch the moon for a moment as the light finds them.
float glitter(vec2 p, float cell, float rare, float bright) {
  vec2 g = floor(p / cell);
  float pick = hash(g + 77.0);
  if (pick < rare) return 0.0;
  float r = hash(g + 11.0);
  vec2 o = p - (g + 0.25 + 0.5 * vec2(r, hash(g + 23.0))) * cell;
  float on = pow(max(0.0, sin(uTime * (0.35 + r * 0.8) + r * 90.0)), 10.0);
  float core = exp(-dot(o, o) * 1.9);
  float rays = 0.40 * (exp(-abs(o.x) * 1.1 - abs(o.y) * 5.5) + exp(-abs(o.y) * 1.1 - abs(o.x) * 5.5)) * step(0.7, r);
  return (core + rays) * min(1.0, on + bright);
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uSize.y * uRatio - gl_FragCoord.y) / uRatio;
  float up = uRise - p.y;
  float calm = smoothstep(uShore + uCalm - 40.0, uShore + uCalm + 4.0, p.y);

  float h0 = crest(uCrest[0], uCrest[1], uCrest[2], p.x);
  float h1 = crest(uCrest[3], uCrest[4], uCrest[5], p.x);
  float h2 = crest(uCrest[6], uCrest[7], uCrest[8], p.x);
  float s0 = (crest(uCrest[0], uCrest[1], uCrest[2], p.x + 3.0) - h0) / 3.0;
  float s1 = (crest(uCrest[3], uCrest[4], uCrest[5], p.x + 3.0) - h1) / 3.0;
  float s2 = (crest(uCrest[6], uCrest[7], uCrest[8], p.x + 3.0) - h2) / 3.0;
  // Fresh snow heaps up; its edge is never ruled.
  float heap = (noise(vec2(p.x * 0.055, 3.0)) - 0.5) * 3.2 + (noise(vec2(p.x * 0.26, 8.0)) - 0.5) * 0.9;
  h1 += heap * 0.7;
  h2 += heap;
  // A scoop near a crest bites into its outline.
  h1 += dents(vec2(p.x, uRise - h1)).x * 7.0;
  h2 += dents(vec2(p.x, uRise - h2)).x * 7.0;
  float d0 = h0 - up, d1 = h1 - up, d2 = h2 - up;
  float soft = 0.75 / uRatio + 0.25;
  float a0 = smoothstep(-soft * 2.0, soft * 2.0, d0), a1 = smoothstep(-soft, soft, d1), a2 = smoothstep(-soft, soft, d2);

  // Night air among the trees
  float mist = exp(-max(up - h0, 0.0) / 30.0);
  vec3 air = mix(vec3(0.090, 0.130, 0.165), vec3(0.335, 0.425, 0.500), mist);
  float fade = smoothstep(0.0, 26.0, p.y);
  vec4 scene = vec4(air, mist * 0.80 * fade);

  if (up > h0 - 4.0) {
    float over = up - h0 + 3.0;
    vec4 far = firs(vec2(p.x + 7.0, over + noise(vec2(p.x * 0.011, 2.0)) * 6.0), 19.0 * uScale + 3.0, 5.0, 46.0 * uScale + 4.0, air, 0.80);
    scene = mix(scene, vec4(far.rgb, 1.0), far.a * fade);
    float stand = smoothstep(0.30, 0.52, noise(vec2(p.x * 0.0050, 17.0)));
    vec4 near = firs(vec2(p.x, over + 2.0 + (1.0 - stand) * 40.0), 38.0 * uScale + 4.0, 9.0, 84.0 * uScale + 4.0, air, 0.30);
    scene = mix(scene, vec4(near.rgb, 1.0), near.a * fade);
  }

  vec3 hole = calm < 1.0 ? dents(p) : vec3(0.0);
  vec2 to = (p - uTouch.xy) * vec2(1.0, 1.6);
  float torch = exp(-dot(to, to) / 7000.0) * uTouch.z;

  if (a0 > 0.0 && a1 < 1.0) {
    vec3 one = snow(p, max(d0, 0.0), s0, 3.0, 0.0, vec3(0.0));
    one = mix(one, vec3(0.300, 0.385, 0.460), 0.58);
    one *= 1.0 - vec3(0.22, 0.17, 0.11) * exp(-max(-d1, 0.0) / 14.0);
    scene = mix(scene, vec4(one, 1.0), a0);
  }
  if (a1 > 0.0 && a2 < 1.0) {
    vec3 one = snow(p, max(d1, 0.0), s1, 19.0, 0.5, hole);
    one = mix(one, vec3(0.420, 0.520, 0.610), 0.24);
    one *= 1.0 - vec3(0.24, 0.17, 0.10) * exp(-max(-d2, 0.0) / 15.0);
    scene = mix(scene, vec4(one, 1.0), a1);
  }

  // The pieces stand behind the nearest drift, which has buried their feet.
  float stalks = max(grass(p, uPawn.xy + vec2(uPawn.z * 0.62, -uPawn.z * 0.10), uPawn.z * 0.52, 3.0),
                     grass(p, uRook.xy + vec2(-uRook.z * 0.66, -uRook.z * 0.12), uRook.z * 0.60, 8.0));
  stalks = max(stalks, grass(p, vec2(uSize.x * 0.44, uRise - crest(uCrest[6], uCrest[7], uCrest[8], uSize.x * 0.44) + 4.0), 30.0 * uScale, 21.0));
  scene = mix(scene, vec4(mix(vec3(0.16, 0.17, 0.17), vec3(0.62, 0.68, 0.72), smoothstep(0.35, 0.75, noise(p * 0.4))), 1.0), stalks * 0.85);
  vec4 pawn = piece(p, uPawn, 0.0);
  scene = mix(scene, vec4(pawn.rgb, 1.0), pawn.a);
  vec4 rook = piece(p, uRook, 1.0);
  scene = mix(scene, vec4(rook.rgb, 1.0), rook.a);

  if (a2 > 0.0 && calm < 1.0) {
    vec3 one = snow(p, max(d2, 0.0), s2, 47.0, 1.0, hole);
    // Each piece's shadow leans away from the moon, across the drift in front.
    vec2 sp = vec2(p.x - uPawn.x - d2 * 1.5 - 5.0, d2 - 7.0) / vec2(uPawn.z * 0.34, 17.0 * uScale + 4.0);
    vec2 sr = vec2(p.x - uRook.x - d2 * 1.5 - 5.0, d2 - 8.0) / vec2(uRook.z * 0.36, 20.0 * uScale + 4.0);
    float shadow = max(exp(-dot(sp, sp) * 1.1), exp(-dot(sr, sr) * 1.1));
    one *= 1.0 - vec3(0.44, 0.33, 0.20) * shadow;

    // Loose powder running low over the surface
    vec2 run = vec2(p.x * 0.0062 - uBlow, p.y * 0.045 + 0.4 * sin(p.x * 0.006 + uTime * 0.10));
    float veil = smoothstep(0.52, 0.86, noise(run) * 0.6 + noise(run * vec2(3.1, 2.0) - vec2(uBlow * 0.7, 0.0)) * 0.4);
    one = mix(one, vec3(0.93, 0.965, 0.99), veil * (0.2 + 0.8 * uGust) * 0.22);
    one += vec3(0.024, 0.028, 0.030) * torch;
    scene = mix(scene, vec4(one, 1.0), a2);
  }
  float white = max(a1, a2) * (1.0 - max(pawn.a, rook.a) * (1.0 - a2));
  if (white > 0.0 && calm < 1.0) {
    float spark = glitter(p, 9.0, 0.950, torch * 0.7) + glitter(p + 31.0, 5.0, 0.972, torch * 0.5) * 0.6;
    scene.rgb += vec3(0.55, 0.62, 0.68) * spark * (1.0 - calm) * white;
  }

  // Powder smoking off the crests
  float over = up - max(h1, h2);
  if (over > -2.0) {
    vec2 s = vec2(p.x * 0.0085 - uBlow * 1.7, over * 0.034 - uTime * 0.04);
    float puff = smoothstep(0.36, 0.92, noise(s) * 0.62 + noise(s * vec2(2.9, 2.3) - vec2(uBlow, 0.0)) * 0.38);
    float smoke = puff * exp(-max(over, 0.0) / (6.0 + 10.0 * uGust)) * (0.10 + 0.42 * uGust);
    scene = vec4(mix(scene.rgb, vec3(0.80, 0.88, 0.94), smoke), max(scene.a, smoke));
  }

  // Under the text the snow is packed flat.
  vec3 firm = uGround + (fbm(p * vec2(0.007, 0.022) + 5.0) - 0.5) * 0.050 + (hash(gl_FragCoord.xy) - 0.5) * 0.020;
  scene = mix(scene, vec4(firm, 1.0), calm);
  gl_FragColor = vec4(clamp(scene.rgb, 0.0, 1.0) * scene.a, scene.a);
}
`;
