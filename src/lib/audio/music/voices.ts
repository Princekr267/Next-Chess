import type { InputNode } from "tone";
import type { ToneModuleApi } from "./tone-bridge";
import type { MusicRecipe, RecipeLayer, VoiceKind } from "./types";

export interface Disposable {
  dispose: () => unknown;
}

export interface TriggerablePoly {
  triggerAttackRelease: (
    notes: string | string[],
    duration: string | number,
    time?: number,
    velocity?: number,
  ) => unknown;
}

export interface TriggerableMono {
  triggerAttackRelease: (
    note: string,
    duration: string | number,
    time?: number,
    velocity?: number,
  ) => unknown;
}

export interface TriggerableNoise {
  triggerAttackRelease: (
    duration: string | number,
    time?: number,
    velocity?: number,
  ) => unknown;
}

export interface BuiltLayer {
  layer: RecipeLayer;
  poly?: TriggerablePoly;
  mono?: TriggerableMono;
  noise?: TriggerableNoise;
}

export interface BuiltPieceRig {
  /** Output GainNode connected to native `musicBus` (used for equal-power crossfade). */
  outputGain: {
    gain: {
      value: number;
      cancelScheduledValues: (time: number) => unknown;
      setValueAtTime: (value: number, time: number) => unknown;
      linearRampToValueAtTime: (value: number, time: number) => unknown;
      setTargetAtTime: (value: number, time: number, constant: number) => unknown;
    };
    connect: (destination: unknown) => unknown;
    disconnect: () => unknown;
    dispose: () => unknown;
  };
  layers: BuiltLayer[];
  disposables: Disposable[];
  createdCount: number;
  disposeAll: () => number;
}

function createVoiceNode(
  tone: ToneModuleApi,
  kind: VoiceKind,
  maxPolyphony: number,
  register: <T extends Disposable>(node: T) => T,
): {
  node: { connect: (dest: InputNode) => unknown; dispose: () => unknown };
  poly?: TriggerablePoly;
  mono?: TriggerableMono;
  noise?: TriggerableNoise;
} {
  switch (kind) {
    case "pad": {
      // Silky warm ambient pad — slow breathing envelope, zero sharp transient
      const synth = register(
        new tone.PolySynth(tone.Synth, {
          oscillator: { type: "triangle" },
          envelope: { attack: 1.8, decay: 1.2, sustain: 0.72, release: 3.4 },
        }),
      );
      synth.maxPolyphony = Math.max(1, maxPolyphony);
      return { node: synth, poly: synth };
    }
    case "feltPiano": {
      // Intimate warm felt piano (muffled soft hammer, natural long decay)
      const synth = register(
        new tone.PolySynth(tone.Synth, {
          oscillator: { type: "triangle" },
          envelope: { attack: 0.042, decay: 2.2, sustain: 0.12, release: 1.6 },
        }),
      );
      synth.maxPolyphony = Math.max(1, maxPolyphony);
      return { node: synth, poly: synth };
    }
    case "celesta": {
      // Twinkling Christmas / New Year music-box celesta (pure, warm, zero harsh clang)
      const synth = register(
        new tone.PolySynth(tone.FMSynth, {
          harmonicity: 3.0,
          modulationIndex: 2.6,
          oscillator: { type: "sine" },
          modulation: { type: "sine" },
          envelope: { attack: 0.008, decay: 1.75, sustain: 0.02, release: 1.6 },
          modulationEnvelope: { attack: 0.003, decay: 0.65, sustain: 0.0, release: 0.45 },
        }),
      );
      synth.maxPolyphony = Math.max(1, maxPolyphony);
      return { node: synth, poly: synth };
    }
    case "glassBell": {
      const synth = register(
        new tone.PolySynth(tone.FMSynth, {
          harmonicity: 2.0,
          modulationIndex: 1.8,
          oscillator: { type: "sine" },
          modulation: { type: "sine" },
          envelope: { attack: 0.015, decay: 1.6, sustain: 0.04, release: 2.4 },
          modulationEnvelope: { attack: 0.01, decay: 0.55, sustain: 0.0, release: 0.8 },
        }),
      );
      synth.maxPolyphony = Math.max(1, maxPolyphony);
      return { node: synth, poly: synth };
    }
    case "rhodes": {
      // Silky mellow lo-fi electric piano (soft tine, warm bloom)
      const synth = register(
        new tone.PolySynth(tone.FMSynth, {
          harmonicity: 1.0,
          modulationIndex: 1.15,
          oscillator: { type: "sine" },
          modulation: { type: "sine" },
          envelope: { attack: 0.025, decay: 1.35, sustain: 0.24, release: 1.8 },
          modulationEnvelope: { attack: 0.012, decay: 0.42, sustain: 0.05, release: 0.65 },
        }),
      );
      synth.maxPolyphony = Math.max(1, maxPolyphony);
      return { node: synth, poly: synth };
    }
    case "strings": {
      const synth = register(
        new tone.PolySynth(tone.Synth, {
          oscillator: { type: "sawtooth" },
          envelope: { attack: 1.5, decay: 0.8, sustain: 0.78, release: 2.8 },
        }),
      );
      synth.maxPolyphony = Math.max(1, maxPolyphony);
      return { node: synth, poly: synth };
    }
    case "pluck": {
      // Soft nylon coastal guitar / mellow harp pluck
      const synth = register(
        new tone.PolySynth(tone.Synth, {
          oscillator: { type: "triangle" },
          envelope: { attack: 0.012, decay: 0.62, sustain: 0.08, release: 0.9 },
        }),
      );
      synth.maxPolyphony = Math.max(1, maxPolyphony);
      return { node: synth, poly: synth };
    }
    case "bass": {
      const synth = register(
        new tone.Synth({
          oscillator: { type: "sine" },
          envelope: { attack: 0.04, decay: 0.55, sustain: 0.52, release: 0.95 },
        }),
      );
      return { node: synth, mono: synth };
    }
    case "sleighSparkle": {
      // Delicate high festive shimmer (ultra-soft holiday sparkle on strong beats)
      const synth = register(
        new tone.NoiseSynth({
          noise: { type: "white" },
          envelope: { attack: 0.02, decay: 0.24, sustain: 0, release: 0.18 },
        }),
      );
      return { node: synth, noise: synth };
    }
    case "shaker": {
      const synth = register(
        new tone.NoiseSynth({
          noise: { type: "pink" },
          envelope: { attack: 0.012, decay: 0.07, sustain: 0, release: 0.05 },
        }),
      );
      return { node: synth, noise: synth };
    }
    case "brush": {
      const synth = register(
        new tone.NoiseSynth({
          noise: { type: "pink" },
          envelope: { attack: 0.03, decay: 0.18, sustain: 0, release: 0.12 },
        }),
      );
      return { node: synth, noise: synth };
    }
  }
}

