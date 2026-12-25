import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createMockAudioContext } from "../__tests__/mock-audio";
import { audioEngine } from "../engine";
import type { SoundEvent } from "../events";
import { sfxPlayer } from "./index";

const PACKS = ["classic", "frost", "summer", "monsoon"] as const;

describe("sfx player", () => {
  beforeEach(() => {
    audioEngine.setAudioContextCtorForTest(createMockAudioContext().MockAudioContext);
    audioEngine.ensureGraph();
  });
  afterEach(async () => {
    sfxPlayer.stopAll();
    await audioEngine.dispose();
    audioEngine.setAudioContextCtorForTest(null);
  });

  it("makes a sound for every interface event in every theme, and frees it", () => {
    const events: SoundEvent[] = ["uiClick", "uiOn", "uiOff", "uiTab", "uiTick", "pageTurn", "thunder"];
    for (const pack of PACKS) {
      for (const event of events) {
        sfxPlayer.play(event, pack);
        expect(sfxPlayer.getActiveVoiceCount(), `${pack} ${event}`).toBeGreaterThan(0);
        sfxPlayer.stopAll();
        expect(sfxPlayer.getActiveVoiceCount()).toBe(0);
      }
    }
  });

  it("plays a chord on a new chapter and never exceeds the voice cap", () => {
    sfxPlayer.playScrollNote({ step: 4, chapter: false }, "frost");
    const single = sfxPlayer.getActiveVoiceCount();
    sfxPlayer.stopAll();
    sfxPlayer.playScrollNote({ step: 4, chapter: true }, "frost");
    expect(sfxPlayer.getActiveVoiceCount()).toBeGreaterThan(single);
    for (let step = 0; step < 32; step += 1) sfxPlayer.playScrollNote({ step, chapter: false }, "frost");
    expect(sfxPlayer.getActiveVoiceCount()).toBeLessThanOrEqual(24);
  });

  it("does nothing before audio is available", async () => {
    await audioEngine.dispose();
    expect(() => sfxPlayer.play("uiClick")).not.toThrow();
    expect(sfxPlayer.getActiveVoiceCount()).toBe(0);
  });
});
