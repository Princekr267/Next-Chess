import type { AudioPackId } from "@/lib/themes/types";
import { audioEngine } from "../engine";
import { createAmbienceHandle, type AmbienceHandle } from "./ambience";
import { createRng, formatNowPlaying, nextRandomSeed } from "./rng";
import { loadRecipe } from "./recipes";
import { generateCompositionPlan, midiToNoteName } from "./theory";
import { bindToneContext, type ToneModuleApi } from "./tone-bridge";
import type { MusicRecipe, MusicSnapshot } from "./types";
import { buildPieceRig, type BuiltPieceRig } from "./voices";

const MAX_SEED_HISTORY = 5;
const CROSSFADE_SEC = 2.0;
const VISIBLE_LOOKAHEAD_SEC = 0.1;
const HIDDEN_LOOKAHEAD_SEC = 1.8;

interface ActivePiece {
  id: number;
  packId: AudioPackId;
  seed: number;
  nowPlaying: string;
  rig: BuiltPieceRig;
  ambience: AmbienceHandle;
  loop: { start: (time?: number | string) => unknown; stop: (time?: number | string) => unknown; dispose: () => unknown };
  disposeTimer: ReturnType<typeof setTimeout> | null;
  disposed: boolean;
}

export interface MusicStartOptions {
  packId: AudioPackId;
  themeName: string;
  seed?: number;
  liteMode?: boolean;
  crossfadeSec?: number;
}

type SnapshotListener = (snapshot: MusicSnapshot) => void;

class MusicManager {
  private tone: ToneModuleApi | null = null;
  private currentPiece: ActivePiece | null = null;
  private fadingPieces: Set<ActivePiece> = new Set();
  private pieceCounter = 0;
  private transitionEpoch = 0;

  private isPlaying = false;
  private isPausedForVisibility = false;
  private packId: AudioPackId = "classic";
  private themeName = "Classic";
  private seed = 1;
  private nowPlaying = "";
  private liteMode = false;
  private seedHistoryByPack: Map<AudioPackId, number[]> = new Map();

