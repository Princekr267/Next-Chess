import type { MusicRecipe } from "../types";

// ── TUNING KNOBS (edit by ear) ──────────────────────────────────────────────
const BPM = 62;
const ROOT_PC = 0; // C major (warm, calm parlor feel)
const ALT_ROOTS = [5, 7, 2] as const; // F, G, D
const REVERB_DECAY_SEC = 3.6;
const REVERB_WET = 0.36;
const DELAY_WET = 0.14;
const BRIGHTNESS_HZ = 1650;
const MAX_POLYPHONY = 4;
const BARS_PER_CHORD = 2;

/**
 * Classic: calm, cozy wooden chess parlor — warm felt piano + velvety pad + faint hearth warmth.
 */
export const classicRecipe: MusicRecipe = {
  id: "classic",
  titleWords: ["Amber Study", "Fireside Waltz", "Carved Maple", "Evening Prelude", "Quiet Opening"],
  rootPc: ROOT_PC,
  altRoots: ALT_ROOTS,
  mode: "major",
  bpm: BPM,
  beatsPerBar: 4,
  progressions: [
    [0, 5, 3, 4], // I - vi - IV - V
    [0, 3, 5, 4], // I - IV - vi - V
    [0, 2, 3, 4], // I - iii - IV - V
  ],
  barsPerChord: BARS_PER_CHORD,
  maxPolyphony: MAX_POLYPHONY,
  reverbDecaySec: REVERB_DECAY_SEC,
  reverbWet: REVERB_WET,
  delayWet: DELAY_WET,
  brightnessHz: BRIGHTNESS_HZ,
  ambience: "hearthRoom",
  ambienceGain: 0.15,
  layers: [
    { kind: "pad", role: "chords", gain: 0.16, octave: 3, density: 1, filterHz: 780 },
    { kind: "feltPiano", role: "chords", gain: 0.2, octave: 4, density: 1, rollSpreadSec: 0.08, filterHz: 1180 },
    { kind: "feltPiano", role: "arpeggio", gain: 0.15, octave: 4, density: 0.62, skipInLite: true, filterHz: 1250 },
    { kind: "feltPiano", role: "melody", gain: 0.3, octave: 5, density: 0.45, filterHz: 1550 },
  ],
};

export default classicRecipe;