/**
 * Builds the complete Tone.js signal chain for one music piece.
 * Connects its output `Gain` directly to the native `musicBus` (never `toDestination()`).
 * Skips `Reverb` in lite mode (`reduceEffects` / `prefers-reduced-motion`).
 * Nature foley ambience runs in `ambience.ts` on the same native `AudioContext`.
 */
export async function buildPieceRig(
  tone: ToneModuleApi,
  recipe: MusicRecipe,
  musicBus: AudioNode,
  liteMode: boolean,
): Promise<BuiltPieceRig> {
  const disposables: Disposable[] = [];
  const register = <T extends Disposable>(node: T): T => {
    disposables.push(node);
    return node;
  };

  // Master piece output gain (used for equal-power crossfade)
  const outputGain = register(new tone.Gain(0));
  outputGain.connect(musicBus as never);

  // Warm master lowpass filter (-24 dB style softness)
  const masterFilter = register(
    new tone.Filter({
      type: "lowpass",
      frequency: recipe.brightnessHz,
      Q: 0.55,
    }),
  );

  // Gentle tempo-synced delay for spaciousness
  const delay = register(
    new tone.FeedbackDelay({
      delayTime: Math.min(0.7, (60 / Math.max(40, recipe.bpm)) * 0.75),
      feedback: 0.26,
      wet: liteMode ? Math.min(0.16, recipe.delayWet) : recipe.delayWet,
    }),
  );

  masterFilter.connect(delay);

  // Lush shared Reverb (skipped entirely in lite mode to save OfflineContext CPU & memory)
  let busInput: { connect: (dest: InputNode) => unknown } = delay;
  if (!liteMode && recipe.reverbWet > 0 && recipe.reverbDecaySec > 0) {
    const reverb = register(
      new tone.Reverb({
        decay: recipe.reverbDecaySec,
        preDelay: 0.03,
        wet: recipe.reverbWet,
      }),
    );
    delay.connect(reverb);
    busInput = reverb;
    try {
      await reverb.ready;
    } catch {
      // Proceed even if IR generation fails in restricted environments
    }
  }
  busInput.connect(outputGain);

  const builtLayers: BuiltLayer[] = [];
  for (const layer of recipe.layers) {
    if (liteMode && layer.skipInLite) continue;

    const layerGain = register(new tone.Gain(layer.gain));
    if (layer.filterHz) {
      const filterType: BiquadFilterType =
        layer.kind === "sleighSparkle" ? "highpass" : "lowpass";
      const layerFilter = register(
        new tone.Filter({ type: filterType, frequency: layer.filterHz, Q: 0.7 }),
      );
      layerFilter.connect(layerGain);
      layerGain.connect(masterFilter);

      const voice = createVoiceNode(tone, layer.kind, recipe.maxPolyphony, register);
      voice.node.connect(layerFilter);
      builtLayers.push({ layer, poly: voice.poly, mono: voice.mono, noise: voice.noise });
    } else {
      layerGain.connect(masterFilter);
      const voice = createVoiceNode(tone, layer.kind, recipe.maxPolyphony, register);
      voice.node.connect(layerGain);
      builtLayers.push({ layer, poly: voice.poly, mono: voice.mono, noise: voice.noise });
    }
  }

  let disposed = false;
  const createdCount = disposables.length;

  return {
    outputGain: outputGain as unknown as BuiltPieceRig["outputGain"],
    layers: builtLayers,
    disposables,
    createdCount,
    disposeAll: () => {
      if (disposed) return 0;
      disposed = true;
      let count = 0;
      for (let i = disposables.length - 1; i >= 0; i -= 1) {
        try {
          disposables[i].dispose();
        } catch {
          // ignore disposal errors on mocked/partially-initialized nodes
        }
        count += 1;
      }
      return count;
    },
  };
}
