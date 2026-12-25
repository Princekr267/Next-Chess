import { FOOTER_SKYLINE } from "./snow-drift";
import {
  computeGroundY,
  createEnv,
  createForceField,
  createParticles,
  createRandom,
  glintAlpha,
  groundYAt,
  INITIAL_QUALITY,
  isInClearColumn,
  naturalWind,
  nextQuality,
  particleCount,
  pointerStir,
  QUALITY_CONFIG,
  snowDriftWind,
  stepParticles,
  WEATHER_PRESETS,
  WIND_MAX,
  windFromScroll,
  type WeatherKind,
} from "./weather-core";
import { MAX_RAIN_DENSITY, type RainLook } from "./storm";
import { getWeatherCompanions } from "./weather-companions";

/** Fraction-of-viewport light source that warms nearby raindrops. */
export interface WeatherLight {
  x: number;
  y: number;
  radius: number;
}

export interface WeatherEngineOptions {
  kind: WeatherKind;
  /** `/play`: lower density, and the board column stays clear. */
  gameRoute: boolean;
  light?: WeatherLight | null;
  /** How hard it rains at first; `setRain` changes it later. */
  rain?: RainLook;
}

export interface WeatherEngineHandle {
  /** Eases the running rain to a new strength. */
  setRain: (look: RainLook) => void;
  dispose: () => void;
}

const MIN_FRAME_MS = 1000 / 45;
const GEOMETRY_POLL_MS = 1000;
const POINTER_IDLE_MS = 900;
/** How quickly rain follows the slider (1/s). */
const RAIN_SETTLE = 1.8;
const BOARD_MARGIN_PX = 20;
const MIN_FREE_WIDTH_PX = 96;
const EFFECT_SLOTS = 64;
const EFFECT_LIFE: Record<WeatherKind, number> = { rain: 0.42, snow: 0.7 };
const TAU = Math.PI * 2;

/** Gradient stops per depth band: far flakes are crisp points, near ones soft. */
const FLAKE_SOFTNESS = [
  ["ff", 0.55, "e0"],
  ["f0", 0.45, "a6"],
  ["b8", 0.5, "66"],
] as const;
/** Every 30th flake (always a near one) is a visible six-armed crystal. */
const CRYSTAL_EVERY = 30;
const CRYSTAL_OFFSET = 2;

/** Soft round flake, drawn once so no blur filter runs per frame. */
function createFlakeSprite(colour: string, band: number): HTMLCanvasElement | null {
  const sprite = document.createElement("canvas");
  sprite.width = 32;
  sprite.height = 32;
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  const [core, stop, alpha] = FLAKE_SOFTNESS[band];
  const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 16);
  g.addColorStop(0, `${colour}${core}`);
  g.addColorStop(stop, `${colour}${alpha}`);
  g.addColorStop(1, `${colour}00`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return sprite;
}

/** Six-armed crystal with paired side branches, also drawn just once. */
function createCrystalSprite(colour: string): HTMLCanvasElement | null {
  const sprite = document.createElement("canvas");
  sprite.width = 48;
  sprite.height = 48;
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  ctx.strokeStyle = colour;
  ctx.lineCap = "round";
  ctx.lineWidth = 1.8;
  ctx.translate(24, 24);
  ctx.beginPath();
  for (let arm = 0; arm < 6; arm += 1) {
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -21);
    for (const [at, reach] of [[9, 5], [14, 6]] as const) {
      ctx.moveTo(-reach, -at - reach * 0.75);
      ctx.lineTo(0, -at);
      ctx.lineTo(reach, -at - reach * 0.75);
    }
    ctx.rotate(Math.PI / 3);
  }
  ctx.stroke();
  return sprite;
}

