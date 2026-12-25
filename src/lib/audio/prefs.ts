import { z } from "zod";

export const AUDIO_PREFS_STORAGE_KEY = "next_chess_audio_prefs_v1";

export const AUDIO_PREFS_SCHEMA = z.object({
  version: z.literal(1).default(1),
  muted: z.boolean().default(false),
  sfxOn: z.boolean().default(true),
  sfxVolume: z.number().min(0).max(1).default(0.7),
  clockTickOn: z.boolean().default(false),
  /** Buttons, tabs, switches, sliders and links. */
  uiSoundOn: z.boolean().default(true),
  /** The melody played by scrolling the landing hero. */
  scrollSoundOn: z.boolean().default(true),
  replaySoundOn: z.boolean().default(false),
});

export type AudioPrefs = z.infer<typeof AUDIO_PREFS_SCHEMA>;

export const DEFAULT_AUDIO_PREFS: AudioPrefs = {
  version: 1,
  muted: false,
  sfxOn: true,
  sfxVolume: 0.7,
  clockTickOn: false,
  uiSoundOn: true,
  scrollSoundOn: true,
  replaySoundOn: false,
};

/**
 * Safely parses unknown/legacy JSON into validated `AudioPrefs`.
 * Falls back field-by-field to `DEFAULT_AUDIO_PREFS` if storage data is corrupt or partial.
 */
export function parseAudioPrefs(raw: unknown): AudioPrefs {
  const full = AUDIO_PREFS_SCHEMA.safeParse(raw);
  if (full.success) return full.data;

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ...DEFAULT_AUDIO_PREFS };
  }

  const record = raw as Record<string, unknown>;
  const flag = (key: "muted" | "sfxOn" | "clockTickOn" | "uiSoundOn" | "scrollSoundOn" | "replaySoundOn") =>
    typeof record[key] === "boolean" ? record[key] : DEFAULT_AUDIO_PREFS[key];

  return {
    version: 1,
    muted: flag("muted"),
    sfxOn: flag("sfxOn"),
    sfxVolume:
      typeof record.sfxVolume === "number" && Number.isFinite(record.sfxVolume)
        ? Math.min(1, Math.max(0, record.sfxVolume))
        : DEFAULT_AUDIO_PREFS.sfxVolume,
    clockTickOn: flag("clockTickOn"),
    uiSoundOn: flag("uiSoundOn"),
    scrollSoundOn: flag("scrollSoundOn"),
    replaySoundOn: flag("replaySoundOn"),
  };
}

export function readAudioPrefs(): AudioPrefs {
  if (typeof window === "undefined") {
    return { ...DEFAULT_AUDIO_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(AUDIO_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUDIO_PREFS };
    return parseAudioPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AUDIO_PREFS };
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
