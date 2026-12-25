import { describe, expect, it } from "vitest";
import { createScrollMelody, MIN_NOTE_GAP_MS, SCROLL_STEPS } from "./scroll-melody";
import { getSfxTimbre } from "./sfx/voices";

const at = (step: number) => (step + 0.5) / SCROLL_STEPS;

describe("scroll melody", () => {
  it("plays one note per step, and the same notes backwards", () => {
    const melody = createScrollMelody();
    let now = 0;
    const play = (step: number) => melody.move(at(step), (now += 200))?.step ?? null;
    expect(play(0)).toBeNull();
    expect([1, 2, 2, 3].map(play)).toEqual([1, 2, null, 3]);
    expect([2, 1, 0].map(play)).toEqual([2, 1, 0]);
  });

  it("marks the first note of each chapter", () => {
    const melody = createScrollMelody(3);
    const marks: number[] = [];
    for (let s = 0; s < SCROLL_STEPS; s += 1) {
      const note = melody.move(at(s), s * 200);
      if (note?.chapter) marks.push(note.step);
    }
    expect(marks).toHaveLength(2);
  });

  it("thins out fast scrolling and ignores jumps", () => {
    const melody = createScrollMelody();
    melody.move(at(0), 0);
    expect(melody.move(at(1), 200)).not.toBeNull();
    expect(melody.move(at(2), 200 + MIN_NOTE_GAP_MS - 1)).toBeNull();
    expect(melody.move(at(3), 200 + MIN_NOTE_GAP_MS)).not.toBeNull();
    expect(melody.move(at(30), 2000)).toBeNull();
  });

  it("has a full melody inside the scale for every theme", () => {
    for (const pack of ["classic", "frost", "summer", "monsoon"] as const) {
      const { melody, scale } = getSfxTimbre(pack);
      expect(melody).toHaveLength(SCROLL_STEPS);
      for (const degree of melody) expect(scale[degree]).toBeGreaterThan(100);
    }
  });
});