/** Small four-point sparkle for flakes near the cursor, drawn once. */
function createGlintSprite(colour: string): HTMLCanvasElement | null {
  const sprite = document.createElement("canvas");
  sprite.width = 32;
  sprite.height = 32;
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = colour;
  ctx.translate(16, 16);
  ctx.beginPath();
  ctx.moveTo(0, -15);
  for (let i = 0; i < 4; i += 1) {
    ctx.quadraticCurveTo(1.2, -1.2, 15, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill();
  return sprite;
}

/** Splash size and strength per depth band, far -> near. */
const SPLASH_SCALE = [0.4, 0.75, 1.2] as const;
const SPLASH_ALPHA = [0.4, 0.8, 1] as const;
/** Streak sprite width (px) per depth band; near drops are wider and softer. */
const STREAK_WIDTH = [1, 2, 4] as const;
/** One drop in this many can nudge a leaf, so leaves dip rather than shake. */
const LEAF_HIT_SHARE = 5;

/**
 * Rain streak with a bright head and a fading tail, drawn once. Softness comes
 * from stacked translucent strips, so no blur filter ever runs.
 */
function createStreakSprite(colour: string, width: number): HTMLCanvasElement | null {
  const sprite = document.createElement("canvas");
  sprite.width = width * 2;
  sprite.height = 64;
  const ctx = sprite.getContext("2d");
  if (!ctx) return null;
  const tail = ctx.createLinearGradient(0, 0, 0, 64);
  tail.addColorStop(0, `${colour}00`);
  tail.addColorStop(0.55, `${colour}4d`);
  tail.addColorStop(0.92, `${colour}ff`);
  tail.addColorStop(1, `${colour}00`);
  ctx.fillStyle = tail;
  ctx.globalAlpha = 1 / width;
  for (let i = 0; i < width; i += 1) ctx.fillRect(i, 0, (width - i) * 2, 64);
  return sprite;
}

/**
 * Runs one rain or snow canvas behind the page: a single capped rAF loop, one
 * IntersectionObserver on the footer, and passive listeners only.
 */
export function createWeatherEngine(
  canvas: HTMLCanvasElement,
  options: WeatherEngineOptions,
): WeatherEngineHandle {
  const maybeCtx = canvas.getContext("2d");
  if (!maybeCtx) return { setRain: () => {}, dispose: () => {} };
  const ctx = maybeCtx;

  const base = WEATHER_PRESETS[options.kind];
  const isRain = base.kind === "rain";
  const fallSpeed: [number, number, number] = [...base.fallSpeed];
  // Rain keeps room for a downpour, and its fall speed follows the slider.
  const preset = isRain
    ? { ...base, fallSpeed, maxParticles: Math.round(base.maxParticles * MAX_RAIN_DENSITY) }
    : base;
  let rainTarget: RainLook = options.rain ?? { density: 1, fall: 1, wind: 1 };
  const rain = { ...rainTarget };
  const life = EFFECT_LIFE[preset.kind];
  const coarse =
    typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  const qualityConfig = coarse ? { ...QUALITY_CONFIG, budgetMs: 4 } : QUALITY_CONFIG;

  const rand = createRandom(isRain ? 7919 : 104729);
  const field = createForceField(coarse ? 110 : isRain ? 150 : 140);
  const env = createEnv(field);
  const flakes = isRain ? [] : [0, 1, 2].map((band) => createFlakeSprite(preset.colour, band));
  const crystal = isRain ? null : createCrystalSprite(preset.colour);
  const glint = isRain ? null : createGlintSprite(preset.litColour);
  const streaks = isRain ? STREAK_WIDTH.map((w) => createStreakSprite(preset.colour, w)) : [];
  const litStreaks =
    isRain && options.light ? STREAK_WIDTH.map((w) => createStreakSprite(preset.litColour, w)) : [];
  const companions = getWeatherCompanions();

  // Landing effects: fixed ring buffer, so a downpour never allocates.
  const fxX = new Float32Array(EFFECT_SLOTS);
  const fxAge = new Float32Array(EFFECT_SLOTS).fill(life);
  const fxDepth = new Uint8Array(EFFECT_SLOTS);
  let fxNext = 0;
  const onLand = (x: number, depth: number) => {
    fxX[fxNext] = x;
    fxAge[fxNext] = 0;
    fxDepth[fxNext] = depth;
    fxNext = (fxNext + 1) % EFFECT_SLOTS;
  };

  /** Drops nudge the leaves they pass, but only ever land on the footer. */
  const tapLeaves = (count: number, dt: number) => {
    for (let i = 0; i < count; i += LEAF_HIT_SHARE) {
      const depth = buf.depth[i];
      const y = buf.y[i];
      if (depth === 0 || y <= 0) continue;
      const prevY = y - buf.vy[i] * dt;
      for (const companion of companions) {
        if (companion.hit(buf.x[i], prevY, y, depth)) break;
      }
    }
  };

  let height = 0;
  let covered = false;
  let blocked = false;
  let footerVisible = false;
  /** The pond takes what falls on it, so nothing piles up at its far edge. */
  let overScene = false;
  let quality = INITIAL_QUALITY;
  let avgStepMs = 0;
  let scrollWind = 0;

  const footer = document.querySelector<HTMLElement>("footer.theme-footer");

  const readGeometry = () => {
    const footerTop = footer && footerVisible ? footer.getBoundingClientRect().top : null;
    env.groundY = computeGroundY(height, footerTop);
    env.groundIsFooter = footerTop !== null && footerTop < height;

    // Frost's drift is uneven: flakes settle on its ridge instead of a line.
    env.surface = null;
    const drift = isRain || !footerVisible ? null : document.querySelector("[data-snow-surface]");
    if (drift) {
      const box = drift.getBoundingClientRect();
      if (box.width > 0) {
        env.groundY = height;
        env.surface = {
          left: box.left,
          width: box.width,
          base: box.bottom,
          height: box.height,
          profile: FOOTER_SKYLINE,
        };
      }
    }

    overScene = footerVisible && document.querySelector("[data-ground-scene]") !== null;

    // Fully hidden behind Focus mode. The 3D hero is see-through.
    covered = document.querySelector(".focus-stage") !== null;
    env.clearX0 = 0;
    env.clearX1 = 0;
    blocked = false;
    if (options.gameRoute) {
      const board = document.querySelector(".camp-board-tray");
      if (board) {
        const rect = board.getBoundingClientRect();
        if (rect.width > 0) {
          env.clearX0 = Math.max(0, rect.left - BOARD_MARGIN_PX);
          env.clearX1 = Math.min(env.width, rect.right + BOARD_MARGIN_PX);
          blocked = env.width - (env.clearX1 - env.clearX0) < MIN_FREE_WIDTH_PX;
        }
      }
    }
    for (const companion of companions) companion.measure(covered, env);
  };

  const fit = () => {
    env.width = document.documentElement.clientWidth || window.innerWidth;
    height = window.innerHeight;
    canvas.width = env.width; // DPR 1 by design.
    canvas.height = height;
    readGeometry();
  };
  fit();
  const buf = createParticles(preset, env, rand);

  // ── Input: smoothed in the loop, so handlers only store numbers ──────────
  let targetX = -9999;
  let targetY = -9999;
  let lastInputAt = -Infinity;
  let scrollDelta = 0;
  let lastScrollY = window.scrollY;
  let geometryDirty = false;

  const pushPoint = (x: number, y: number) => {
    const now = performance.now();
    if (now - lastInputAt > POINTER_IDLE_MS) {
      field.x = x;
      field.y = y;
      field.vx = 0;
      field.vy = 0;
    }
    targetX = x;
    targetY = y;
    lastInputAt = now;
  };
  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== "touch") pushPoint(e.clientX, e.clientY);
  };
  const onTouchMove = (e: TouchEvent) => {
    const t = e.touches[0];
    if (t) pushPoint(t.clientX, t.clientY);
  };
  const onScroll = () => {
    const y = window.scrollY;
    scrollDelta += y - lastScrollY;
    lastScrollY = y;
    geometryDirty = true;
  };
  const onResize = () => fit();

  const passive: AddEventListenerOptions = { passive: true };
  window.addEventListener("scroll", onScroll, passive);
  window.addEventListener("resize", onResize, passive);
  if (coarse) window.addEventListener("touchmove", onTouchMove, passive);
  else window.addEventListener("pointermove", onPointerMove, passive);

  let io: IntersectionObserver | null = null;
  if (footer && typeof IntersectionObserver === "function") {
    io = new IntersectionObserver((entries) => {
      footerVisible = Boolean(entries[entries.length - 1]?.isIntersecting);
      geometryDirty = true;
    });
    io.observe(footer);
  }
  // Loading content can move the footer without any scroll event.
  let ro: ResizeObserver | null = null;
  if (typeof ResizeObserver === "function") {
    ro = new ResizeObserver(() => {
      geometryDirty = true;
    });
    ro.observe(document.body);
  }

  // ── Drawing ───────────────────────────────────────────────────────────────
  const drawRain = (count: number) => {
    const light = options.light;
    const lx = light ? light.x * env.width : 0;
    const ly = light ? light.y * height : 0;
    const lr = light ? light.radius : 1;
    for (let band = 0; band < 3; band += 1) {
      const streak = streaks[band];
      const litStreak = litStreaks[band];
      if (!streak) continue;
      const w = STREAK_WIDTH[band];
      for (let i = 0; i < count; i += 1) {
        if (buf.depth[i] !== band) continue;
        const x = buf.x[i];
        const y = buf.y[i];
        if (isInClearColumn(x, env)) continue;
        // Align the sprite's long axis with the drop's velocity.
        const inv = 1 / Math.max(1, Math.sqrt(buf.vx[i] * buf.vx[i] + buf.vy[i] * buf.vy[i]));
        const dx = buf.vx[i] * inv;
        const dy = buf.vy[i] * inv;
        const len = preset.size[band] * buf.scale[i];
        ctx.setTransform(dy, -dx, dx, dy, x, y);
        ctx.globalAlpha = preset.alpha[band];
        ctx.drawImage(streak, -w / 2, -len, w, len);
        if (!litStreak) continue;
        const ox = x - lx;
        const oy = y - ly;
        const near = field.falloff(Math.sqrt(ox * ox + oy * oy), lr);
        if (near > 0.02) {
          ctx.globalAlpha = Math.min(1, near * 1.3);
          ctx.drawImage(litStreak, -w / 2, -len, w, len);
        }
      }
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  };

  const drawSnow = (count: number) => {
    for (let band = 0; band < 3; band += 1) {
      const flake = flakes[band];
      if (!flake) continue;
      for (let i = band; i < count; i += 3) {
        const x = buf.x[i];
        const y = buf.y[i];
        if (isInClearColumn(x, env)) continue;
        ctx.globalAlpha = preset.alpha[band];
        if (crystal && i % CRYSTAL_EVERY === CRYSTAL_OFFSET) {
          const turn = buf.phase[i] + env.timeSec * 0.35;
          const cos = Math.cos(turn);
          const sin = Math.sin(turn);
          const size = 4.2 * buf.scale[i];
          ctx.setTransform(cos, sin, -sin, cos, x, y);
          ctx.drawImage(crystal, -size, -size, size * 2, size * 2);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          continue;
        }
        const r = preset.size[band] * buf.scale[i] * 1.8;
        ctx.drawImage(flake, x - r, y - r, r * 2, r * 2);
      }
    }
  };

  /** Sparkle on flakes inside the force field. */
  const drawGlints = (count: number) => {
    // Only flakes stirred by a moving cursor catch the light, never a ring of them.
    const stir = pointerStir(field);
    if (!glint || field.strength * stir < 0.02 || isInClearColumn(field.x, env)) return;
    for (let i = 0; i < count; i += 3) {
      const dx = buf.x[i] - field.x;
      const dy = buf.y[i] - field.y;
      const near = field.falloff(Math.sqrt(dx * dx + dy * dy), field.radius) * field.strength * stir;
      const alpha = glintAlpha(near, env.timeSec, buf.phase[i]);
      if (alpha < 0.03 || isInClearColumn(buf.x[i], env)) continue;
      const r = 2.6 + buf.depth[i] * 1.2;
      ctx.globalAlpha = alpha;
      ctx.drawImage(glint, buf.x[i] - r, buf.y[i] - r, r * 2, r * 2);
    }
  };

  const drawLandings = (dt: number) => {
    for (let i = 0; i < EFFECT_SLOTS; i += 1) {
      if (fxAge[i] >= life) continue;
      fxAge[i] += dt;
      const t = Math.min(1, fxAge[i] / life);
      const x = fxX[i];
      const y = groundYAt(env, x);
      const k = SPLASH_SCALE[fxDepth[i]];
      const strength = SPLASH_ALPHA[fxDepth[i]];
      if (isRain) {
        ctx.strokeStyle = preset.colour;
        ctx.lineWidth = 1;
        ctx.globalAlpha = (1 - t) * 0.5 * strength;
        ctx.beginPath();
        ctx.ellipse(x, y - 3, (2 + t * 11) * k, (0.6 + t * 2.2) * k, 0, 0, TAU);
        ctx.stroke();
        if (t < 0.55) {
          ctx.globalAlpha *= 0.6;
          const rise = Math.sin((t / 0.55) * Math.PI) * 7 * k;
          ctx.beginPath();
          ctx.moveTo(x - 2, y - 3);
          ctx.lineTo(x - 5 * k, y - 3 - rise);
          ctx.moveTo(x, y - 3);
          ctx.lineTo(x, y - 4 - rise * 1.25);
          ctx.moveTo(x + 2, y - 3);
          ctx.lineTo(x + 5 * k, y - 3 - rise);
          ctx.stroke();
        }
      } else if (flakes[2]) {
        const r = (3 + t * 8) * k;
        ctx.globalAlpha = (1 - t) * 0.42 * strength;
        ctx.drawImage(flakes[2], x - r, y - 1 - r * 0.6, r * 2, r * 0.9);
      }
    }
  };

  // ── One loop ──────────────────────────────────────────────────────────────
  let rafId = 0;
  let last = performance.now();
  let lastPoll = last;
  let cleared = true;

  const frame = (now: number) => {
    rafId = window.requestAnimationFrame(frame);
    const elapsed = now - last;
    if (elapsed < MIN_FRAME_MS) return;
    last = now;
    if (document.hidden) return;

    if (geometryDirty || now - lastPoll > GEOMETRY_POLL_MS) {
      geometryDirty = false;
      lastPoll = now;
      readGeometry();
    }
    const dt = Math.min(0.05, elapsed / 1000);
    env.timeSec += dt;
    scrollWind = windFromScroll(scrollWind, scrollDelta / dt, dt);
    if (isRain) {
      const settle = 1 - Math.exp(-RAIN_SETTLE * dt);
      rain.density += (rainTarget.density - rain.density) * settle;
      rain.fall += (rainTarget.fall - rain.fall) * settle;
      rain.wind += (rainTarget.wind - rain.wind) * settle;
      for (let band = 0; band < 3; band += 1) fallSpeed[band] = base.fallSpeed[band] * rain.fall;
      env.wind = scrollWind + Math.max(-WIND_MAX, Math.min(WIND_MAX, naturalWind(env.timeSec) * rain.wind));
    } else {
      env.wind = scrollWind + snowDriftWind(env.timeSec);
    }
    scrollDelta = 0;

    const active = now - lastInputAt < POINTER_IDLE_MS;
    const ease = 1 - Math.exp(-14 * dt);
    field.strength += ((active ? 1 : 0) - field.strength) * (1 - Math.exp(-6 * dt));
    if (active) {
      const px = field.x;
      const py = field.y;
      field.x += (targetX - px) * ease;
      field.y += (targetY - py) * ease;
      field.vx += (Math.max(-900, Math.min(900, (field.x - px) / dt)) - field.vx) * ease;
      field.vy += (Math.max(-900, Math.min(900, (field.y - py) / dt)) - field.vy) * ease;
    }

    // Touch screens move leaves with wind only.
    for (const companion of companions) companion.step(dt, coarse ? null : field, env.wind);

    if (covered || blocked) {
      if (!cleared) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        cleared = true;
      }
      return;
    }

    const calm = particleCount(base, {
      mobile: coarse || env.width < 768,
      game: options.gameRoute,
      quality: quality.level,
    });
    const count = isRain ? Math.round(calm * rain.density) : calm;

    const started = performance.now();
    stepParticles(buf, count, dt, preset, env, rand, onLand);
    if (isRain && companions.size > 0) tapLeaves(count, dt);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (isRain) drawRain(count);
    else {
      drawSnow(count);
      drawGlints(count);
    }
    if (!overScene) drawLandings(dt);
    ctx.globalAlpha = 1;
    cleared = false;
    avgStepMs += (performance.now() - started - avgStepMs) * 0.1;
    quality = nextQuality(quality, avgStepMs, elapsed, qualityConfig);
  };
  rafId = window.requestAnimationFrame(frame);

  let disposed = false;
  return {
    setRain: (look) => {
      rainTarget = look;
    },
    dispose: () => {
      if (disposed) return;
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("pointermove", onPointerMove);
      io?.disconnect();
      ro?.disconnect();
      for (const companion of companions) companion.reset();
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
