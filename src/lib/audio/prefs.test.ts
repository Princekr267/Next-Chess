import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  AUDIO_PREFS_STORAGE_KEY,
  DEFAULT_AUDIO_PREFS,
  parseAudioPrefs,
  readAudioPrefs,
  writeAudioPrefs,
} from "./prefs";

describe("audio prefs", () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it("defaults music off, clockTick off, replaySound off, sfx on, muted false", () => {
    expect(DEFAULT_AUDIO_PREFS.musicOn).toBe(false);
    expect(DEFAULT_AUDIO_PREFS.clockTickOn).toBe(false);
    expect(DEFAULT_AUDIO_PREFS.replaySoundOn).toBe(false);
    expect(DEFAULT_AUDIO_PREFS.sfxOn).toBe(true);
    expect(DEFAULT_AUDIO_PREFS.muted).toBe(false);
    expect(DEFAULT_AUDIO_PREFS.musicVolume).toBeLessThan(DEFAULT_AUDIO_PREFS.sfxVolume);
  });

  it("keeps muted separate from sfxOn and musicOn", () => {
    const saved = {
      ...DEFAULT_AUDIO_PREFS,
      muted: true,
      sfxOn: true,
      musicOn: true,
      lastSeedByTheme: { frost: 7 },
    };
    writeAudioPrefs(saved);
    const loaded = readAudioPrefs();
    expect(loaded.muted).toBe(true);
    expect(loaded.sfxOn).toBe(true);
    expect(loaded.musicOn).toBe(true);
    expect(loaded.lastSeedByTheme.frost).toBe(7);
  });

  it("migrates partial objects and clamps out-of-range volumes", () => {
    const parsed = parseAudioPrefs({
      sfxVolume: 9,
      musicVolume: -2,
      lastSeedByTheme: { classic: 5, bad: 0, neg: -1 },
    });
    expect(parsed.sfxVolume).toBe(1);
    expect(parsed.musicVolume).toBe(0);
    expect(parsed.lastSeedByTheme).toEqual({ classic: 5 });
    expect(parsed.sfxOn).toBe(true);
    expect(parsed.clockTickOn).toBe(false);
  });

  it("falls back safely on corrupt JSON or throwing localStorage", () => {
    window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, "{not-valid-json");
    expect(readAudioPrefs()).toEqual(DEFAULT_AUDIO_PREFS);

    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(readAudioPrefs()).toEqual(DEFAULT_AUDIO_PREFS);
  });
});
