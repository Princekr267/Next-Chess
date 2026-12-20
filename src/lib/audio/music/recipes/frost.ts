import type { MusicRecipe } from "../types";

// ── TUNING KNOBS (edit by ear) ──────────────────────────────────────────────
const BPM = 78; // Gentle 3/4 Christmas / New Year music-box waltz
const ROOT_PC = 2; // D major (bright, cozy holiday warmth)
const ALT_ROOTS = [5, 7, 0] as const; // F, G, C
const REVERB_DECAY_SEC = 4.6;
const REVERB_WET = 0.44;
const DELAY_WET = 0.2;
const BRIGHTNESS_HZ = 2900;
const MAX_POLYPHONY = 4;
const BARS_PER_CHORD = 1;

/**
 * Frost: hushed snowfall + movie-like ice cracks/shimmers + joyful light Christmas/New Year celesta waltz.
 */
export const frostRecipe: MusicRecipe = {
  id: "frost",
  titleWords: ["Snowlight Waltz", "Starlit Window", "Winter Eve", "New Year Chimes", "Clear Frost"],
  rootPc: ROOT_PC,
  altRoots: ALT_ROOTS,
  mode: "major",
  bpm: BPM,
  beatsPerBar: 3, // Classic joyful holiday 3/4 waltz!
  progressions: [
    [0, 3, 4, 0], // I - IV - V - I (warm carol cadence)
    [0, 5, 3, 4], // I - vi - IV - V (nostalgic Christmas feel)
    [0, 2, 3, 0], // I - iii - IV - I (gentle wonder)
  ],
  barsPerChord: BARS_PER_CHORD,
  maxPolyphony: MAX_POLYPHONY,
  reverbDecaySec: REVERB_DECAY_SEC,
  reverbWet: REVERB_WET,
  delayWet: DELAY_WET,
  brightnessHz: BRIGHTNESS_HZ,
  ambience: "frostSnow",
  ambienceGain: 0.28,
  layers: [
    { kind: "pad", role: "chords", gain: 0.14, octave: 3, density: 1, filterHz: 1150 },
    { kind: "feltPiano", role: "chords", gain: 0.19, octave: 4, density: 1, rollSpreadSec: 0.065, filterHz: 1400 },
    { kind: "celesta", role: "melody", gain: 0.28, octave: 5, density: 0.56, filterHz: 3200 },
    { kind: "celesta", role: "arpeggio", gain: 0.13, octave: 5, density: 0.36, skipInLite: true, filterHz: 3000 },
    { kind: "sleighSparkle", role: "percussion", gain: 0.032, octave: 5, density: 0.35, skipInLite: true, filterHz: 5400 },
  ],
};

export default frostRecipe;
