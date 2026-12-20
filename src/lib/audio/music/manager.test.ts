import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audioEngine } from "../engine";
import { createMockAudioContext, createMockTone } from "../__tests__/mock-audio";
import { musicManager } from "./manager";
import { setToneModuleForTest } from "./tone-bridge";
import type { AudioPackId } from "@/lib/themes/types";

describe("music manager (Tone.js mocked)", () => {
  const mockAudio = createMockAudioContext();
  const mockTone = createMockTone();

  beforeEach(() => {
    vi.useFakeTimers();
    mockAudio.createdNodes = 0;
    mockAudio.disconnectedNodes = 0;
    mockTone.reset();
    audioEngine.setAudioContextCtorForTest(mockAudio.MockAudioContext);
    setToneModuleForTest(mockTone.mockTone);
    musicManager.resetStatsForTest();
  });

  afterEach(async () => {
    musicManager.dispose();
    await audioEngine.dispose();
    audioEngine.setAudioContextCtorForTest(null);
    setToneModuleForTest(null);
    vi.useRealTimers();
  });

  it("binds Tone.setContext once and disposes every created node on pause", async () => {
    await musicManager.play({ packId: "classic", themeName: "Classic", seed: 10, crossfadeSec: 0 });
    expect(mockTone.setContextCalls).toBe(1);
    expect(mockTone.startCalls).toBe(1);
    expect(mockTone.createdToneNodes).toBeGreaterThan(0);

    musicManager.pause();
    expect(mockTone.disposedToneNodes).toBe(mockTone.createdToneNodes);
    expect(musicManager.getSnapshot().activeToneNodes).toBe(0);
  });

  it("tracks last 5 seeds for previous/new variation and crossfades cleanly", async () => {
    await musicManager.play({ packId: "frost", themeName: "Frost", seed: 1, crossfadeSec: 0.2 });
    await musicManager.newVariation();
    const secondSeed = musicManager.getSnapshot().seed;
    expect(secondSeed).not.toBe(1);
    expect(musicManager.getSnapshot().canGoPrevious).toBe(true);

    await musicManager.previousVariation();
    expect(musicManager.getSnapshot().seed).toBe(1);

    vi.advanceTimersByTime(3000);
    musicManager.pause();
    expect(mockTone.disposedToneNodes).toBe(mockTone.createdToneNodes);
  });

  it("switches themes 20 times with zero leaked Tone nodes or active timers", async () => {
    const packs: AudioPackId[] = ["classic", "frost", "summer", "monsoon"];
    for (let i = 0; i < 20; i += 1) {
      const packId = packs[i % packs.length];
      await musicManager.switchTheme(packId, packId, { seed: i + 1 });
      if (i === 0) {
        await musicManager.play({ packId, themeName: packId, seed: i + 1, crossfadeSec: 0.2 });
      }
      vi.advanceTimersByTime(2200);
    }

    musicManager.dispose();
    await audioEngine.dispose();
    expect(mockTone.createdToneNodes).toBeGreaterThan(0);
    expect(mockTone.disposedToneNodes).toBe(mockTone.createdToneNodes);
    expect(musicManager.getSnapshot().activePieceCount).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("handles hidden tab: pauses when muteWhenHidden=true, raises lookAhead when false", async () => {
    await musicManager.play({ packId: "summer", themeName: "Summer", seed: 5, crossfadeSec: 0 });
    expect(mockTone.transportState).toBe("started");

    musicManager.handleVisibilityChange(true, false);
    expect(mockTone.lookAhead).toBeGreaterThanOrEqual(1.5);

    musicManager.handleVisibilityChange(false, false);
    expect(mockTone.lookAhead).toBeCloseTo(0.1, 2);

    musicManager.handleVisibilityChange(true, true);
    expect(mockTone.transportState).toBe("paused");
  });
});
