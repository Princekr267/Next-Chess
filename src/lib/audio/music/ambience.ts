import type { AudioPackId } from "@/lib/themes/types";
import { audioEngine } from "../engine";
import { createRng } from "./rng";
import type { AmbienceKind } from "./types";

/**
 * Procedural nature foley & atmospheric ambience synthesizer (raw Web Audio on `engine.ts`'s
 * single AudioContext, routed into `musicBus`).
 *
 * Uses physical modeling & slow LFO modulation instead of flat static noise:
 * - `summerBreeze`: dual out-of-phase LFO-swept pink/brown wind gusts + airy leaf rustle
 * - `frostSnow`: hushed snowfall air + cinematic ice cracks & crystalline frost shimmers
 * - `monsoonStorm`: layered breathing rain + Minnaert water-droplet plinks + distant rolling thunder
 * - `hearthRoom`: soft warm room air + rare gentle hearth crackle
 */

export interface AmbienceHandle {
  start: () => void;
  stop: () => void;
  dispose: () => void;
  /** Expose manual triggers so `/dev/audio` can audition individual foley moments. */
  triggerOneShot?: (kind: "thunder" | "iceCrack" | "iceShimmer" | "droplet") => void;
}

function createPinkNoiseBuffer(ctx: AudioContext, seconds: number, seed: number): AudioBuffer {
  const rng = createRng(seed);
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const out = buffer.getChannelData(0);

  // Paul Kellet refined pink noise filter (warm 1/f natural spectrum)
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let b3 = 0;
  let b4 = 0;
  let b5 = 0;
  let b6 = 0;
  for (let i = 0; i < length; i += 1) {
    const white = rng.next() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.96900 * b2 + white * 0.1538520;
    b3 = 0.86650 * b3 + white * 0.3104856;
    b4 = 0.55000 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.0168980;
    out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.085;
    b6 = white * 0.115926;
  }
  return buffer;
}

function createBrownNoiseBuffer(ctx: AudioContext, seconds: number, seed: number): AudioBuffer {
  const rng = createRng(seed);
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const out = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i += 1) {
    const white = rng.next() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    out[i] = last * 3.2;
  }
  return buffer;
}

function createWhiteNoiseBuffer(ctx: AudioContext, seconds: number, seed: number): AudioBuffer {
  const rng = createRng(seed);
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const out = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    out[i] = rng.next() * 2 - 1;
  }
  return buffer;
}

function makeStereoPanner(ctx: AudioContext, pan: number): AudioNode | null {
  if (typeof ctx.createStereoPanner !== "function") return null;
  try {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    return panner;
  } catch {
    return null;
  }
}

function createLoopingNoiseBed(
  ctx: AudioContext,
  buffer: AudioBuffer,
  dest: AudioNode,
  opts: {
    filterType: BiquadFilterType;
    freq: number;
    q?: number;
    gain: number;
    lfoFreq?: number;
    lfoDepth?: number;
    lfoGainDepth?: number;
    pan?: number;
  },
  trackNode: (node: AudioNode) => void,
  trackSource: (src: OscillatorNode | AudioBufferSourceNode) => void,
): void {
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;

  const filter = ctx.createBiquadFilter();
  filter.type = opts.filterType;
  filter.frequency.value = opts.freq;
  filter.Q.value = opts.q ?? 0.9;

  const gain = ctx.createGain();
  gain.gain.value = opts.gain;

  src.connect(filter);
  filter.connect(gain);

  const panner = opts.pan !== undefined ? makeStereoPanner(ctx, opts.pan) : null;
  if (panner) {
    gain.connect(panner);
    panner.connect(dest);
    trackNode(panner);
  } else {
    gain.connect(dest);
  }

  trackNode(src);
  trackNode(filter);
  trackNode(gain);
  trackSource(src);

  if (opts.lfoFreq && opts.lfoDepth) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = "sine";
    lfo.frequency.value = opts.lfoFreq;
    lfoGain.gain.value = opts.lfoDepth;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    trackNode(lfo);
    trackNode(lfoGain);
    trackSource(lfo);
  }

  if (opts.lfoFreq && opts.lfoGainDepth) {
    const gLfo = ctx.createOscillator();
    const gLfoDepth = ctx.createGain();
    gLfo.type = "sine";
    gLfo.frequency.value = opts.lfoFreq * 0.73;
    gLfoDepth.gain.value = opts.lfoGainDepth;
    gLfo.connect(gLfoDepth);
    gLfoDepth.connect(gain.gain);
    trackNode(gLfo);
    trackNode(gLfoDepth);
    trackSource(gLfo);
  }
}

