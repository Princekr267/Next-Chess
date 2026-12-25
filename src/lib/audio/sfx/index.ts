import type { AudioPackId } from "@/lib/themes/types";
import { audioEngine } from "../engine";
import type { SoundEvent } from "../events";
import { getSfxTimbre, type SfxTimbre } from "./voices";

const MAX_CONCURRENT_VOICES = 24;
const PITCH_JITTER = 0.03; // +/-3%
const GAIN_JITTER = 0.03; // +/-3%

interface ActiveVoice {
  stop: () => void;
  cleanup: () => void;
}

class SfxPlayer {
  private noiseBuffer: AudioBuffer | null = null;
  private noiseSampleRate = 0;
  private voices: ActiveVoice[] = [];
  private echo: { ctx: AudioContext; input: GainNode } | null = null;

  getActiveVoiceCount(): number {
    return this.voices.length;
  }

  private getNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (this.noiseBuffer && this.noiseSampleRate === ctx.sampleRate) {
      return this.noiseBuffer;
    }
    const length = Math.max(1, Math.floor(ctx.sampleRate * 0.4));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
    this.noiseSampleRate = ctx.sampleRate;
    return buffer;
  }

  private registerVoice(voice: ActiveVoice): void {
    while (this.voices.length >= MAX_CONCURRENT_VOICES) {
      const oldest = this.voices.shift();
      if (oldest) {
        oldest.stop();
        oldest.cleanup();
      }
    }
    this.voices.push(voice);
    audioEngine.setActiveSfxVoices(this.voices.length);
  }

  private unregisterVoice(voice: ActiveVoice): void {
    const idx = this.voices.indexOf(voice);
    if (idx !== -1) {
      this.voices.splice(idx, 1);
      audioEngine.setActiveSfxVoices(this.voices.length);
    }
  }

  /** +/-3% random multiplier so repeated moves feel organic. */
  private jitter(amount: number): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      freq: number;
      endFreq?: number;
      type: OscillatorType;
      gain: number;
      attack?: number;
      duration: number;
      delay?: number;
      jitter?: boolean;
    },
  ): void {
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const jPitch = opts.jitter === false ? 1 : this.jitter(PITCH_JITTER);
    const jGain = opts.jitter === false ? 1 : this.jitter(GAIN_JITTER);

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    audioEngine.recordNodesCreated(2);

    osc.type = opts.type;
    osc.frequency.setValueAtTime(Math.max(20, opts.freq * jPitch), t0);
    if (opts.endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.endFreq * jPitch),
        t0 + Math.max(0.015, opts.duration),
      );
    }

    const peak = Math.max(0.001, opts.gain * jGain);
    const attack = opts.attack ?? 0.003;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peak, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.duration);

    osc.connect(env);
    env.connect(dest);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      osc.onended = null;
      try {
        osc.disconnect();
        env.disconnect();
      } catch {
        // already disconnected
      }
      audioEngine.recordNodesDisconnected(2);
      this.unregisterVoice(voice);
    };

    const voice: ActiveVoice = {
      stop: () => {
        try {
          osc.stop();
        } catch {
          // already stopped
        }
      },
      cleanup,
    };

    this.registerVoice(voice);
    osc.onended = cleanup;
    osc.start(t0);
    osc.stop(t0 + opts.duration + 0.02);
  }

  private playNoise(
    ctx: AudioContext,
    dest: AudioNode,
    opts: {
      freq: number;
      q: number;
      filterType?: BiquadFilterType;
      gain: number;
      duration: number;
      delay?: number;
    },
  ): void {
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const source = ctx.createBufferSource();
    source.buffer = this.getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    audioEngine.recordNodesCreated(3);

    filter.type = opts.filterType ?? "bandpass";
    filter.frequency.setValueAtTime(opts.freq * this.jitter(PITCH_JITTER), t0);
    filter.Q.setValueAtTime(opts.q, t0);

    const peak = Math.max(0.001, opts.gain * this.jitter(GAIN_JITTER));
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peak, t0 + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + opts.duration);

    source.connect(filter);
    filter.connect(env);
    env.connect(dest);

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      source.onended = null;
      try {
        source.disconnect();
        filter.disconnect();
        env.disconnect();
      } catch {
        // already disconnected
      }
      audioEngine.recordNodesDisconnected(3);
      this.unregisterVoice(voice);
    };

    const voice: ActiveVoice = {
      stop: () => {
        try {
          source.stop();
        } catch {
          // already stopped
        }
      },
      cleanup,
    };

    this.registerVoice(voice);
    source.onended = cleanup;
    source.start(t0);
    source.stop(t0 + opts.duration + 0.02);
  }

  private playMoveTap(ctx: AudioContext, dest: AudioNode, t: SfxTimbre, gainScale = 1, delay = 0): void {
    this.playTone(ctx, dest, {
      freq: t.bodyFreq,
      endFreq: t.bodyFreq * 0.62,
      type: t.bodyWave,
      gain: 0.4 * gainScale,
      duration: t.moveDecay,
      delay,
    });
    if (t.overtoneGain > 0) {
      this.playTone(ctx, dest, {
        freq: t.bodyFreq * t.overtoneRatio,
        endFreq: t.bodyFreq * t.overtoneRatio * 0.94,
        type: "sine",
        gain: t.overtoneGain * gainScale,
        duration: t.moveDecay * 0.72,
        delay,
      });
    }
    this.playNoise(ctx, dest, {
      freq: t.noiseFreq,
      q: t.noiseQ,
      gain: t.noiseGain * gainScale,
      duration: t.moveDecay * 0.55,
      delay,
    });
  }

  private playArpeggio(
    ctx: AudioContext,
    dest: AudioNode,
    notes: readonly number[],
    type: OscillatorType,
    stepSec: number,
    noteDurSec: number,
    gain: number,
  ): void {
    notes.forEach((freq, i) => {
      this.playTone(ctx, dest, {
        freq,
        type,
        gain,
        attack: 0.008,
        duration: noteDurSec,
        delay: i * stepSec,
        jitter: false,
      });
    });
  }

  /** A soft echo shared by melodic sounds, so single notes do not sound dry. */
  private getEcho(ctx: AudioContext, bus: AudioNode): AudioNode {
    if (this.echo?.ctx === ctx) return this.echo.input;
    const input = ctx.createGain();
    const delay = ctx.createDelay(1);
    const tone = ctx.createBiquadFilter();
    const feedback = ctx.createGain();
    input.gain.value = 0.3;
    delay.delayTime.value = 0.27;
    tone.type = "lowpass";
    tone.frequency.value = 1900;
    feedback.gain.value = 0.32;
    input.connect(delay);
    delay.connect(tone);
    tone.connect(bus);
    tone.connect(feedback);
    feedback.connect(delay);
    this.echo = { ctx, input };
    return input;
  }

  /** One ringing note in the theme's own instrument. */
  private playNote(
    ctx: AudioContext,
    bus: AudioNode,
    t: SfxTimbre,
    freq: number,
    opts: { gain?: number; ring?: number; delay?: number; echo?: boolean } = {},
  ): void {
    const { overtone, overtoneGain, attack, ring, gain } = t.note;
    const level = gain * (opts.gain ?? 1);
    const length = ring * (opts.ring ?? 1);
    const targets = opts.echo === false ? [bus] : [bus, this.getEcho(ctx, bus)];
    const body = { freq, type: "sine" as const, gain: level, attack, duration: length, delay: opts.delay, jitter: false };
    for (const dest of targets) this.playTone(ctx, dest, body);
    this.playTone(ctx, bus, {
      ...body,
      freq: freq * overtone,
      gain: level * overtoneGain,
      duration: Math.max(0.05, length * 0.35),
    });
  }

  /**
   * Thunder. A near strike (`near` = 1) opens with a tearing crack; a far one
   * (0) is only the roll. The roll is a chain of overlapping swells, because
   * sound from each part of the bolt arrives at its own time.
   */
  private playThunder(ctx: AudioContext, dest: AudioNode, near: number): void {
    const rate = ctx.sampleRate;
    const length = 5.2 + Math.random() * 1.8;
    const buffer = ctx.createBuffer(1, Math.floor(rate * length), rate);
    const data = buffer.getChannelData(0);
    const swells = Array.from({ length: 7 }, (_, i) => ({
      at: 0.12 + i * 0.5 + Math.random() * 0.4,
      rise: 0.1 + Math.random() * 0.25,
      fall: 0.5 + Math.random() * 0.8,
      gain: (0.55 + Math.random() * 0.45) * Math.pow(0.8, i),
    }));
    const rollAt = (t: number) => {
      let sum = 0;
      for (const { at, rise, fall, gain } of swells) {
        if (t > at) sum += gain * Math.min(1, (t - at) / rise) * Math.exp(-Math.max(0, t - at - rise) / fall);
      }
      return sum;
    };
    const block = 256;
    let low = 0;
    for (let start = 0; start < data.length; start += block) {
      const from = rollAt(start / rate);
      const step = (rollAt((start + block) / rate) - from) / block;
      for (let i = 0; i < block && start + i < data.length; i += 1) {
        low = (low + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        data[start + i] = low * 3.4 * (from + step * i);
      }
    }
    const claps = near > 0.25 ? 3 + Math.round(near * 5) : 0;
    for (let c = 0; c < claps; c += 1) {
      const start = Math.floor(rate * (c === 0 ? 0 : Math.random() * 0.55));
      const fade = rate * (0.018 + Math.random() * 0.06);
      const gain = near * near * (c === 0 ? 0.5 : 0.14 + Math.random() * 0.26);
      for (let i = 0; i < fade * 6 && start + i < data.length; i += 1) {
        data[start + i] += (Math.random() * 2 - 1) * gain * Math.exp(-i / fade);
      }
    }
    const t0 = ctx.currentTime;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    audioEngine.recordNodesCreated(3);
    source.buffer = buffer;
    filter.type = "lowpass";
    filter.Q.value = 0.6;
    filter.frequency.setValueAtTime(320 + near * near * 5200, t0);
    filter.frequency.exponentialRampToValueAtTime(260 + near * 340, t0 + 0.7);
    filter.frequency.exponentialRampToValueAtTime(75, t0 + length);
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(0.55 + near * 0.35, t0 + 0.006);
    env.gain.setValueAtTime(0.55 + near * 0.35, t0 + length - 1.6);
    env.gain.linearRampToValueAtTime(0.0001, t0 + length - 0.05);
    source.connect(filter);
    filter.connect(env);
    env.connect(dest);

    let cleaned = false;
    const voice: ActiveVoice = {
      stop: () => {
        try {
          source.stop();
        } catch {
          // already stopped
        }
      },
      cleanup: () => {
        if (cleaned) return;
        cleaned = true;
        source.onended = null;
        source.disconnect();
        filter.disconnect();
        env.disconnect();
        audioEngine.recordNodesDisconnected(3);
        this.unregisterVoice(voice);
      },
    };
    this.registerVoice(voice);
    source.onended = voice.cleanup;
    source.start(t0);
    source.stop(t0 + length);
  }

  /** `level` (0..1) is the pitch of `uiTick` along a slider, or how near `thunder` is. */
  play(event: SoundEvent, packId: AudioPackId = "classic", level = 0.5): void {
    const graph = audioEngine.getGraph();
    if (!graph) return;
    const { ctx, sfxBus } = graph;
    const t = getSfxTimbre(packId);

    try {
      switch (event) {
        case "move":
          this.playMoveTap(ctx, sfxBus, t, 1);
          break;

        case "capture":
          this.playMoveTap(ctx, sfxBus, t, 1.15, 0);
          this.playNoise(ctx, sfxBus, {
            freq: t.noiseFreq * 1.45,
            q: t.noiseQ * 0.85,
            gain: t.noiseGain * 1.1,
            duration: t.moveDecay * 0.75,
            delay: 0.032,
          });
          break;

        case "castle":
          this.playMoveTap(ctx, sfxBus, t, 0.95, 0);
          this.playMoveTap(ctx, sfxBus, t, 1.0, 0.095);
          break;

        case "promote":
          this.playMoveTap(ctx, sfxBus, t, 0.9, 0);
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq, t.chimeFreq * 1.25, t.chimeFreq * 1.5],
            t.jingleWave,
            0.055,
            0.22,
            0.18,
          );
          break;

        case "check":
          this.playMoveTap(ctx, sfxBus, t, 1.0, 0);
          this.playTone(ctx, sfxBus, {
            freq: t.chimeFreq * 1.5,
            endFreq: t.chimeFreq * 1.48,
            type: t.jingleWave,
            gain: 0.24,
            attack: 0.005,
            duration: 0.28,
            delay: 0.02,
          });
          break;

        case "checkmate":
          this.playMoveTap(ctx, sfxBus, t, 1.1, 0);
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq, t.chimeFreq * 1.25, t.chimeFreq * 1.5, t.chimeFreq * 2],
            t.jingleWave,
            0.085,
            0.52,
            0.22,
          );
          break;

        case "stalemate":
        case "draw":
        case "gameDraw":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq * 0.75, t.chimeFreq * 1.0, t.chimeFreq * 0.75],
            "sine",
            0.11,
            0.34,
            0.16,
          );
          break;

        case "gameStart":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq * 0.75, t.chimeFreq],
            t.jingleWave,
            0.09,
            0.24,
            0.16,
          );
          break;

        case "gameWin":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq, t.chimeFreq * 1.25, t.chimeFreq * 1.5, t.chimeFreq * 2],
            t.jingleWave,
            0.09,
            0.48,
            0.22,
          );
          break;

        case "gameLose":
        case "resign":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq * 0.75, t.chimeFreq * 0.6, t.chimeFreq * 0.5],
            "triangle",
            0.12,
            0.36,
            0.18,
          );
          break;

        case "illegal":
          this.playTone(ctx, sfxBus, {
            freq: 140,
            endFreq: 95,
            type: "square",
            gain: 0.1,
            duration: 0.11,
          });
          break;

        case "lowTime":
          this.playTone(ctx, sfxBus, {
            freq: 740,
            type: "triangle",
            gain: 0.2,
            duration: 0.14,
            delay: 0,
            jitter: false,
          });
          this.playTone(ctx, sfxBus, {
            freq: 740,
            type: "triangle",
            gain: 0.2,
            duration: 0.14,
            delay: 0.18,
            jitter: false,
          });
          break;

        case "clockTick":
          this.playTone(ctx, sfxBus, {
            freq: 1050,
            endFreq: 720,
            type: "sine",
            gain: 0.12,
            duration: 0.035,
            jitter: false,
          });
          break;

        case "hintUsed":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq * 1.25, t.chimeFreq * 1.5],
            "sine",
            0.06,
            0.18,
            0.14,
          );
          break;

        case "takebackAccepted":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq * 1.0, t.chimeFreq * 0.75],
            t.jingleWave,
            0.065,
            0.16,
            0.14,
          );
          break;

        case "drawOffer":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq, t.chimeFreq * 1.33],
            "sine",
            0.09,
            0.22,
            0.15,
          );
          break;

        case "challengeReceived":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq, t.chimeFreq * 1.5, t.chimeFreq * 1.25],
            t.jingleWave,
            0.075,
            0.26,
            0.2,
          );
          break;

        case "friendRequest":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq * 0.9, t.chimeFreq * 1.35],
            "sine",
            0.08,
            0.22,
            0.16,
          );
          break;

        case "toast":
          this.playTone(ctx, sfxBus, {
            freq: t.chimeFreq,
            type: "sine",
            gain: 0.1,
            duration: 0.12,
          });
          break;

        case "uiClick":
          this.playTone(ctx, sfxBus, {
            freq: t.bodyFreq * 2.2,
            endFreq: t.bodyFreq * 1.5,
            type: "sine",
            gain: 0.12,
            duration: 0.04,
          });
          break;

        case "uiOn":
          this.playNote(ctx, sfxBus, t, t.scale[4], { gain: 0.55, ring: 0.3, echo: false });
          this.playNote(ctx, sfxBus, t, t.scale[6], { gain: 0.6, ring: 0.45, delay: 0.07 });
          break;

        case "uiOff":
          this.playNote(ctx, sfxBus, t, t.scale[6], { gain: 0.5, ring: 0.25, echo: false });
          this.playNote(ctx, sfxBus, t, t.scale[3], { gain: 0.55, ring: 0.35, delay: 0.07, echo: false });
          break;

        case "uiTab":
          this.playNote(ctx, sfxBus, t, t.scale[5], { gain: 0.6, ring: 0.35, echo: false });
          break;

        case "uiTick": {
          const degree = Math.round(Math.min(1, Math.max(0, level)) * (t.scale.length - 1));
          this.playNote(ctx, sfxBus, t, t.scale[degree], { gain: 0.42, ring: 0.18, echo: false });
          break;
        }

        case "pageTurn":
          this.playNoise(ctx, sfxBus, { freq: 1500, q: 0.7, gain: 0.05, duration: 0.16 });
          this.playNote(ctx, sfxBus, t, t.scale[2], { gain: 0.5, ring: 0.5 });
          this.playNote(ctx, sfxBus, t, t.scale[5], { gain: 0.5, ring: 0.7, delay: 0.08 });
          break;

        case "thunder":
          this.playThunder(ctx, sfxBus, Math.min(1, Math.max(0, level)));
          break;

        case "themeSwitch":
          this.playArpeggio(
            ctx,
            sfxBus,
            [t.chimeFreq * 0.75, t.chimeFreq, t.chimeFreq * 1.5],
            t.jingleWave,
            0.055,
            0.26,
            0.15,
          );
          break;
      }
    } catch {
      // Never throw into gameplay
    }
  }

  /** Stops and disconnects all active SFX voices (for tests / teardown). */
  stopAll(): void {
    const snapshot = [...this.voices];
    for (const v of snapshot) {
      v.stop();
      v.cleanup();
    }
    this.voices = [];
    audioEngine.setActiveSfxVoices(0);
  }
}

export const sfxPlayer = new SfxPlayer();
