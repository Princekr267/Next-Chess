import { createRng, type SeededRng } from "./rng";
import type { MusicRecipe, ScaleMode } from "./types";

const SCALE_INTERVALS: Record<ScaleMode, readonly number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  majorPentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
};

const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"] as const;

export function getScaleIntervals(mode: ScaleMode): readonly number[] {
  return SCALE_INTERVALS[mode];
}

export function midiToNoteName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[pc]}${octave}`;
}

export function noteNameToMidi(note: string): number {
  const match = /^([A-G]#?)(-?\d+)$/.exec(note);
  if (!match) return 60;
  const pc = NOTE_NAMES.indexOf(match[1] as (typeof NOTE_NAMES)[number]);
  const octave = Number(match[2]);
  return (octave + 1) * 12 + (pc >= 0 ? pc : 0);
}

/**
 * Returns true if the given MIDI note belongs to the recipe's pitch-class scale
 * anchored at `rootPc`.
 */
export function isMidiInScale(midi: number, rootPc: number, mode: ScaleMode): boolean {
  const intervals = SCALE_INTERVALS[mode];
  const rel = ((midi - rootPc) % 12 + 12) % 12;
  return intervals.includes(rel);
}

/** Converts a 0-based scale degree (may exceed scale length or be negative) to MIDI. */
export function degreeToMidi(
  rootPc: number,
  mode: ScaleMode,
  degree: number,
  octave: number,
): number {
  const intervals = SCALE_INTERVALS[mode];
  const len = intervals.length;
  const wrapped = ((degree % len) + len) % len;
  const octOffset = Math.floor(degree / len);
  return (octave + 1 + octOffset) * 12 + rootPc + intervals[wrapped];
}

/** Builds a chord voicing (3 or 4 MIDI notes, all guaranteed inside the scale). */
export function buildChordVoicing(
  rootPc: number,
  mode: ScaleMode,
  chordDegree: number,
  octave: number,
  includeSeventh = true,
): number[] {
  const tones = includeSeventh ? [0, 2, 4, 6] : [0, 2, 4];
  return tones.map((step) => degreeToMidi(rootPc, mode, chordDegree + step, octave));
}

/**
 * Smooth voice leading: shifts each note by +/-12 semitones to sit closest to the
 * previous chord's center of gravity so harmonies glide seamlessly instead of jumping.
 */
export function voiceLeadChord(prevMidi: readonly number[] | null, nextMidi: number[]): number[] {
  if (!prevMidi || prevMidi.length === 0) return nextMidi;
  const avgPrev = prevMidi.reduce((sum, n) => sum + n, 0) / prevMidi.length;
  const led = nextMidi.map((note) => {
    let best = note;
    let bestDist = Math.abs(note - avgPrev);
    for (const shift of [-12, 12]) {
      const candidate = note + shift;
      const dist = Math.abs(candidate - avgPrev);
      if (dist < bestDist) {
        bestDist = dist;
        best = candidate;
      }
    }
    return best;
  });
  return led.sort((a, b) => a - b);
}

export interface ScheduledBarPlan {
  barIndex: number;
  chordDegree: number;
  chordMidi: number[];
  bassMidi: number;
  melodySteps: Array<{ beatOffset: number; midi: number; durationBeats: number; velocity: number }>;
  arpeggioSteps: Array<{ beatOffset: number; midi: number; velocity: number }>;
}

export interface CompositionPlan {
  rootPc: number;
  mode: ScaleMode;
  bpm: number;
  beatsPerBar: number;
  progression: readonly number[];
  bars: ScheduledBarPlan[];
}

/**
 * Generates a calm, lyrical, deterministic multi-bar phrase plan from `(recipe, seed)`.
 * - Smooth voice-led chord inversions.
 * - Chord-tone melody notes on strong beats, gentle stepwise passing notes on weak beats.
 * - Question-and-answer 4-bar phrasing with breathing rests.
 * - Flowing broken-chord arpeggios instead of stiff mechanical loops.
 */
export function generateCompositionPlan(
  recipe: MusicRecipe,
  seed: number,
  totalBars = 8,
): CompositionPlan {
  const rng = createRng(seed);
  const allRoots = [recipe.rootPc, ...recipe.altRoots];
  const rootPc = rng.pick(allRoots);
  const progression = rng.pick(recipe.progressions);
  const beatsPerBar = recipe.beatsPerBar ?? 4;

  const melodyLayer = recipe.layers.find((l) => l.role === "melody");
  const arpLayer = recipe.layers.find((l) => l.role === "arpeggio");
  const chordLayer = recipe.layers.find((l) => l.role === "chords");
  const bassLayer = recipe.layers.find((l) => l.role === "bass");

  const chordOctave = chordLayer?.octave ?? 4;
  const bassOctave = bassLayer?.octave ?? 2;
  const melodyOctave = melodyLayer?.octave ?? 5;
  const arpOctave = arpLayer?.octave ?? 4;
  const melodyDensity = melodyLayer?.density ?? 0.45;
  const arpDensity = arpLayer?.density ?? 0.6;

  // Build chord sequence first with smooth voice leading
  const barChords: Array<{ degree: number; midi: number[] }> = [];
  let prevChord: number[] | null = null;
  for (let barIndex = 0; barIndex < totalBars; barIndex += 1) {
    const chordPos = Math.floor(barIndex / Math.max(1, recipe.barsPerChord)) % progression.length;
    const chordDegree = progression[chordPos] ?? 0;
    const rawChord = buildChordVoicing(
      rootPc,
      recipe.mode,
      chordDegree,
      chordOctave,
      recipe.mode !== "majorPentatonic" && recipe.mode !== "minorPentatonic",
    ).slice(0, Math.max(1, recipe.maxPolyphony));
    const chordMidi = voiceLeadChord(prevChord, rawChord);
    prevChord = chordMidi;
    barChords.push({ degree: chordDegree, midi: chordMidi });
  }

  // Build a gentle call-and-response rhythmic/contour template over 4 bars
  const rhythmTemplate: Array<Array<{ beat: number; isStrong: boolean; dur: number }>> = [];
  for (let b = 0; b < 4; b += 1) {
    const barBeats: Array<{ beat: number; isStrong: boolean; dur: number }> = [];
    // Leave breathing room on bar 4 (cadence rests)
    const barDensity = b === 3 ? melodyDensity * 0.6 : melodyDensity;
    for (let beat = 0; beat < beatsPerBar; beat += 1) {
      const isStrong = beat === 0 || (beatsPerBar === 4 && beat === 2);
      const prob = isStrong ? Math.min(0.9, barDensity * 1.25) : barDensity * 0.72;
      if (!rng.chance(prob)) continue;
      const dur = isStrong && rng.chance(0.55) ? Math.min(2, beatsPerBar - beat) : 1;
      barBeats.push({ beat, isStrong, dur });
      if (dur >= 2) beat += 1;
    }
    rhythmTemplate.push(barBeats);
  }

  const bars: ScheduledBarPlan[] = [];
  let lastMelodyDegree = 2; // start around the 3rd for warmth

  for (let barIndex = 0; barIndex < totalBars; barIndex += 1) {
    const chordInfo = barChords[barIndex]!;
    const chordDegree = chordInfo.degree;
    const chordMidi = chordInfo.midi;
    const bassMidi = degreeToMidi(rootPc, recipe.mode, chordDegree, bassOctave);

    const isPhraseEnd = barIndex % 4 === 3;
    const isFinalBar = barIndex === totalBars - 1;
    const templateBar = rhythmTemplate[barIndex % 4] ?? [];

    const melodySteps: ScheduledBarPlan["melodySteps"] = [];
    const chordTones = [chordDegree, chordDegree + 2, chordDegree + 4];

    for (const slot of templateBar) {
      let chosenDegree: number;
      if (isFinalBar && slot.beat === 0) {
        // Resolve warmly home to tonic or third
        chosenDegree = rng.chance(0.65) ? 0 : 2;
      } else if (slot.isStrong) {
        // Pick the chord tone closest to the previous melody note for smooth singing lines
        chosenDegree = chordTones.reduce((best, cand) =>
          Math.abs(cand - lastMelodyDegree) < Math.abs(best - lastMelodyDegree) ? cand : best,
        );
        if (rng.chance(0.25)) {
          chosenDegree = rng.pick(chordTones);
        }
      } else {
        // Gentle stepwise passing motion on weak beats
        const step = rng.chance(0.5) ? 1 : -1;
        chosenDegree = Math.max(-1, Math.min(7, lastMelodyDegree + step));
      }

      if (isPhraseEnd && slot === templateBar[templateBar.length - 1] && !isFinalBar) {
        // Question phrase gently floats on the 3rd or 5th
        chosenDegree = rng.pick([chordDegree + 2, chordDegree + 4]);
      }

      lastMelodyDegree = chosenDegree;
      const midi = degreeToMidi(rootPc, recipe.mode, chosenDegree, melodyOctave);
      // Slight human velocity taper on weak beats
      const baseVel = slot.isStrong ? 0.56 : 0.42;
      const velocity = Math.min(0.76, Math.max(0.26, baseVel + (rng.next() - 0.5) * 0.14));

      melodySteps.push({
        beatOffset: slot.beat,
        midi,
        durationBeats: slot.dur,
        velocity,
      });
    }

    // Flowing broken-chord arpeggio pattern (ascending-descending gentle harp wave)
    const arpeggioSteps: ScheduledBarPlan["arpeggioSteps"] = [];
    if (arpLayer) {
      const triad = buildChordVoicing(rootPc, recipe.mode, chordDegree, arpOctave, false);
      const topOct = degreeToMidi(rootPc, recipe.mode, chordDegree, arpOctave + 1);
      const wave =
        beatsPerBar === 3
          ? [triad[0], triad[1], triad[2], topOct, triad[2], triad[1]]
          : [triad[0], triad[1], triad[2], topOct, triad[2], triad[1], triad[2], triad[1]];
      wave.forEach((midi, idx) => {
        if (midi === undefined) return;
        if (idx > 0 && !rng.chance(arpDensity)) return;
        arpeggioSteps.push({
          beatOffset: idx * 0.5,
          midi,
          velocity: 0.24 + (idx === 0 ? 0.1 : 0) + rng.next() * 0.12,
        });
      });
    }

    bars.push({
      barIndex,
      chordDegree,
      chordMidi,
      bassMidi,
      melodySteps,
      arpeggioSteps,
    });
  }

  return {
    rootPc,
    mode: recipe.mode,
    bpm: recipe.bpm,
    beatsPerBar,
    progression,
    bars,
  };
}

export function pickWeightedStep(rng: SeededRng, prev: number): number {
  const r = rng.next();
  if (r < 0.38) return prev - 1;
  if (r < 0.76) return prev + 1;
  return prev;
}
