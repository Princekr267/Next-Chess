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

  it("defaults to effects and button sounds on, clock tick and replay off", () => {
    expect(DEFAULT_AUDIO_PREFS.clockTickOn).toBe(false);
    expect(DEFAULT_AUDIO_PREFS.replaySoundOn).toBe(false);
    expect(DEFAULT_AUDIO_PREFS.sfxOn).toBe(true);
    expect(DEFAULT_AUDIO_PREFS.muted).toBe(false);
    expect(DEFAULT_AUDIO_PREFS.uiSoundOn).toBe(true);
  });

  it("keeps muted separate from the other switches", () => {
    const saved = {
      ...DEFAULT_AUDIO_PREFS,
      muted: true,
      sfxOn: true,
      uiSoundOn: false,
    };
    writeAudioPrefs(saved);
    const loaded = readAudioPrefs();
    expect(loaded.muted).toBe(true);
    expect(loaded.sfxOn).toBe(true);
    expect(loaded.uiSoundOn).toBe(false);
  });

  it("reads settings saved by older versions", () => {
    const parsed = parseAudioPrefs({
      sfxVolume: 9,
      musicOn: true,
      scrollSoundOn: true,
      musicVolume: 0.4,
      lastSeedByTheme: { classic: 5 },
    });
    expect(parsed.sfxVolume).toBe(1);
    expect(parsed).not.toHaveProperty("musicOn");
    expect(parsed).not.toHaveProperty("scrollSoundOn");
    expect(parsed).not.toHaveProperty("lastSeedByTheme");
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
