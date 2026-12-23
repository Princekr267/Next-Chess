import type { AudioPackId } from "@/lib/themes/types";

export type ScaleMode =
  | "major"
  | "minor"
  | "dorian"
  | "lydian"
  | "majorPentatonic"
  | "minorPentatonic";

export type VoiceKind =
  | "pad"
  | "feltPiano"
  | "celesta"
  | "glassBell"
  | "rhodes"
  | "strings"
  | "pluck"
  | "bass"
  | "sleighSparkle"
  | "shaker"
  | "brush";

export type AmbienceKind =
  | "none"
  | "rain"
  | "wind"
  | "vinylCrackle"
  | "summerBreeze"
  | "frostSnow"
  | "monsoonStorm"
  | "hearthRoom"
  | "forestWind";

export interface RecipeLayer {
  kind: VoiceKind;
  role: "chords" | "melody" | "arpeggio" | "bass" | "percussion";
  /** Relative layer volume in linear gain (0..1). */
  gain: number;
  /** Octave offset from MIDI root (e.g. 2 for bass, 3-4 for chords, 5 for melody). */
  octave: number;
  /** Probability [0..1] that a scheduled step triggers. */
  density: number;
  /** Optional chord roll spread in seconds (0 = simultaneous, 0.08 = harp-like roll). */
  rollSpreadSec?: number;
  /** Whether to skip this layer when lite mode (reduceEffects / reduced motion) is on. */
  skipInLite?: boolean;
  /** Optional lowpass filter cutoff in Hz. */
  filterHz?: number;
}

export interface MusicRecipe {
  id: AudioPackId;
  /** Display title base prefix (e.g. "Glass Garden"). */
  titleWords: readonly string[];
  /** Root pitch class (0 = C, 2 = D, ..., 11 = B). */
  rootPc: number;
  /** Alternate root pitch classes picked deterministically from seed. */
  altRoots: readonly number[];
  mode: ScaleMode;
  bpm: number;
  /** Beats per bar (default 4; use 3 for a gentle holiday waltz). */
  beatsPerBar?: 3 | 4;
  /** Chord progressions expressed as 0-based scale degrees. */
  progressions: readonly (readonly number[])[];
  /** Bars per chord. */
  barsPerChord: number;
  /** Max simultaneous polyphony across melodic/chord layers. */
  maxPolyphony: number;
  /** Reverb decay in seconds (skipped in lite mode). */
  reverbDecaySec: number;
  /** Reverb wet mix (0..1). */
  reverbWet: number;
  /** Feedback delay wet mix (0..1). */
  delayWet: number;
  /** Master lowpass filter brightness (Hz). */
  brightnessHz: number;
  /** Ambient nature foley texture. */
  ambience: AmbienceKind;
  /** Ambience gain (0..1). */
  ambienceGain: number;
  /** Instrument layers. */
  layers: readonly RecipeLayer[];
}

export interface MusicSnapshot {
  isPlaying: boolean;
  packId: AudioPackId;
  seed: number;
  nowPlaying: string;
  canGoPrevious: boolean;
  liteMode: boolean;
  activeToneNodes: number;
  createdToneNodes: number;
  disposedToneNodes: number;
  activePieceCount: number;
}
