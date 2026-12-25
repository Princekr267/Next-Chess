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
      createDelay() {
        return this.makeNode({ delayTime: makeParam(0) });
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
