/**
 * Lazy singleton Web Audio engine shared by raw Web Audio SFX and Tone.js music.
 *
 * Signal graph:
 *   sfxBus   --+
 *              +--> masterGain --> limiter (DynamicsCompressorNode, ~ -3 dBFS) --> destination
 *   musicBus --+
 *
 * IMPORTANT: Tone.js `setContext(ctx)` overwrites `ctx.onstatechange`, so this module
 * attaches listeners exclusively with `ctx.addEventListener("statechange", ...)`.
 */

export interface AudioGraph {
  ctx: AudioContext;
  sfxBus: GainNode;
  musicBus: GainNode;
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
  private stateListener: (() => void) | null = null;
  private idleTimer: ReturnType<typeof setTimeout> | null = null;
  private musicActive = false;
  private musicVolumeTarget = 0.25;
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
      const musicBus = ctx.createGain();
      const masterGain = ctx.createGain();
      const limiter = ctx.createDynamicsCompressor();

      limiter.threshold.value = DEFAULT_LIMITER.threshold;
      limiter.knee.value = DEFAULT_LIMITER.knee;
      limiter.ratio.value = DEFAULT_LIMITER.ratio;
      limiter.attack.value = DEFAULT_LIMITER.attack;
      limiter.release.value = DEFAULT_LIMITER.release;

      sfxBus.gain.value = 0.7;
      musicBus.gain.value = 0.25;
      masterGain.gain.value = 1;

      sfxBus.connect(masterGain);
      musicBus.connect(masterGain);
      masterGain.connect(limiter);
      limiter.connect(ctx.destination);

      this.createdNodes += 4;

      const onStateChange = () => {
        // Keep hookable via addEventListener so Tone.setContext cannot overwrite it
      };
      ctx.addEventListener?.("statechange", onStateChange);
      this.stateListener = onStateChange;

      this.graph = { ctx, sfxBus, musicBus, masterGain, limiter };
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

  setMusicVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, volume));
    this.musicVolumeTarget = clamped;
    const graph = this.graph;
    if (!graph) return;
    const now = graph.ctx.currentTime;
    try {
      graph.musicBus.gain.cancelScheduledValues(now);
      graph.musicBus.gain.setTargetAtTime(clamped, now, 0.03);
    } catch {
      graph.musicBus.gain.value = clamped;
    }
  }

  /** Briefly ducks music bus by ~-8 dB under game-end jingles. */
  duckMusic(durationSec = 1.6): void {
    const graph = this.graph;
    if (!graph || !this.musicActive) return;
    const now = graph.ctx.currentTime;
    const target = this.musicVolumeTarget;
    if (target <= 0.001) return;
    const ducked = target * Math.pow(10, -8 / 20);
    try {
      graph.musicBus.gain.cancelScheduledValues(now);
      graph.musicBus.gain.setTargetAtTime(ducked, now, 0.04);
      graph.musicBus.gain.setTargetAtTime(target, now + Math.max(0.2, durationSec), 0.25);
    } catch {
      // ignore
    }
  }

  setMusicActive(active: boolean): void {
    this.musicActive = active;
    if (active) {
      this.clearIdleTimer();
    } else {
      this.scheduleIdleSuspend();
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
    if (count === 0 && !this.musicActive) {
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
      if (!this.musicActive && this.activeSfxVoices === 0) {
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
    this.musicActive = false;
    this.activeSfxVoices = 0;

    try {
      if (this.stateListener) {
        graph.ctx.removeEventListener?.("statechange", this.stateListener);
        this.stateListener = null;
      }
      graph.sfxBus.disconnect();
      graph.musicBus.disconnect();
      graph.masterGain.disconnect();
      graph.limiter.disconnect();
      this.disconnectedNodes += 4;
      await graph.ctx.close();
    } catch {
      // ignore close errors
    }
  }
}

export const audioEngine = new AudioEngine();
