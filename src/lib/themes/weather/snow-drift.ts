/**
 * Wind-sculpted snowdrift profiles. The footer paints them and the weather
 * engine lands flakes on them, so both read the same numbers.
 */
import { createRandom } from "./weather-core";

const SAMPLES = 97;
/** Drifts are never squeezed narrower than this (px), so dunes stay long on phones. */
export const DRIFT_MIN_WIDTH = 960;

export interface DriftShape {
  /** Lowest and highest snow, as a share of the drift's height. */
  min: number;
  max: number;
  /** Large dune crests across the full width. */
  crests: number;
}

export interface Drift {
  waves: ReadonlyArray<{ freq: number; amp: number; phase: number }>;
  /** Height at u is `offset + scale * sum of the waves`. */
  offset: number;
  scale: number;
  /** Heights left to right, each within [min, max]. */
  profile: Float32Array;
}

/** The skewed sine gives every dune a long windward slope and a short lee side. */
export function createDrift(seed: number, { min, max, crests }: DriftShape): Drift {
  const rand = createRandom(seed);
  const waves = [
    { freq: crests, amp: 1 },
    { freq: crests * 2.3, amp: 0.3 },
    { freq: crests * 5.1, amp: 0.045 },
  ].map((w) => ({ ...w, phase: rand() * Math.PI * 2 }));

  const raw = Array.from({ length: SAMPLES }, (_, i) =>
    waves.reduce((sum, w) => {
      const theta = (i / (SAMPLES - 1)) * w.freq * Math.PI * 2 + w.phase;
      return sum + w.amp * Math.sin(theta + 0.55 * Math.sin(theta));
    }, 0),
  );
  const low = Math.min(...raw);
  const scale = (max - min) / (Math.max(...raw) - low || 1);
  const offset = min - low * scale;
  return { waves, offset, scale, profile: Float32Array.from(raw, (v) => offset + v * scale) };
}

/** Height of one drift at `u` (0..1 across), as a share of the drift's height. */
export function driftHeight({ waves, offset, scale }: Drift, u: number): number {
  const sum = waves.reduce((total, w) => {
    const theta = u * w.freq * Math.PI * 2 + w.phase;
    return total + w.amp * Math.sin(theta + 0.55 * Math.sin(theta));
  }, 0);
  return offset + scale * sum;
}

/** Highest snow at each sample: the line where flakes come to rest. */
export function driftSkyline(profiles: readonly Float32Array[]): Float32Array {
  return Float32Array.from(profiles[0], (_, i) => Math.max(...profiles.map((p) => p[i])));
}

/** Three overlapping drifts, back to front. */
export const FOOTER_DRIFTS = [
  createDrift(23, { min: 0.5, max: 0.62, crests: 0.9 }),
  createDrift(71, { min: 0.38, max: 0.55, crests: 1.2 }),
  createDrift(5, { min: 0.29, max: 0.45, crests: 0.8 }),
] as const;

export const FOOTER_SKYLINE = driftSkyline(FOOTER_DRIFTS.map((d) => d.profile));

/** The same drifts for the shader: a vec4 per wave, with offset and scale in the spare slots. */
export const DRIFT_UNIFORM = Float32Array.from(
  FOOTER_DRIFTS.flatMap(({ waves, offset, scale }) =>
    waves.flatMap((w, i) => [w.freq, w.amp, w.phase, [offset, scale, 0][i]]),
  ),
);
