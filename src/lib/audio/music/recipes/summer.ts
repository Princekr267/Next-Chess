import type { MusicRecipe } from "../types";

// ── TUNING KNOBS (edit by ear) ──────────────────────────────────────────────
const BPM = 68; // Calm, unhurried summer breeze ballad
const ROOT_PC = 7; // G major (sunlit, open, relaxing)
const ALT_ROOTS = [5, 0, 2] as const; // F, C, D
const REVERB_DECAY_SEC = 3.2;
const REVERB_WET = 0.3;
const DELAY_WET = 0.16;
const BRIGHTNESS_HZ = 1950;
const MAX_POLYPHONY = 4;
const BARS_PER_CHORD = 2;

/**
 * Summer: calm, light coastal music (soft nylon pluck + warm pad + upright bass) with gentle wind breeze.
 */
export const summerRecipe: MusicRecipe = {
  id: "summer",
  titleWords: ["Coastal Breeze", "Sunlit Veranda", "Warm Drift", "Afternoon Shade", "Harbor Light"],
  rootPc: ROOT_PC,
  altRoots: ALT_ROOTS,
  mode: "major",
  bpm: BPM,
  beatsPerBar: 4,
  progressions: [
    [0, 3, 5, 4], // I - IV - vi - V (warm breezy)
    [0, 2, 3, 4], // I - iii - IV - V (dreamy sunlit)
    [0, 5, 1, 4], // I - vi - ii - V (gentle light jazz)
  ],
  barsPerChord: BARS_PER_CHORD,
  maxPolyphony: MAX_POLYPHONY,
  reverbDecaySec: REVERB_DECAY_SEC,
  reverbWet: REVERB_WET,
  delayWet: DELAY_WET,
  brightnessHz: BRIGHTNESS_HZ,
  ambience: "summerBreeze",
  ambienceGain: 0.32,
  layers: [
    { kind: "pad", role: "chords", gain: 0.13, octave: 3, density: 1, filterHz: 900 },
    { kind: "pluck", role: "chords", gain: 0.22, octave: 4, density: 1, rollSpreadSec: 0.085, filterHz: 1850 },
    { kind: "bass", role: "bass", gain: 0.24, octave: 2, density: 1, filterHz: 340 },
    { kind: "pluck", role: "arpeggio", gain: 0.14, octave: 4, density: 0.52, skipInLite: true, filterHz: 1950 },
    { kind: "pluck", role: "melody", gain: 0.25, octave: 5, density: 0.42, filterHz: 2100 },
  ],
};

export default summerRecipe;
