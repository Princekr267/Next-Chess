/**
 * Wind-sculpted snowdrift profiles. The footer draws them and the weather
 * engine lands flakes on them, so both read the same numbers.
 */
import { createRandom } from "./weather-core";

export const DRIFT_VIEW = { width: 1440, height: 72 } as const;
const SAMPLES = 49;

export interface DriftShape {
  /** Lowest and highest snow, as a share of the drift's height. */
  min: number;
  max: number;
  /** Large dune crests across the full width. */
  crests: number;
}

/**
 * Heights left to right, each within [min, max]. The skewed sine gives every
 * dune a long windward slope and a short lee side.
 */
export function driftProfile(seed: number, { min, max, crests }: DriftShape): Float32Array {
  const rand = createRandom(seed);
  const waves = [
    { freq: crests, amp: 1 },
    { freq: crests * 2.3, amp: 0.36 },
    { freq: crests * 5.1, amp: 0.09 },
  ].map((w) => ({ ...w, phase: rand() * Math.PI * 2 }));

  const raw = Array.from({ length: SAMPLES }, (_, i) =>
    waves.reduce((sum, w) => {
      const theta = (i / (SAMPLES - 1)) * w.freq * Math.PI * 2 + w.phase;
      return sum + w.amp * Math.sin(theta + 0.55 * Math.sin(theta));
    }, 0),
  );
  const low = Math.min(...raw);
  const span = Math.max(...raw) - low || 1;
  return Float32Array.from(raw, (v) => min + ((v - low) / span) * (max - min));
}

/** Highest snow at each sample: the line where flakes come to rest. */
export function driftSkyline(profiles: readonly Float32Array[]): Float32Array {
  return Float32Array.from(profiles[0], (_, i) => Math.max(...profiles.map((p) => p[i])));
}

const r = (n: number) => String(Math.round(n * 10) / 10);

/** Smooth crest line in `DRIFT_VIEW`; `closed` fills down to `base`. */
export function driftPath(
  profile: Float32Array,
  closed: boolean,
  base: number = DRIFT_VIEW.height,
): string {
  const { width, height } = DRIFT_VIEW;
  const last = profile.length - 1;
  const y = (i: number) => height * (1 - profile[Math.max(0, Math.min(last, i))]);
  const step = width / last;
  let d = `M0 ${r(y(0))}`;
  for (let i = 1; i < profile.length; i += 1) {
    // Catmull-Rom tangents, so slopes run through the samples without steps.
    const c1 = y(i - 1) + (y(i) - y(i - 2)) / 6;
    const c2 = y(i) - (y(i + 1) - y(i - 1)) / 6;
    d += `C${r((i - 2 / 3) * step)} ${r(c1)} ${r((i - 1 / 3) * step)} ${r(c2)} ${r(i * step)} ${r(y(i))}`;
  }
  return closed ? `${d}V${base}H0Z` : d;
}

/** Three overlapping drifts, back to front. */
export const FOOTER_DRIFTS = {
  back: driftProfile(23, { min: 0.42, max: 0.98, crests: 1.6 }),
  middle: driftProfile(71, { min: 0.26, max: 0.8, crests: 2.2 }),
  front: driftProfile(5, { min: 0.12, max: 0.56, crests: 1.4 }),
} as const;

export const FOOTER_SKYLINE = driftSkyline(Object.values(FOOTER_DRIFTS));
