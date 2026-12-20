import type { MusicRecipe } from "../types";

// ── TUNING KNOBS (edit by ear) ──────────────────────────────────────────────
const BPM = 56; // Slow, meditative, deeply calming rain ballad
const ROOT_PC = 2; // D
const ALT_ROOTS = [9, 7, 0] as const; // A, G, C
const REVERB_DECAY_SEC = 4.8;
const REVERB_WET = 0.46;
const DELAY_WET = 0.22;
const BRIGHTNESS_HZ = 1480;
const MAX_POLYPHONY = 4;
const BARS_PER_CHORD = 2;

/**
 * Monsoon: breathing rain + water-droplet plinks + distant rolling thunder + calm soulful Rhodes & felt piano.
 */
export const monsoonRecipe: MusicRecipe = {
  id: "monsoon",
  titleWords: ["Rain on Water", "Distant Thunder", "Wet Courtyard", "Evening Glass", "Silver Drops"],
  rootPc: ROOT_PC,
  altRoots: ALT_ROOTS,
  mode: "dorian",
  bpm: BPM,
  beatsPerBar: 4,
  progressions: [
    [0, 3, 5, 4], // i7 - IV7 - VI - v7 (lush, peaceful, misty)
    [0, 6, 5, 3], // i - VII - VI - IV (cinematic calm rain)
    [0, 3, 0, 5], // i - IV - i - VI (gentle meditation)
  ],
  barsPerChord: BARS_PER_CHORD,
  maxPolyphony: MAX_POLYPHONY,
  reverbDecaySec: REVERB_DECAY_SEC,
  reverbWet: REVERB_WET,
  delayWet: DELAY_WET,
  brightnessHz: BRIGHTNESS_HZ,
  ambience: "monsoonStorm",
  ambienceGain: 0.36,
  layers: [
    { kind: "pad", role: "chords", gain: 0.16, octave: 3, density: 1, filterHz: 760 },
    { kind: "rhodes", role: "chords", gain: 0.22, octave: 3, density: 1, rollSpreadSec: 0.095, filterHz: 1220 },
    { kind: "bass", role: "bass", gain: 0.22, octave: 2, density: 1, filterHz: 260 },
    { kind: "feltPiano", role: "melody", gain: 0.28, octave: 5, density: 0.38, filterHz: 1380 },
    { kind: "rhodes", role: "arpeggio", gain: 0.11, octave: 4, density: 0.36, skipInLite: true, filterHz: 1300 },
  ],
};

export default monsoonRecipe;
