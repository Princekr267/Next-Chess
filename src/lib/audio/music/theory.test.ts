import { describe, expect, it } from "vitest";
import { classicRecipe } from "./recipes/classic";
import { frostRecipe } from "./recipes/frost";
import { monsoonRecipe } from "./recipes/monsoon";
import { summerRecipe } from "./recipes/summer";
import { createRng, formatNowPlaying } from "./rng";
import { generateCompositionPlan, isMidiInScale, voiceLeadChord } from "./theory";

const ALL_RECIPES = [classicRecipe, frostRecipe, summerRecipe, monsoonRecipe];

describe("music rng & theory", () => {
  it("mulberry32 produces identical sequences for identical seeds", () => {
    const a = createRng(1337);
    const b = createRng(1337);
    const seqA = Array.from({ length: 12 }, () => a.next());
    const seqB = Array.from({ length: 12 }, () => b.next());
    expect(seqA).toEqual(seqB);
  });

  it("generates deterministic plans where every note is inside the recipe scale and respects maxPolyphony", () => {
    for (const recipe of ALL_RECIPES) {
      const plan1 = generateCompositionPlan(recipe, 42, 8);
      const plan2 = generateCompositionPlan(recipe, 42, 8);
      expect(plan1).toEqual(plan2);

      for (const bar of plan1.bars) {
        expect(bar.chordMidi.length).toBeLessThanOrEqual(recipe.maxPolyphony);
        for (const midi of bar.chordMidi) {
          expect(isMidiInScale(midi, plan1.rootPc, plan1.mode)).toBe(true);
        }
        expect(isMidiInScale(bar.bassMidi, plan1.rootPc, plan1.mode)).toBe(true);
        for (const step of bar.melodySteps) {
          expect(isMidiInScale(step.midi, plan1.rootPc, plan1.mode)).toBe(true);
        }
        for (const step of bar.arpeggioSteps) {
          expect(isMidiInScale(step.midi, plan1.rootPc, plan1.mode)).toBe(true);
        }
      }
    }
  });

  it("formats deterministic now-playing titles", () => {
    const t1 = formatNowPlaying("Frost", frostRecipe.titleWords, 3);
    const t2 = formatNowPlaying("Frost", frostRecipe.titleWords, 3);
    expect(t1).toBe(t2);
    expect(t1).toMatch(/^Frost — .+ #3$/);
  });

  it("smoothly voice-leads chords and preserves Frost 3/4 holiday waltz meter", () => {
    const led = voiceLeadChord([60, 64, 67], [67, 71, 74]);
    const avgPrev = (60 + 64 + 67) / 3;
    const avgLed = led.reduce((a, b) => a + b, 0) / led.length;
    expect(Math.abs(avgLed - avgPrev)).toBeLessThan(6);

    const frostPlan = generateCompositionPlan(frostRecipe, 7, 8);
    expect(frostPlan.beatsPerBar).toBe(3);
  });
});
