import type { AudioPackId } from "@/lib/themes/types";

/**
 * Per-theme sound parameters (raw Web Audio only, no audio files).
 * Adjust frequencies, filter Q, and gains here to tune each theme's tactile feel.
 */
export interface SfxTimbre {
  /** Base body pitch for normal move tap (Hz). */
  bodyFreq: number;
  /** Oscillator waveform for body resonance. */
  bodyWave: OscillatorType;
  /** Secondary partial ratio (used for ceramic/glass/brass overtones). */
  overtoneRatio: number;
  /** Relative gain of secondary partial (0 = pure wood/felt). */
  overtoneGain: number;
  /** Noise burst bandpass center frequency (Hz). */
  noiseFreq: number;
  /** Noise burst filter Q. */
  noiseQ: number;
  /** Noise burst peak gain. */
  noiseGain: number;
  /** Decay duration of normal move (seconds). */
  moveDecay: number;
  /** Base chime pitch for check / notifications (Hz). */
  chimeFreq: number;
  /** Waveform for tonal cues / jingles. */
  jingleWave: OscillatorType;
  /** Notes (Hz) for button sounds; all of them sound well together. */
  scale: readonly number[];
  /** How one note rings. */
  note: { overtone: number; overtoneGain: number; attack: number; ring: number; gain: number };
}

export const SFX_TIMBRES: Record<AudioPackId, SfxTimbre> = {
  classic: {
    // Wooden tap: bandpassed noise burst + short ~180 Hz sine thump
    bodyFreq: 180,
    bodyWave: "sine",
    overtoneRatio: 2.0,
    overtoneGain: 0.08,
    noiseFreq: 1100,
    noiseQ: 2.4,
    noiseGain: 0.28,
    moveDecay: 0.075,
    chimeFreq: 523.25, // C5
    jingleWave: "triangle",
    // Felt piano, G major pentatonic
    scale: [196, 220, 246.94, 293.66, 329.63, 392, 440, 493.88, 587.33, 659.25],
    note: { overtone: 2, overtoneGain: 0.22, attack: 0.012, ring: 1.0, gain: 0.17 },
  },
  frost: {
    // Glass/ice tick: high FM-like crisp transient, very short
    bodyFreq: 1180,
    bodyWave: "sine",
    overtoneRatio: 2.76,
    overtoneGain: 0.42,
    noiseFreq: 4200,
    noiseQ: 3.5,
    noiseGain: 0.16,
    moveDecay: 0.055,
    chimeFreq: 880, // A5
    jingleWave: "sine",
    // Glass bells, A minor pentatonic
    scale: [440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51, 1567.98],
    note: { overtone: 2.76, overtoneGain: 0.16, attack: 0.004, ring: 1.3, gain: 0.1 },
  },
  summer: {
    // Terracotta/ceramic clink: two inharmonic partials
    bodyFreq: 460,
    bodyWave: "triangle",
    overtoneRatio: 2.31,
    overtoneGain: 0.48,
    noiseFreq: 2100,
    noiseQ: 2.8,
    noiseGain: 0.18,
    moveDecay: 0.06,
    chimeFreq: 659.25, // E5
    jingleWave: "triangle",
    // Marimba, C major pentatonic
    scale: [261.63, 293.66, 329.63, 392, 440, 523.25, 587.33, 659.25, 783.99, 880],
    note: { overtone: 3.98, overtoneGain: 0.2, attack: 0.003, ring: 0.55, gain: 0.2 },
  },
  monsoon: {
    // Heavy resin on wet slate: warm low knock + soft water-damped transient
    bodyFreq: 155,
    bodyWave: "sine",
    overtoneRatio: 1.5,
    overtoneGain: 0.14,
    noiseFreq: 950,
    noiseQ: 1.2,
    noiseGain: 0.24,
    moveDecay: 0.085,
    chimeFreq: 440, // A4
    jingleWave: "sine",
    // Kalimba in the rain, D minor pentatonic
    scale: [146.83, 174.61, 196, 220, 261.63, 293.66, 349.23, 392, 440, 523.25],
    note: { overtone: 3, overtoneGain: 0.14, attack: 0.005, ring: 0.9, gain: 0.2 },
  },
};

export function getSfxTimbre(packId: AudioPackId): SfxTimbre {
  return SFX_TIMBRES[packId] ?? SFX_TIMBRES.classic;
}
