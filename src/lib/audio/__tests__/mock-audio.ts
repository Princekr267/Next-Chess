import type { ToneModuleApi } from "../music/tone-bridge";

function makeParam(initial = 1) {
  const p = {
    value: initial,
    cancelScheduledValues() {
      return p;
    },
    setValueAtTime(v: number) {
      p.value = v;
      return p;
    },
    linearRampToValueAtTime(v: number) {
      p.value = v;
      return p;
    },
    exponentialRampToValueAtTime(v: number) {
      p.value = v;
      return p;
    },
    setTargetAtTime(v: number) {
      p.value = v;
      return p;
    },
  };
  return p;
}

export interface MockAudioTracker {
  createdNodes: number;
  disconnectedNodes: number;
  MockAudioContext: new (opts?: AudioContextOptions) => AudioContext;
}

export function createMockAudioContext(): MockAudioTracker {
  const tracker: MockAudioTracker = {
    createdNodes: 0,
    disconnectedNodes: 0,
    MockAudioContext: class MockAudioContextImpl {
      state: AudioContextState = "running";
      sampleRate = 48000;
      currentTime = 0;
      destination = {};
      onstatechange: (() => void) | null = null;
      private listeners = new Map<string, Set<() => void>>();

      private makeNode(extra: Record<string, unknown> = {}) {
        tracker.createdNodes += 1;
        let disconnected = false;
        return {
          ...extra,
          connect() {
            return this;
          },
          disconnect() {
            if (!disconnected) {
              disconnected = true;
              tracker.disconnectedNodes += 1;
            }
          },
        };
      }

      createGain() {
        return this.makeNode({ gain: makeParam(1) });
      }
      createDynamicsCompressor() {
        return this.makeNode({
          threshold: makeParam(-3),
          knee: makeParam(6),
          ratio: makeParam(20),
          attack: makeParam(0.003),
          release: makeParam(0.15),
        });
      }
      createOscillator() {
        return this.makeNode({
          type: "sine",
          frequency: makeParam(440),
          onended: null as (() => void) | null,
          start() {},
          stop() {},
        });
      }
      createBiquadFilter() {
        return this.makeNode({
          type: "bandpass",
          frequency: makeParam(1000),
          Q: makeParam(1),
        });
      }
      createBuffer(_channels: number, length: number) {
        const data = new Float32Array(length);
        return { getChannelData: () => data };
      }
      createBufferSource() {
        return this.makeNode({
          buffer: null,
          onended: null as (() => void) | null,
          start() {},
          stop() {},
        });
      }
      addEventListener(name: string, cb: () => void) {
        let set = this.listeners.get(name);
        if (!set) {
          set = new Set();
          this.listeners.set(name, set);
        }
        set.add(cb);
      }
      removeEventListener(name: string, cb: () => void) {
        this.listeners.get(name)?.delete(cb);
      }
      async resume() {
        this.state = "running";
      }
      async suspend() {
        this.state = "suspended";
      }
      async close() {
        this.state = "closed";
      }
    } as unknown as new (opts?: AudioContextOptions) => AudioContext,
  };
  return tracker;
}

export interface MockToneTracker {
  setContextCalls: number;
  startCalls: number;
  createdToneNodes: number;
  disposedToneNodes: number;
  lookAhead: number;
  transportState: "started" | "paused" | "stopped";
  mockTone: ToneModuleApi;
  reset: () => void;
}

export function createMockTone(): MockToneTracker {
  const tracker: MockToneTracker = {
    setContextCalls: 0,
    startCalls: 0,
    createdToneNodes: 0,
    disposedToneNodes: 0,
    lookAhead: 0.1,
    transportState: "stopped",
    mockTone: {} as ToneModuleApi,
    reset() {
      tracker.setContextCalls = 0;
      tracker.startCalls = 0;
      tracker.createdToneNodes = 0;
      tracker.disposedToneNodes = 0;
      tracker.lookAhead = 0.1;
      tracker.transportState = "stopped";
    },
  };

  const makeDisposable = (extra: Record<string, unknown> = {}) => {
    tracker.createdToneNodes += 1;
    let isDisposed = false;
    return {
      ...extra,
      connect() {
        return this;
      },
      disconnect() {
        return this;
      },
      dispose() {
        if (!isDisposed) {
          isDisposed = true;
          tracker.disposedToneNodes += 1;
        }
      },
    };
  };

  const transport = {
    bpm: { value: 120 },
    get state() {
      return tracker.transportState;
    },
    start() {
      tracker.transportState = "started";
    },
    pause() {
      tracker.transportState = "paused";
    },
    stop() {
      tracker.transportState = "stopped";
    },
    cancel() {},
  };

  const contextObj = {
    get lookAhead() {
      return tracker.lookAhead;
    },
    set lookAhead(v: number) {
      tracker.lookAhead = v;
    },
  };

  tracker.mockTone = {
    setContext: (() => {
      tracker.setContextCalls += 1;
    }) as unknown as ToneModuleApi["setContext"],
    getContext: (() => contextObj) as unknown as ToneModuleApi["getContext"],
    getTransport: (() => transport) as unknown as ToneModuleApi["getTransport"],
    start: (async () => {
      tracker.startCalls += 1;
    }) as unknown as ToneModuleApi["start"],
    Synth: class {
      constructor() {
        return makeDisposable({ triggerAttackRelease() {} });
      }
    } as unknown as ToneModuleApi["Synth"],
    FMSynth: class {
      constructor() {
        return makeDisposable({ triggerAttackRelease() {} });
      }
    } as unknown as ToneModuleApi["FMSynth"],
    PolySynth: class {
      constructor() {
        return makeDisposable({ maxPolyphony: 4, triggerAttackRelease() {} });
      }
    } as unknown as ToneModuleApi["PolySynth"],
    NoiseSynth: class {
      constructor() {
        return makeDisposable({ triggerAttackRelease() {} });
      }
    } as unknown as ToneModuleApi["NoiseSynth"],
    Noise: class {
      constructor() {
        return makeDisposable({ start() {}, stop() {} });
      }
    } as unknown as ToneModuleApi["Noise"],
    Filter: class {
      constructor() {
        return makeDisposable({});
      }
    } as unknown as ToneModuleApi["Filter"],
    Reverb: class {
      constructor() {
        return makeDisposable({ ready: Promise.resolve() });
      }
    } as unknown as ToneModuleApi["Reverb"],
    FeedbackDelay: class {
      constructor() {
        return makeDisposable({});
      }
    } as unknown as ToneModuleApi["FeedbackDelay"],
    Gain: class {
      constructor(initial = 1) {
        return makeDisposable({ gain: makeParam(initial) });
      }
    } as unknown as ToneModuleApi["Gain"],
    Loop: class {
      constructor() {
        return makeDisposable({ start() {}, stop() {} });
      }
    } as unknown as ToneModuleApi["Loop"],
  };

  return tracker;
}