  private createdToneNodes = 0;
  private disposedToneNodes = 0;
  private listeners: Set<SnapshotListener> = new Set();

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    for (const listener of this.listeners) {
      listener(snap);
    }
  }

  getSnapshot(): MusicSnapshot {
    const activePieceCount =
      (this.currentPiece ? 1 : 0) + this.fadingPieces.size;
    return {
      isPlaying: this.isPlaying,
      packId: this.packId,
      seed: this.seed,
      nowPlaying: this.nowPlaying,
      canGoPrevious: this.getHistory(this.packId).length > 1,
      liteMode: this.liteMode,
      activeToneNodes: Math.max(0, this.createdToneNodes - this.disposedToneNodes),
      createdToneNodes: this.createdToneNodes,
      disposedToneNodes: this.disposedToneNodes,
      activePieceCount,
    };
  }

  private getHistory(packId: AudioPackId): number[] {
    let list = this.seedHistoryByPack.get(packId);
    if (!list) {
      list = [];
      this.seedHistoryByPack.set(packId, list);
    }
    return list;
  }

  private pushSeedHistory(packId: AudioPackId, seed: number): void {
    const list = this.getHistory(packId);
    if (list[list.length - 1] === seed) return;
    list.push(seed);
    while (list.length > MAX_SEED_HISTORY) {
      list.shift();
    }
  }

  private updateMediaSession(): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    try {
      const ms = navigator.mediaSession;
      if (typeof MediaMetadata !== "undefined" && this.nowPlaying) {
        ms.metadata = new MediaMetadata({
          title: this.nowPlaying,
          artist: "Next-Chess Synthesizer",
          album: this.themeName,
        });
      }
      ms.playbackState = this.isPlaying ? "playing" : "paused";
      ms.setActionHandler("play", () => {
        void this.play({ packId: this.packId, themeName: this.themeName, seed: this.seed, liteMode: this.liteMode });
      });
      ms.setActionHandler("pause", () => {
        this.pause();
      });
      ms.setActionHandler("previoustrack", () => {
        void this.previousVariation();
      });
      ms.setActionHandler("nexttrack", () => {
        void this.newVariation();
      });
    } catch {
      // Best-effort Media Session only; no silent-audio hacks
    }
  }

  private clearMediaSession(): void {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    try {
      const ms = navigator.mediaSession;
      ms.playbackState = "none";
      ms.setActionHandler("play", null);
      ms.setActionHandler("pause", null);
      ms.setActionHandler("previoustrack", null);
      ms.setActionHandler("nexttrack", null);
    } catch {
      // ignore
    }
  }

  private disposePiece(piece: ActivePiece): void {
    if (piece.disposed) return;
    piece.disposed = true;
    if (piece.disposeTimer !== null) {
      clearTimeout(piece.disposeTimer);
      piece.disposeTimer = null;
    }
    this.fadingPieces.delete(piece);
    if (this.currentPiece === piece) {
      this.currentPiece = null;
    }
    try {
      piece.ambience.dispose();
    } catch {
      // ignore
    }
    try {
      piece.loop.stop();
      piece.loop.dispose();
      this.disposedToneNodes += 1;
    } catch {
      // ignore
    }
    this.disposedToneNodes += piece.rig.disposeAll();
  }

  private fadeOutAndDispose(piece: ActivePiece, fadeSec: number): void {
    if (piece.disposed) return;
    if (this.currentPiece === piece) {
      this.currentPiece = null;
    }
    this.fadingPieces.add(piece);

    const graph = audioEngine.getGraph();
    const now = graph ? graph.ctx.currentTime : 0;

    if (fadeSec <= 0.01) {
      this.disposePiece(piece);
      return;
    }

    try {
      const g = piece.rig.outputGain.gain;
      const startVal = Math.max(0.0001, g.value || 1);
      g.cancelScheduledValues(now);
      g.setValueAtTime(startVal, now);
      // Equal-power-like smooth ramp down (cos curve approximation via midpoint)
      g.linearRampToValueAtTime(startVal * Math.SQRT1_2, now + fadeSec * 0.5);
      g.linearRampToValueAtTime(0, now + fadeSec);
    } catch {
      // ignore automation errors
    }

    if (piece.disposeTimer !== null) {
      clearTimeout(piece.disposeTimer);
    }
    piece.disposeTimer = setTimeout(() => {
      piece.disposeTimer = null;
      this.disposePiece(piece);
      this.emit();
    }, Math.ceil(fadeSec * 1000) + 80);
  }

  private scheduleRecipeLoop(
    tone: ToneModuleApi,
    recipe: MusicRecipe,
    rig: BuiltPieceRig,
    seed: number,
  ) {
    const plan = generateCompositionPlan(recipe, seed, 8);
    const rng = createRng(seed ^ 0x51f15e);
    const transport = tone.getTransport();
    transport.bpm.value = recipe.bpm;
    const beatsPerBar = plan.beatsPerBar;
    const loopInterval = beatsPerBar === 3 ? "2n." : "1m";

    let barCounter = 0;
    const loop = new tone.Loop((time: number) => {
      const bar = plan.bars[barCounter % plan.bars.length];
      barCounter += 1;
      if (!bar) return;

      const beatSec = 60 / Math.max(40, plan.bpm);
      const barDurSec = beatSec * beatsPerBar;
      const chordNotes = bar.chordMidi.map(midiToNoteName);
      const bassNote = midiToNoteName(bar.bassMidi);

      for (const built of rig.layers) {
        try {
          if (built.layer.role === "chords" && built.poly) {
            const spread = built.layer.rollSpreadSec ?? 0;
            if (spread > 0) {
              // Gentle rolled piano/guitar chord spread (much warmer than block slams)
              chordNotes.forEach((note, idx) => {
                const offset = idx * spread;
                const vel = Math.max(0.22, 0.52 - idx * 0.04);
                built.poly?.triggerAttackRelease(
                  note,
                  Math.max(beatSec * 1.4, barDurSec * 0.92 - offset),
                  time + offset,
                  vel,
                );
              });
            } else {
              built.poly.triggerAttackRelease(chordNotes, barDurSec * 0.96, time, 0.44);
            }
          } else if (built.layer.role === "bass" && built.mono) {
            built.mono.triggerAttackRelease(bassNote, beatSec * (beatsPerBar * 0.65), time, 0.62);
          } else if (built.layer.role === "melody" && built.poly) {
            for (const step of bar.melodySteps) {
              // Subtle human micro-timing (+/- 12 ms) so lines breathe naturally
              const humanize = (rng.next() - 0.5) * 0.024;
              built.poly.triggerAttackRelease(
                midiToNoteName(step.midi),
                beatSec * Math.max(0.8, step.durationBeats * 1.1),
                Math.max(0, time + step.beatOffset * beatSec + humanize),
                step.velocity,
              );
            }
          } else if (built.layer.role === "arpeggio" && built.poly) {
            for (const step of bar.arpeggioSteps) {
              built.poly.triggerAttackRelease(
                midiToNoteName(step.midi),
                beatSec * 0.95,
                time + step.beatOffset * beatSec,
                step.velocity,
              );
            }
          } else if (built.layer.role === "percussion" && built.noise) {
            if (built.layer.kind === "sleighSparkle") {
              // Delicate holiday shimmer on bar downbeat only (never frantic!)
              if (rng.chance(built.layer.density)) {
                built.noise.triggerAttackRelease("8n", time, 0.35);
              }
            } else {
              const steps = beatsPerBar * 2;
              for (let beat = 0; beat < steps; beat += 1) {
                if (!rng.chance(built.layer.density)) continue;
                built.noise.triggerAttackRelease("16n", time + beat * 0.5 * beatSec, 0.38);
              }
            }
          }
        } catch {
          // Never throw out of a scheduled audio callback
        }
      }
    }, loopInterval);

    this.createdToneNodes += 1;
    loop.start(0);
    return loop;
  }

  /**
   * Starts or crossfades to the given theme pack & seed.
   * Must be triggered by a user gesture the first time so `Tone.start()` unlocks audio.
   */
  async play(opts: MusicStartOptions): Promise<MusicSnapshot> {
    const myEpoch = ++this.transitionEpoch;
    const crossfadeSec = opts.crossfadeSec ?? CROSSFADE_SEC;
    const seed = opts.seed ?? this.getHistory(opts.packId).at(-1) ?? nextRandomSeed(this.seed);

    this.packId = opts.packId;
    this.themeName = opts.themeName;
    this.seed = seed;
    this.liteMode = Boolean(opts.liteMode);
    this.pushSeedHistory(opts.packId, seed);

    try {
      const graph = await audioEngine.resume();
      if (!graph || myEpoch !== this.transitionEpoch) return this.getSnapshot();

      const tone = await bindToneContext(graph.ctx);
      if (myEpoch !== this.transitionEpoch) return this.getSnapshot();
      this.tone = tone;

      await tone.start();
      if (myEpoch !== this.transitionEpoch) return this.getSnapshot();

      const recipe = await loadRecipe(opts.packId);
      if (myEpoch !== this.transitionEpoch) return this.getSnapshot();

      const rig = await buildPieceRig(tone, recipe, graph.musicBus, this.liteMode);
      if (myEpoch !== this.transitionEpoch) {
        this.createdToneNodes += rig.createdCount;
        this.disposedToneNodes += rig.disposeAll();
        return this.getSnapshot();
      }

      this.createdToneNodes += rig.createdCount;

      const oldPiece = this.currentPiece;
      const nowPlaying = formatNowPlaying(opts.themeName, recipe.titleWords, seed);
      const ambience = this.liteMode
        ? createAmbienceHandle("none", 0, seed)
        : createAmbienceHandle(recipe.ambience, recipe.ambienceGain, seed, graph.musicBus);
      const loop = this.scheduleRecipeLoop(tone, recipe, rig, seed);
      ambience.start();

      const nextPiece: ActivePiece = {
        id: ++this.pieceCounter,
        packId: opts.packId,
        seed,
        nowPlaying,
        rig,
        ambience,
        loop,
        disposeTimer: null,
        disposed: false,
      };

      this.currentPiece = nextPiece;
      this.nowPlaying = nowPlaying;
      this.isPlaying = true;
      this.isPausedForVisibility = false;
      audioEngine.setMusicActive(true);

      // Equal-power-like fade-in for the new piece
      const now = graph.ctx.currentTime;
      const fadeIn = oldPiece ? crossfadeSec : Math.min(0.6, crossfadeSec);
      try {
        const g = rig.outputGain.gain;
        g.cancelScheduledValues(now);
        g.setValueAtTime(0, now);
        g.linearRampToValueAtTime(Math.SQRT1_2, now + fadeIn * 0.5);
        g.linearRampToValueAtTime(1, now + fadeIn);
      } catch {
        rig.outputGain.gain.value = 1;
      }

      if (oldPiece) {
        this.fadeOutAndDispose(oldPiece, crossfadeSec);
      }

      const transport = tone.getTransport();
      if (transport.state !== "started") {
        transport.start();
      }

      this.updateMediaSession();
      this.emit();
    } catch {
      // Never throw into UI/gameplay
    }

    return this.getSnapshot();
  }

  /** Pauses playback and disposes active Tone piece nodes cleanly. */
  pause(): void {
    this.transitionEpoch += 1;
    this.isPlaying = false;
    this.isPausedForVisibility = false;
    audioEngine.setMusicActive(false);

    if (this.tone) {
      try {
        this.tone.getTransport().pause();
      } catch {
        // ignore
      }
    }

    if (this.currentPiece) {
      this.disposePiece(this.currentPiece);
    }
    for (const fading of [...this.fadingPieces]) {
      this.disposePiece(fading);
    }

    this.updateMediaSession();
    this.emit();
  }

  /** Crossfades to a brand-new seeded variation for the active theme. */
  async newVariation(): Promise<MusicSnapshot> {
    const nextSeed = nextRandomSeed(this.seed);
    return this.play({
      packId: this.packId,
      themeName: this.themeName,
      seed: nextSeed,
      liteMode: this.liteMode,
    });
  }

  /** Crossfades back to the previous seed in the last-5 history for this theme. */
  async previousVariation(): Promise<MusicSnapshot> {
    const history = this.getHistory(this.packId);
    if (history.length <= 1) return this.getSnapshot();
    history.pop();
    const prevSeed = history[history.length - 1] ?? 1;
    return this.play({
      packId: this.packId,
      themeName: this.themeName,
      seed: prevSeed,
      liteMode: this.liteMode,
    });
  }

  /** Crossfades to a new theme if currently playing; otherwise just updates active metadata. */
  async switchTheme(
    packId: AudioPackId,
    themeName: string,
    opts?: { seed?: number; liteMode?: boolean },
  ): Promise<void> {
    const prevPack = this.packId;
    this.packId = packId;
    this.themeName = themeName;
    if (opts?.liteMode !== undefined) {
      this.liteMode = opts.liteMode;
    }

    if (!this.isPlaying || prevPack === packId) {
      if (opts?.seed !== undefined) this.seed = opts.seed;
      this.emit();
      return;
    }

    await this.play({
      packId,
      themeName,
      seed: opts?.seed,
      liteMode: this.liteMode,
    });
  }

  setLiteMode(liteMode: boolean): void {
    if (this.liteMode === liteMode) return;
    this.liteMode = liteMode;
    if (this.isPlaying) {
      void this.play({
        packId: this.packId,
        themeName: this.themeName,
        seed: this.seed,
        liteMode,
        crossfadeSec: 0.4,
      });
    } else {
      this.emit();
    }
  }

  /** Handles tab visibility changes per `muteWhenHidden`. */
  handleVisibilityChange(hidden: boolean, muteWhenHidden: boolean): void {
    if (!this.tone) return;

    if (hidden) {
      if (muteWhenHidden) {
        if (this.isPlaying) {
          this.isPausedForVisibility = true;
          try {
            this.tone.getTransport().pause();
          } catch {
            // ignore
          }
          void audioEngine.suspend();
        }
      } else {
        try {
          this.tone.getContext().lookAhead = HIDDEN_LOOKAHEAD_SEC;
        } catch {
          // ignore
        }
      }
      return;
    }

    // Tab became visible again
    try {
      this.tone.getContext().lookAhead = VISIBLE_LOOKAHEAD_SEC;
    } catch {
      // ignore
    }

    if (this.isPausedForVisibility && this.isPlaying) {
      this.isPausedForVisibility = false;
      void audioEngine.resume().then(() => {
        try {
          this.tone?.getTransport().start();
        } catch {
          // ignore
        }
      });
    }
  }

  /** Dev audition helper: trigger a single nature foley moment on the active ambience. */
  triggerAmbienceOneShot(shot: "thunder" | "iceCrack" | "iceShimmer" | "droplet"): void {
    this.currentPiece?.ambience.triggerOneShot?.(shot);
  }

  /** Full teardown (for tests / unmount). Disposes every piece and clears timers. */
  dispose(): void {
    this.transitionEpoch += 1;
    this.isPlaying = false;
    this.isPausedForVisibility = false;
    audioEngine.setMusicActive(false);

    if (this.currentPiece) {
      this.disposePiece(this.currentPiece);
    }
    for (const fading of [...this.fadingPieces]) {
      this.disposePiece(fading);
    }

    if (this.tone) {
      try {
        this.tone.getTransport().stop();
        this.tone.getTransport().cancel();
      } catch {
        // ignore
      }
    }

    this.clearMediaSession();
    this.emit();
  }

  /** Test helper to reset counters cleanly between specs. */
  resetStatsForTest(): void {
    this.dispose();
    this.createdToneNodes = 0;
    this.disposedToneNodes = 0;
    this.seedHistoryByPack.clear();
  }
}

export const musicManager = new MusicManager();
