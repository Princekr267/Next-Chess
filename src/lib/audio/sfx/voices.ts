import type { AudioPackId } from "@/lib/themes/types";

/**
 * Per-theme SFX timbre parameters (raw Web Audio only — zero audio files).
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
  },
};

export function getSfxTimbre(packId: AudioPackId): SfxTimbre {
  return SFX_TIMBRES[packId] ?? SFX_TIMBRES.classic;
}
