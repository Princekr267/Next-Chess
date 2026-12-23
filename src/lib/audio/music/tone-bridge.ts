/**
 * ONLY module in the entire repository that imports `tone`.
 * - Dynamic named imports only (never `import * as Tone`).
 * - Calls `setContext(nativeCtx)` strictly once BEFORE any Tone node or Transport exists.
 * - Supports test injection so unit tests can mock Tone and assert `created === disposed`.
 */

export interface ToneModuleApi {
  setContext: typeof import("tone").setContext;
  getContext: typeof import("tone").getContext;
  getTransport: typeof import("tone").getTransport;
  start: typeof import("tone").start;
  Synth: typeof import("tone").Synth;
  FMSynth: typeof import("tone").FMSynth;
  PolySynth: typeof import("tone").PolySynth;
  NoiseSynth: typeof import("tone").NoiseSynth;
  Noise: typeof import("tone").Noise;
  Filter: typeof import("tone").Filter;
  Reverb: typeof import("tone").Reverb;
  FeedbackDelay: typeof import("tone").FeedbackDelay;
  Gain: typeof import("tone").Gain;
  Loop: typeof import("tone").Loop;
}

let cachedTone: ToneModuleApi | null = null;
let loadPromise: Promise<ToneModuleApi> | null = null;
let boundNativeContext: AudioContext | null = null;
let injectedMock: ToneModuleApi | null = null;

/** Test helper: inject a mocked Tone API module (avoids loading real Tone in Vitest). */
export function setToneModuleForTest(mock: ToneModuleApi | null): void {
  injectedMock = mock;
  cachedTone = mock;
  loadPromise = null;
  boundNativeContext = null;
}

export async function loadTone(): Promise<ToneModuleApi> {
  if (injectedMock) return injectedMock;
  if (cachedTone) return cachedTone;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    if (typeof globalThis !== "undefined") {
      (globalThis as Record<string, unknown>).TONE_SILENCE_LOGGING = true;
    }

    const {
      setContext,
      getContext,
      getTransport,
      start,
      Synth,
      FMSynth,
      PolySynth,
      NoiseSynth,
      Noise,
      Filter,
      Reverb,
      FeedbackDelay,
      Gain,
      Loop,
    } = await import("tone");

    cachedTone = {
      setContext,
      getContext,
      getTransport,
      start,
      Synth,
      FMSynth,
      PolySynth,
      NoiseSynth,
      Noise,
      Filter,
      Reverb,
      FeedbackDelay,
      Gain,
      Loop,
    };
    return cachedTone;
  })();

  return loadPromise;
}

/**
 * Binds Tone.js to the single native AudioContext created by `engine.ts`.
 * Must run BEFORE constructing any Tone node or calling `getTransport()`.
 * Never passes `disposeOld: true` so Tone never closes our shared context.
 */
export async function bindToneContext(nativeCtx: AudioContext): Promise<ToneModuleApi> {
  const tone = await loadTone();
  if (boundNativeContext !== nativeCtx) {
    tone.setContext(nativeCtx, false);
    boundNativeContext = nativeCtx;
  }
  return tone;
}

export function resetToneBridgeForTest(): void {
  boundNativeContext = null;
  loadPromise = null;
  if (!injectedMock) {
    cachedTone = null;
  }
}