export function createAmbienceHandle(
  kind: AmbienceKind,
  gainAmount: number,
  seed: number,
  destOverride?: AudioNode,
): AmbienceHandle {
  const noop: AmbienceHandle = { start: () => {}, stop: () => {}, dispose: () => {} };
  if (kind === "none" || gainAmount <= 0) return noop;

  const graph = audioEngine.getGraph();
  if (!graph) return noop;
  const { ctx } = graph;
  const dest = destOverride ?? graph.musicBus;

  // Guard for minimal mocked AudioContexts in unit tests
  if (typeof ctx.createBuffer !== "function" || typeof ctx.createBufferSource !== "function") {
    return noop;
  }

  const rng = createRng(seed * 4871 + 19);
  const permanentNodes: AudioNode[] = [];
  const permanentSources: Array<OscillatorNode | AudioBufferSourceNode> = [];
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const activeTransientStops = new Set<() => void>();

  let running = false;
  let disposed = false;

  const master = ctx.createGain();
  master.gain.value = 0.0001;
  master.connect(dest);
  permanentNodes.push(master);
  audioEngine.recordNodesCreated(1);

  const trackNode = (node: AudioNode) => {
    permanentNodes.push(node);
    audioEngine.recordNodesCreated(1);
  };
  const trackSource = (src: OscillatorNode | AudioBufferSourceNode) => {
    permanentSources.push(src);
  };

  // Pre-build reusable noise buffers once per ambience rig
  const pinkBuf = createPinkNoiseBuffer(ctx, 4.0, seed + 101);
  const brownBuf = createBrownNoiseBuffer(ctx, 4.0, seed + 202);
  const whiteBuf = createWhiteNoiseBuffer(ctx, 2.0, seed + 303);

  // ── ONE-SHOT FOLEY GENERATORS ─────────────────────────────────────────────

  /** Authentic Minnaert bubble water droplet plink (raindrop colliding with puddle). */
  const playDroplet = () => {
    if (disposed || !running) return;
    try {
      const t = ctx.currentTime;
      // Smaller drops = higher pitch; larger drops = deeper plop
      const baseFreq = rng.chance(0.35)
        ? 820 + rng.next() * 750
        : 1400 + rng.next() * 2100;
      const dur = 0.02 + rng.next() * 0.022;
      // Normalized inside `master` (already scaled by recipe ambienceGain)
      const peak = 0.36 + rng.next() * 0.34;

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const panner = makeStereoPanner(ctx, rng.next() * 1.5 - 0.75);
      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq * 0.88, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, t + dur * 0.65);
      osc.frequency.exponentialRampToValueAtTime(baseFreq, t + dur);

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.0025);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env);
      if (panner) {
        env.connect(panner);
        panner.connect(master);
      } else {
        env.connect(master);
      }

      const nodesCreated = panner ? 3 : 2;
      audioEngine.recordNodesCreated(nodesCreated);

      let cleaned = false;
      const stopFn = () => {
        try { osc.stop(); } catch { /* noop */ }
      };
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        activeTransientStops.delete(stopFn);
        osc.onended = null;
        try {
          osc.disconnect();
          env.disconnect();
          panner?.disconnect();
        } catch { /* noop */ }
        audioEngine.recordNodesDisconnected(nodesCreated);
      };

      activeTransientStops.add(stopFn);
      osc.onended = cleanup;
      osc.start(t);
      osc.stop(t + dur + 0.025);
    } catch {
      // Never throw into audio playback
    }
  };

  /** Distant calm rolling thunder swell (multi-peak lowpass brown/pink rumble). */
  const playThunder = () => {
    if (disposed || !running) return;
    try {
      const t = ctx.currentTime;
      const duration = 5.2 + rng.next() * 2.4;

      const src = ctx.createBufferSource();
      src.buffer = brownBuf;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.Q.value = 0.8;
      // Soft distant crack -> deep rolling rumble -> second echo swell -> fade
      filter.frequency.setValueAtTime(420, t);
      filter.frequency.exponentialRampToValueAtTime(95, t + 0.65);
      filter.frequency.exponentialRampToValueAtTime(155, t + 1.85);
      filter.frequency.exponentialRampToValueAtTime(70, t + 3.4);
      filter.frequency.exponentialRampToValueAtTime(42, t + duration);

      const env = ctx.createGain();
      const peak = 0.85 + rng.next() * 0.35;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak * 0.55, t + 0.25);
      env.gain.linearRampToValueAtTime(peak, t + 0.75);
      env.gain.exponentialRampToValueAtTime(peak * 0.35, t + 1.9);
      env.gain.linearRampToValueAtTime(peak * 0.52, t + 2.55);
      env.gain.exponentialRampToValueAtTime(0.0001, t + duration);

      const subOsc = ctx.createOscillator();
      const subGain = ctx.createGain();
      subOsc.type = "sine";
      subOsc.frequency.setValueAtTime(54, t);
      subOsc.frequency.exponentialRampToValueAtTime(30, t + 3.2);
      subGain.gain.setValueAtTime(0.0001, t);
      subGain.gain.linearRampToValueAtTime(peak * 0.22, t + 0.55);
      subGain.gain.exponentialRampToValueAtTime(0.0001, t + 3.8);

      const panner = makeStereoPanner(ctx, rng.next() * 0.9 - 0.45);

      src.connect(filter);
      filter.connect(env);
      subOsc.connect(subGain);
      if (panner) {
        env.connect(panner);
        subGain.connect(panner);
        panner.connect(master);
      } else {
        env.connect(master);
        subGain.connect(master);
      }

      const nodesCreated = panner ? 6 : 5;
      audioEngine.recordNodesCreated(nodesCreated);

      let cleaned = false;
      const stopFn = () => {
        try { src.stop(); } catch { /* noop */ }
        try { subOsc.stop(); } catch { /* noop */ }
      };
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        activeTransientStops.delete(stopFn);
        src.onended = null;
        try {
          src.disconnect();
          filter.disconnect();
          env.disconnect();
          subOsc.disconnect();
          subGain.disconnect();
          panner?.disconnect();
        } catch { /* noop */ }
        audioEngine.recordNodesDisconnected(nodesCreated);
      };

      activeTransientStops.add(stopFn);
      src.onended = cleanup;
      src.start(t);
      subOsc.start(t);
      src.stop(t + duration + 0.1);
      subOsc.stop(t + Math.min(duration, 4.1));
    } catch {
      // ignore
    }
  };

  /** Cinematic crisp ice crack / crystalline frost fracture pop. */
  const playIceCrack = () => {
    if (disposed || !running) return;
    try {
      const t = ctx.currentTime;
      const bursts = rng.chance(0.4) ? 2 : 1;

      for (let i = 0; i < bursts; i += 1) {
        const delay = i * (0.045 + rng.next() * 0.06);
        const dur = 0.028 + rng.next() * 0.04;
        const src = ctx.createBufferSource();
        src.buffer = whiteBuf;

        const hp = ctx.createBiquadFilter();
        hp.type = "bandpass";
        hp.frequency.setValueAtTime(3400 + rng.next() * 3400, t + delay);
        hp.Q.value = 3.2 + rng.next() * 2.5;

        const env = ctx.createGain();
        const peak = 0.48 + rng.next() * 0.35;
        env.gain.setValueAtTime(0.0001, t + delay);
        env.gain.linearRampToValueAtTime(peak, t + delay + 0.002);
        env.gain.exponentialRampToValueAtTime(0.0001, t + delay + dur);

        const panner = makeStereoPanner(ctx, rng.next() * 1.4 - 0.7);
        src.connect(hp);
        hp.connect(env);
        if (panner) {
          env.connect(panner);
          panner.connect(master);
        } else {
          env.connect(master);
        }

        const nodesCreated = panner ? 4 : 3;
        audioEngine.recordNodesCreated(nodesCreated);

        let cleaned = false;
        const stopFn = () => {
          try { src.stop(); } catch { /* noop */ }
        };
        const cleanup = () => {
          if (cleaned) return;
          cleaned = true;
          activeTransientStops.delete(stopFn);
          src.onended = null;
          try {
            src.disconnect();
            hp.disconnect();
            env.disconnect();
            panner?.disconnect();
          } catch { /* noop */ }
          audioEngine.recordNodesDisconnected(nodesCreated);
        };

        activeTransientStops.add(stopFn);
        src.onended = cleanup;
        src.start(t + delay);
        src.stop(t + delay + dur + 0.02);
      }
    } catch {
      // ignore
    }
  };

  /** Movie-like glistening frost/ice shimmer (ethereal glassy harmonic sweep). */
  const playIceShimmer = () => {
    if (disposed || !running) return;
    try {
      const t = ctx.currentTime;
      const baseFreq = rng.pick([1760, 2093, 2349.3, 2637, 3136]); // airy winter harmonics
      const dur = 1.15 + rng.next() * 0.85;

      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const env = ctx.createGain();
      const panner = makeStereoPanner(ctx, rng.next() * 1.4 - 0.7);

      osc.type = "sine";
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.006, t + dur);

      overtone.type = "sine";
      overtone.frequency.setValueAtTime(baseFreq * 2.01, t);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.value = 0.25;

      const peak = 0.32;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak, t + 0.12);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      if (panner) {
        env.connect(panner);
        panner.connect(master);
      } else {
        env.connect(master);
      }

      const nodesCreated = panner ? 5 : 4;
      audioEngine.recordNodesCreated(nodesCreated);

      let cleaned = false;
      const stopFn = () => {
        try { osc.stop(); } catch { /* noop */ }
        try { overtone.stop(); } catch { /* noop */ }
      };
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        activeTransientStops.delete(stopFn);
        osc.onended = null;
        try {
          osc.disconnect();
          overtone.disconnect();
          overtoneGain.disconnect();
          env.disconnect();
          panner?.disconnect();
        } catch { /* noop */ }
        audioEngine.recordNodesDisconnected(nodesCreated);
      };

      activeTransientStops.add(stopFn);
      osc.onended = cleanup;
      osc.start(t);
      overtone.start(t);
      osc.stop(t + dur + 0.05);
      overtone.stop(t + dur + 0.05);
    } catch {
      // ignore
    }
  };

  /** Soft subtle hearth/wood-parlor crackle. */
  const playHearthCrackle = () => {
    if (disposed || !running) return;
    try {
      const t = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = whiteBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1800 + rng.next() * 2400;
      bp.Q.value = 4.0;
      const env = ctx.createGain();
      const dur = 0.014 + rng.next() * 0.016;
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(0.32, t + 0.0015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      src.connect(bp);
      bp.connect(env);
      env.connect(master);
      audioEngine.recordNodesCreated(3);

      let cleaned = false;
      const stopFn = () => {
        try { src.stop(); } catch { /* noop */ }
      };
      const cleanup = () => {
        if (cleaned) return;
        cleaned = true;
        activeTransientStops.delete(stopFn);
        src.onended = null;
        try {
          src.disconnect();
          bp.disconnect();
          env.disconnect();
        } catch { /* noop */ }
        audioEngine.recordNodesDisconnected(3);
      };
      activeTransientStops.add(stopFn);
      src.onended = cleanup;
      src.start(t);
      src.stop(t + dur + 0.015);
    } catch {
      // ignore
    }
  };

  // ── BUILD CONTINUOUS AMBIENCE BEDS ────────────────────────────────────────
  if (kind === "summerBreeze" || kind === "forestWind" || kind === "wind") {
    // Warm slow gusting breeze (left-right stereo movement via dual beds)
    createLoopingNoiseBed(
      ctx,
      brownBuf,
      master,
      {
        filterType: "bandpass",
        freq: kind === "summerBreeze" ? 310 : 280,
        q: 1.4,
        gain: 0.55,
        lfoFreq: 0.11,
        lfoDepth: 220,
        lfoGainDepth: 0.2,
        pan: -0.32,
      },
      trackNode,
      trackSource,
    );
    // Airy high leaf/palm rustle breathing slowly
    createLoopingNoiseBed(
      ctx,
      pinkBuf,
      master,
      {
        filterType: "bandpass",
        freq: kind === "summerBreeze" ? 2100 : 1450,
        q: 1.1,
        gain: 0.16,
        lfoFreq: 0.08,
        lfoDepth: 850,
        lfoGainDepth: 0.09,
        pan: 0.35,
      },
      trackNode,
      trackSource,
    );
  } else if (kind === "frostSnow") {
    // Hushed muffled snowfall blanket (gentle lowpassed air, zero harsh wind)
    createLoopingNoiseBed(
      ctx,
      pinkBuf,
      master,
      {
        filterType: "lowpass",
        freq: 980,
        q: 0.6,
        gain: 0.38,
        lfoFreq: 0.07,
        lfoDepth: 340,
        lfoGainDepth: 0.12,
        pan: -0.15,
      },
      trackNode,
      trackSource,
    );
    createLoopingNoiseBed(
      ctx,
      pinkBuf,
      master,
      {
        filterType: "bandpass",
        freq: 2900,
        q: 1.3,
        gain: 0.08,
        lfoFreq: 0.055,
        lfoDepth: 750,
        lfoGainDepth: 0.04,
        pan: 0.22,
      },
      trackNode,
      trackSource,
    );
  } else if (kind === "monsoonStorm" || kind === "rain") {
    // Warm steady rain body
    createLoopingNoiseBed(
      ctx,
      pinkBuf,
      master,
      {
        filterType: "lowpass",
        freq: 980,
        q: 0.6,
        gain: 0.58,
        lfoFreq: 0.09,
        lfoDepth: 260,
        lfoGainDepth: 0.12,
        pan: -0.2,
      },
      trackNode,
      trackSource,
    );
    // Crisp soft upper rain patter (breathing intensity)
    createLoopingNoiseBed(
      ctx,
      pinkBuf,
      master,
      {
        filterType: "bandpass",
        freq: 2450,
        q: 0.75,
        gain: 0.34,
        lfoFreq: 0.065,
        lfoDepth: 680,
        lfoGainDepth: 0.11,
        pan: 0.25,
      },
      trackNode,
      trackSource,
    );
  } else if (kind === "hearthRoom" || kind === "vinylCrackle") {
    // Very cozy soft room warmth
    createLoopingNoiseBed(
      ctx,
      brownBuf,
      master,
      {
        filterType: "lowpass",
        freq: 240,
        q: 0.7,
        gain: 0.18,
      },
      trackNode,
      trackSource,
    );
  }

  const scheduleLoop = (fn: () => void, minMs: number, maxMs: number, initialDelayMs?: number) => {
    const wait = initialDelayMs ?? minMs + rng.next() * (maxMs - minMs);
    const id = setTimeout(() => {
      timers.delete(id);
      if (disposed || !running) return;
      fn();
      scheduleLoop(fn, minMs, maxMs);
    }, wait);
    timers.add(id);
  };

  return {
    start: () => {
      if (disposed || running) return;
      running = true;
      const now = ctx.currentTime;
      try {
        master.gain.cancelScheduledValues(now);
        master.gain.setValueAtTime(0.0001, now);
        master.gain.linearRampToValueAtTime(gainAmount, now + 1.8);
      } catch {
        master.gain.value = gainAmount;
      }

      for (const src of permanentSources) {
        try {
          src.start();
        } catch {
          // already started
        }
      }

      if (kind === "monsoonStorm" || kind === "rain") {
        // Frequent gentle puddle droplets
        scheduleLoop(playDroplet, 130, 420, 260);
        // Second sparse droplet layer for depth
        scheduleLoop(playDroplet, 450, 1200, 720);
        // Thunder has no timer here: the weather scheduler triggers it (see
        // `weather:thunder`), so sound follows the light and obeys the toggle.
      } else if (kind === "frostSnow") {
        // Movie-like ice crack/sparkle moments
        scheduleLoop(playIceCrack, 2_800, 6_400, 1_400);
        scheduleLoop(playIceShimmer, 3_600, 7_800, 2_100);
      } else if (kind === "hearthRoom" || kind === "vinylCrackle") {
        scheduleLoop(playHearthCrackle, 1_400, 4_200, 1_800);
      }
    },

    stop: () => {
      running = false;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      for (const stopFn of [...activeTransientStops]) stopFn();
      activeTransientStops.clear();
      try {
        const now = ctx.currentTime;
        master.gain.cancelScheduledValues(now);
        master.gain.setTargetAtTime(0.0001, now, 0.25);
      } catch {
        // ignore
      }
    },

    dispose: () => {
      if (disposed) return;
      disposed = true;
      running = false;
      for (const id of timers) clearTimeout(id);
      timers.clear();
      for (const stopFn of [...activeTransientStops]) stopFn();
      activeTransientStops.clear();

      for (const src of permanentSources) {
        try { src.stop(); } catch { /* noop */ }
      }
      for (const node of permanentNodes) {
        try { node.disconnect(); } catch { /* noop */ }
      }
      audioEngine.recordNodesDisconnected(permanentNodes.length);
      permanentSources.length = 0;
      permanentNodes.length = 0;
    },

    triggerOneShot: (shot) => {
      const wasRunning = running;
      running = true;
      if (shot === "thunder") playThunder();
      else if (shot === "iceCrack") playIceCrack();
      else if (shot === "iceShimmer") playIceShimmer();
      else if (shot === "droplet") playDroplet();
      running = wasRunning;
    },
  };
}

export function getAmbiencePackPreset(packId: AudioPackId): { kind: AmbienceKind; gain: number } {
  switch (packId) {
    case "summer":
      return { kind: "summerBreeze", gain: 0.26 };
    case "frost":
      return { kind: "frostSnow", gain: 0.24 };
    case "monsoon":
      return { kind: "monsoonStorm", gain: 0.3 };
    case "classic":
      return { kind: "hearthRoom", gain: 0.14 };
  }
}
