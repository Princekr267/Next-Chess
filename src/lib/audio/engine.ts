/**
 * Lazy singleton Web Audio engine for all synthesized sound effects.
 *
 *   sfxBus --> masterGain --> limiter (about -3 dBFS) --> destination
 */

export interface AudioGraph {
  ctx: AudioContext;
  sfxBus: GainNode;
  masterGain: GainNode;
  limiter: DynamicsCompressorNode;
}

export interface EngineStats {
  initialized: boolean;
  state: AudioContextState | "uninitialized";
  activeVoices: number;
  createdNodes: number;
  disconnectedNodes: number;
}

type AudioContextCtor = new (contextOptions?: AudioContextOptions) => AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

const DEFAULT_LIMITER = {
  threshold: -3,
  knee: 6,
  ratio: 20,
  attack: 0.003,
  release: 0.15,
} as const;

const IDLE_SUSPEND_DELAY_MS = 30_000;

class AudioEngine {
  private graph: AudioGraph | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private activeSfxVoices = 0;
  private createdNodes = 0;
  private disconnectedNodes = 0;
  private customCtor: AudioContextCtor | null = null;

  /** Test helper: inject a mocked AudioContext constructor without touching globals. */
  setAudioContextCtorForTest(ctor: AudioContextCtor | null): void {
    this.customCtor = ctor;
  }

  getGraph(): AudioGraph | null {
    return this.graph;
  }

  /** Creates the singleton AudioContext and master bus graph. Never throws. */
  ensureGraph(): AudioGraph | null {
    if (this.graph) return this.graph;
    try {
      const Ctor = this.customCtor ?? getAudioContextCtor();
      if (!Ctor) return null;

      const ctx = new Ctor({ latencyHint: "interactive" });
      const sfxBus = ctx.createGain();
      const masterGain = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();

      limiter.threshold.value = DEFAULT_LIMITER.threshold;
      limiter.knee.value = DEFAULT_LIMITER.knee;
      limiter.ratio.value = DEFAULT_LIMITER.ratio;
      limiter.attack.value = DEFAULT_LIMITER.attack;
      limiter.release.value = DEFAULT_LIMITER.release;

      sfxBus.gain.value = 0.7;
      masterGain.gain.value = 1;

      sfxBus.connect(masterGain);
      masterGain.connect(limiter);
      limiter.connect(ctx.destination);

      this.createdNodes += 3;

      this.graph = { ctx, sfxBus, masterGain, limiter };
      return this.graph;
    } catch {
      return null;
    }
  }

  /** Resumes the AudioContext (safe to call from user gestures only). Never throws. */
  async resume(): Promise<AudioGraph | null> {
    const graph = this.ensureGraph();
    if (!graph) return null;
    this.clearIdleTimer();
    try {
      if (graph.ctx.state === "suspended") {
        await graph.ctx.resume();
      }
    } catch {
      // Blocked autoplay or restricted context — fail silently
    }
    return graph;
  }

  /** Suspends the AudioContext to burn zero CPU when silent or hidden. */
  async suspend(): Promise<void> {
    this.clearIdleTimer();
    if (!this.graph) return;
    try {
      if (this.graph.ctx.state === "running") {
        await this.graph.ctx.suspend();
      }
    } catch {
      // Ignore suspend errors in unsupported environments
    }
  }

  setMasterMuted(muted: boolean): void {
    const graph = this.graph;
    if (!graph) return;
    const now = graph.ctx.currentTime;
    try {
      graph.masterGain.gain.cancelScheduledValues(now);
      graph.masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.015);
    } catch {
      graph.masterGain.gain.value = muted ? 0 : 1;
    }
  }

  setSfxVolume(volume: number): void {
    const graph = this.graph;
    if (!graph) return;
    const clamped = Math.min(1, Math.max(0, volume));
    const now = graph.ctx.currentTime;
    try {
      graph.sfxBus.gain.cancelScheduledValues(now);
      graph.sfxBus.gain.setTargetAtTime(clamped, now, 0.015);
    } catch {
      graph.sfxBus.gain.value = clamped;
    }
  }

  recordNodesCreated(count: number): void {
    this.createdNodes += count;
  }

  recordNodesDisconnected(count: number): void {
    this.disconnectedNodes += count;
  }

  setActiveSfxVoices(count: number): void {
    this.activeSfxVoices = count;
    if (count === 0) {
      this.scheduleIdleSuspend();
    } else {
      this.clearIdleTimer();
    }
  }

  getStats(): EngineStats {
    return {
      initialized: this.graph !== null,
      state: this.graph ? this.graph.ctx.state : "uninitialized",
      activeVoices: this.activeSfxVoices,
      createdNodes: this.createdNodes,
      disconnectedNodes: this.disconnectedNodes,
    };
  }

  private clearIdleTimer(): void {
    if (this.idleTimer !== null) {
      clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  private scheduleIdleSuspend(): void {
    if (typeof window === "undefined") return;
    this.clearIdleTimer();
    this.idleTimer = setTimeout(() => {
      this.idleTimer = null;
      if (this.activeSfxVoices === 0) {
        void this.suspend();
      }
    }, IDLE_SUSPEND_DELAY_MS);
  }

  /** Full teardown (for tests / explicit shutdown). */
  async dispose(): Promise<void> {
    this.clearIdleTimer();
    const graph = this.graph;
    if (!graph) return;
    this.graph = null;
    this.activeSfxVoices = 0;

    try {
      graph.sfxBus.disconnect();
      graph.masterGain.disconnect();
      graph.limiter.disconnect();
      this.disconnectedNodes += 3;
      await graph.ctx.close();
    } catch {
      // ignore close errors
    }
  }
}

export const audioEngine = new AudioEngine();
