import { z } from "zod";

export const AUDIO_PREFS_STORAGE_KEY = "next_chess_audio_prefs_v1";

export const AUDIO_PREFS_SCHEMA = z.object({
  version: z.literal(1).default(1),
  muted: z.boolean().default(false),
  sfxOn: z.boolean().default(true),
  sfxVolume: z.number().min(0).max(1).default(0.7),
  clockTickOn: z.boolean().default(false),
  musicOn: z.boolean().default(false),
  musicVolume: z.number().min(0).max(1).default(0.25),
  muteWhenHidden: z.boolean().default(true),
  replaySoundOn: z.boolean().default(false),
  lastSeedByTheme: z.record(z.string(), z.number().int().min(1)).default({}),
});

export type AudioPrefs = z.infer<typeof AUDIO_PREFS_SCHEMA>;

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  version: 1,
  muted: false,
  sfxOn: true,
  sfxVolume: 0.7,
  clockTickOn: false,
  musicOn: false,
  musicVolume: 0.25,
  muteWhenHidden: true,
  replaySoundOn: false,
  lastSeedByTheme: {},
};

/**
 * Safely parses unknown/legacy JSON into validated `AudioPrefs`.
 * Falls back field-by-field to `DEFAULT_AUDIO_PREFS` if storage data is corrupt or partial.
 */
export function parseAudioPrefs(raw: unknown): AudioPrefs {
  const full = AUDIO_PREFS_SCHEMA.safeParse(raw);
  if (full.success) return full.data;

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_AUDIO_PREFS, lastSeedByTheme: {} };
  }

  const record = raw as Record<string, unknown>;
  const seeds: Record<string, number> = {};
  if (record.lastSeedByTheme && typeof record.lastSeedByTheme === "object" && !Array.isArray(record.lastSeedByTheme)) {
    for (const [k, v] of Object.entries(record.lastSeedByTheme as Record<string, unknown>)) {
      if (typeof v === "number" && Number.isInteger(v) && v >= 1) {
        seeds[k] = v;
      }
    }
  }

  return {
    version: 1,
    muted: typeof record.muted === "boolean" ? record.muted : DEFAULT_AUDIO_PREFS.muted,
    sfxOn: typeof record.sfxOn === "boolean" ? record.sfxOn : DEFAULT_AUDIO_PREFS.sfxOn,
    sfxVolume:
      typeof record.sfxVolume === "number" && Number.isFinite(record.sfxVolume)
        ? Math.min(1, Math.max(0, record.sfxVolume))
        : DEFAULT_AUDIO_PREFS.sfxVolume,
    clockTickOn:
      typeof record.clockTickOn === "boolean" ? record.clockTickOn : DEFAULT_AUDIO_PREFS.clockTickOn,
    musicOn: typeof record.musicOn === "boolean" ? record.musicOn : DEFAULT_AUDIO_PREFS.musicOn,
    musicVolume:
      typeof record.musicVolume === "number" && Number.isFinite(record.musicVolume)
        ? Math.min(1, Math.max(0, record.musicVolume))
        : DEFAULT_AUDIO_PREFS.musicVolume,
    muteWhenHidden:
      typeof record.muteWhenHidden === "boolean"
        ? record.muteWhenHidden
        : DEFAULT_AUDIO_PREFS.muteWhenHidden,
    replaySoundOn:
      typeof record.replaySoundOn === "boolean"
        ? record.replaySoundOn
        : DEFAULT_AUDIO_PREFS.replaySoundOn,
    lastSeedByTheme: seeds,
  };
}

export function readAudioPrefs(): AudioPrefs {
  if (typeof window === "undefined") {
    return { ...DEFAULT_AUDIO_PREFS, lastSeedByTheme: {} };
  }
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS, lastSeedByTheme: {} };
    return parseAudioPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AUDIO_PREFS, lastSeedByTheme: {} };
  }
}

export function writeAudioPrefs(prefs: AudioPrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(AUDIO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota or restricted-context errors
  }
}
