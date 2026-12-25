"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useTheme } from "@/components/themes/ThemeProvider";
import {
  DEFAULT_AUDIO_PREFS,
  readAudioPrefs,
  writeAudioPrefs,
  type AudioPrefs,
} from "@/lib/audio/prefs";
import type { SoundEvent, MoveSoundInput, GameStateSoundInput } from "@/lib/audio/events";
import type { MusicSnapshot } from "@/lib/audio/music/types";
import { getThemeDefinition } from "@/lib/themes/registry";
import type { AudioPackId } from "@/lib/themes/types";
import {
  GAME_MOMENT_EVENT,
  isCriticalMove,
  publishGameMoment,
  WEATHER_THUNDER_EVENT,
  type WeatherThunderDetail,
} from "@/lib/themes/weather/thunder-events";

export interface AudioContextValue {
  isMounted: boolean;
  prefs: AudioPrefs;
  music: MusicSnapshot;
  playSound: (event: SoundEvent, opts?: { packId?: AudioPackId }) => void;
  playMoveSound: (
    move: MoveSoundInput | null | undefined,
    game: GameStateSoundInput | null | undefined,
  ) => void;
  toggleMute: () => void;
  setSfxOn: (enabled: boolean) => void;
  setSfxVolume: (volume: number) => void;
  setClockTickOn: (enabled: boolean) => void;
  setMusicOn: (enabled: boolean) => void;
  setMusicVolume: (volume: number) => void;
  setMuteWhenHidden: (enabled: boolean) => void;
  setReplaySoundOn: (enabled: boolean) => void;
  newVariation: () => void;
  previousVariation: () => void;
}

const DEFAULT_MUSIC_SNAPSHOT: MusicSnapshot = {
  isPlaying: false,
  packId: "classic",
  seed: 1,
  nowPlaying: "",
  canGoPrevious: false,
  liteMode: false,
  activeToneNodes: 0,
  createdToneNodes: 0,
  disposedToneNodes: 0,
  activePieceCount: 0,
};

const NOOP_AUDIO_CONTEXT: AudioContextValue = {
  isMounted: false,
  prefs: DEFAULT_AUDIO_PREFS,
  music: DEFAULT_MUSIC_SNAPSHOT,
  playSound: () => {},
  playMoveSound: () => {},
  toggleMute: () => {},
  setSfxOn: () => {},
  setSfxVolume: () => {},
  setClockTickOn: () => {},
  setMusicOn: () => {},
  setMusicVolume: () => {},
  setMuteWhenHidden: () => {},
  setReplaySoundOn: () => {},
  newVariation: () => {},
  previousVariation: () => {},
};

const AudioContext = createContext<AudioContextValue>(NOOP_AUDIO_CONTEXT);

export function useSound(): AudioContextValue {
  return useContext(AudioContext);
}

/** Sounds that mark a check or a result, whether or not they are audible. */
const MOMENT_SOUNDS: ReadonlySet<SoundEvent> = new Set<SoundEvent>([
  "check",
  "checkmate",
  "stalemate",
  "draw",
  "gameWin",
  "gameLose",
  "gameDraw",
  "resign",
]);

interface LoadedAudioRuntime {
  audioEngine: typeof import("@/lib/audio/engine").audioEngine;
  sfxPlayer: typeof import("@/lib/audio/sfx").sfxPlayer;
  soundForMove: typeof import("@/lib/audio/events").soundForMove;
}

interface LoadedMusicRuntime {
  musicManager: typeof import("@/lib/audio/music/manager").musicManager;
}

/**
 * Root client audio coordinator.
 * - Reads `next_chess_audio_prefs_v1` in a `useEffect` after mount (zero SSR/hydration mismatch).
 * - Dynamically imports `engine.ts`, `sfx/*`, `events.ts` only on first sound interaction.
 * - Dynamically imports `music/*` and `tone` only when music is first enabled.
 * - Wraps every call so audio failures never throw into or block gameplay.
 */
export function AudioProvider({ children }: { children: ReactNode }) {
  const { themeId, reduceEffects, isMounted: themeMounted } = useTheme();
  const { reduceMotion } = useReduceMotionPreference();

  const [isMounted, setIsMounted] = useState(false);
  const [prefs, setPrefs] = useState<AudioPrefs>(DEFAULT_AUDIO_PREFS);
  const [music, setMusic] = useState<MusicSnapshot>(DEFAULT_MUSIC_SNAPSHOT);

  const prefsRef = useRef<AudioPrefs>(DEFAULT_AUDIO_PREFS);
  const themeIdRef = useRef(themeId);
  const liteModeRef = useRef(Boolean(reduceEffects || reduceMotion));
  const audioRuntimeRef = useRef<LoadedAudioRuntime | null>(null);
  const audioLoadPromiseRef = useRef<Promise<LoadedAudioRuntime> | null>(null);
  const musicRuntimeRef = useRef<LoadedMusicRuntime | null>(null);
  const musicLoadPromiseRef = useRef<Promise<LoadedMusicRuntime> | null>(null);
  const musicUnsubRef = useRef<(() => void) | null>(null);
  const prevThemeRef = useRef<string | null>(null);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    themeIdRef.current = themeId;
  }, [themeId]);

  const liteMode = Boolean(reduceEffects || reduceMotion);
  useEffect(() => {
    liteModeRef.current = liteMode;
    musicRuntimeRef.current?.musicManager.setLiteMode(liteMode);
  }, [liteMode]);

  // Read persisted prefs strictly after mount
  useEffect(() => {
    const saved = readAudioPrefs();
    prefsRef.current = saved;
    queueMicrotask(() => {
      setPrefs(saved);
      setIsMounted(true);
    });
  }, []);

  const persistPrefs = useCallback((updater: (prev: AudioPrefs) => AudioPrefs) => {
    setPrefs((prev) => {
      const next = updater(prev);
      prefsRef.current = next;
      writeAudioPrefs(next);
      return next;
    });
  }, []);

  const ensureAudioRuntime = useCallback(async (): Promise<LoadedAudioRuntime> => {
    if (audioRuntimeRef.current) return audioRuntimeRef.current;
    if (!audioLoadPromiseRef.current) {
      audioLoadPromiseRef.current = (async () => {
        const [{ audioEngine }, { sfxPlayer }, { soundForMove }] = await Promise.all([
          import("@/lib/audio/engine"),
          import("@/lib/audio/sfx"),
          import("@/lib/audio/events"),
        ]);
        const p = prefsRef.current;
        audioEngine.ensureGraph();
        audioEngine.setMasterMuted(p.muted);
        audioEngine.setSfxVolume(p.sfxVolume);
        audioEngine.setMusicVolume(p.musicVolume);
        const runtime: LoadedAudioRuntime = { audioEngine, sfxPlayer, soundForMove };
        audioRuntimeRef.current = runtime;
        return runtime;
      })();
    }
    return audioLoadPromiseRef.current;
  }, []);

  const ensureMusicRuntime = useCallback(async (): Promise<LoadedMusicRuntime> => {
    if (musicRuntimeRef.current) return musicRuntimeRef.current;
    if (!musicLoadPromiseRef.current) {
      musicLoadPromiseRef.current = (async () => {
        await ensureAudioRuntime();
        const { musicManager } = await import("@/lib/audio/music/manager");
        musicUnsubRef.current?.();
        musicUnsubRef.current = musicManager.subscribe((snap) => {
          setMusic(snap);
        });
        const runtime: LoadedMusicRuntime = { musicManager };
        musicRuntimeRef.current = runtime;
        return runtime;
      })();
    }
    return musicLoadPromiseRef.current;
  }, [ensureAudioRuntime]);

  const playSound = useCallback(
    (event: SoundEvent, opts?: { packId?: AudioPackId }) => {
      if (MOMENT_SOUNDS.has(event)) publishGameMoment();
      const p = prefsRef.current;
      if (p.muted || !p.sfxOn) return;
      if (event === "clockTick" && !p.clockTickOn) return;

      const packId = opts?.packId ?? getThemeDefinition(themeIdRef.current).audio.packId;
      void (async () => {
        try {
          const rt = await ensureAudioRuntime();
          await rt.audioEngine.resume();
          rt.audioEngine.setMasterMuted(prefsRef.current.muted);
          rt.audioEngine.setSfxVolume(prefsRef.current.sfxVolume);
          rt.sfxPlayer.play(event, packId);
        } catch {
          // Audio must never throw into gameplay
        }
      })();
    },
    [ensureAudioRuntime],
  );

  const playMoveSound = useCallback(
    (
      move: MoveSoundInput | null | undefined,
      game: GameStateSoundInput | null | undefined,
    ) => {
      if (isCriticalMove(move, game)) publishGameMoment();
      const p = prefsRef.current;
      if (p.muted || !p.sfxOn) return;
      const packId = getThemeDefinition(themeIdRef.current).audio.packId;
      void (async () => {
        try {
          const rt = await ensureAudioRuntime();
          await rt.audioEngine.resume();
          rt.audioEngine.setMasterMuted(prefsRef.current.muted);
          rt.audioEngine.setSfxVolume(prefsRef.current.sfxVolume);
          const event = rt.soundForMove(move, game);
          rt.sfxPlayer.play(event, packId);
        } catch {
          // Audio must never throw into gameplay
        }
      })();
    },
    [ensureAudioRuntime],
  );

  // Sync interactive theme switches (crossfade music + play new themeSwitch SFX)
  useEffect(() => {
    if (!themeMounted || !isMounted) return;
    const prev = prevThemeRef.current;
    prevThemeRef.current = themeId;
    if (prev === null || prev === themeId) return;

    const def = getThemeDefinition(themeId);
    const savedSeed = prefsRef.current.lastSeedByTheme[def.audio.packId];

    // Update / crossfade music if loaded & active
    if (musicRuntimeRef.current) {
      void musicRuntimeRef.current.musicManager.switchTheme(
        def.audio.packId,
        def.name,
        { seed: savedSeed, liteMode: liteModeRef.current },
      );
    }

    // Play the NEW theme's themeSwitch sound if SFX is on (whether or not music is on)
    if (!prefsRef.current.muted && prefsRef.current.sfxOn) {
      playSound("themeSwitch", { packId: def.audio.packId });
    }
  }, [themeId, themeMounted, isMounted, playSound]);

  // Thunder follows its flash of light, through the ambience already playing.
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | null = null;
    const cancel = () => {
      if (pending !== null) clearTimeout(pending);
      pending = null;
    };
    const onThunder = (e: Event) => {
      cancel();
      const { soundDelayMs } = (e as CustomEvent<WeatherThunderDetail>).detail;
      pending = setTimeout(() => {
        pending = null;
        const manager = musicRuntimeRef.current?.musicManager;
        if (!manager || prefsRef.current.muted || document.hidden) return;
        const snap = manager.getSnapshot();
        if (snap.isPlaying && snap.packId === "monsoon") manager.triggerAmbienceOneShot("thunder");
      }, soundDelayMs);
    };
    window.addEventListener(WEATHER_THUNDER_EVENT, onThunder);
    window.addEventListener(GAME_MOMENT_EVENT, cancel);
    return () => {
      cancel();
      window.removeEventListener(WEATHER_THUNDER_EVENT, onThunder);
      window.removeEventListener(GAME_MOMENT_EVENT, cancel);
    };
  }, []);

  // Tab visibility handling
  useEffect(() => {
    if (!isMounted || typeof document === "undefined") return;
    const onVisibility = () => {
      const hidden = document.hidden;
      const muteHidden = prefsRef.current.muteWhenHidden;
      if (musicRuntimeRef.current) {
        musicRuntimeRef.current.musicManager.handleVisibilityChange(hidden, muteHidden);
      } else if (hidden && muteHidden && audioRuntimeRef.current) {
        void audioRuntimeRef.current.audioEngine.suspend();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isMounted]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      musicUnsubRef.current?.();
      musicUnsubRef.current = null;
      musicRuntimeRef.current?.musicManager.dispose();
    };
  }, []);

  const toggleMute = useCallback(() => {
    persistPrefs((prev) => {
      const muted = !prev.muted;
      audioRuntimeRef.current?.audioEngine.setMasterMuted(muted);
      return { ...prev, muted };
    });
  }, [persistPrefs]);

  const setSfxOn = useCallback(
    (enabled: boolean) => {
      persistPrefs((prev) => ({ ...prev, sfxOn: enabled }));
    },
    [persistPrefs],
  );

  const setSfxVolume = useCallback(
    (volume: number) => {
      const clamped = Math.min(1, Math.max(0, volume));
      persistPrefs((prev) => ({ ...prev, sfxVolume: clamped }));
      audioRuntimeRef.current?.audioEngine.setSfxVolume(clamped);
    },
    [persistPrefs],
  );

  const setClockTickOn = useCallback(
    (enabled: boolean) => {
      persistPrefs((prev) => ({ ...prev, clockTickOn: enabled }));
    },
    [persistPrefs],
  );

  const setMusicOn = useCallback(
    (enabled: boolean) => {
      persistPrefs((prev) => ({ ...prev, musicOn: enabled }));
      const def = getThemeDefinition(themeIdRef.current);

      void (async () => {
        try {
          if (!enabled) {
            musicRuntimeRef.current?.musicManager.pause();
            return;
          }
          const rt = await ensureMusicRuntime();
          const savedSeed = prefsRef.current.lastSeedByTheme[def.audio.packId];
          const snap = await rt.musicManager.play({
            packId: def.audio.packId,
            themeName: def.name,
            seed: savedSeed,
            liteMode: liteModeRef.current,
          });
          persistPrefs((prev) => ({
            ...prev,
            lastSeedByTheme: { ...prev.lastSeedByTheme, [def.audio.packId]: snap.seed },
          }));
        } catch {
          // Never throw into UI
        }
      })();
    },
    [ensureMusicRuntime, persistPrefs],
  );

  const setMusicVolume = useCallback(
    (volume: number) => {
      const clamped = Math.min(1, Math.max(0, volume));
      persistPrefs((prev) => ({ ...prev, musicVolume: clamped }));
      audioRuntimeRef.current?.audioEngine.setMusicVolume(clamped);
    },
    [persistPrefs],
  );

  const setMuteWhenHidden = useCallback(
    (enabled: boolean) => {
      persistPrefs((prev) => ({ ...prev, muteWhenHidden: enabled }));
    },
    [persistPrefs],
  );

  const setReplaySoundOn = useCallback(
    (enabled: boolean) => {
      persistPrefs((prev) => ({ ...prev, replaySoundOn: enabled }));
    },
    [persistPrefs],
  );

  const newVariation = useCallback(() => {
    void (async () => {
      try {
        const rt = await ensureMusicRuntime();
        const snap = await rt.musicManager.newVariation();
        persistPrefs((prev) => ({
          ...prev,
          musicOn: true,
          lastSeedByTheme: { ...prev.lastSeedByTheme, [snap.packId]: snap.seed },
        }));
      } catch {
        // ignore
      }
    })();
  }, [ensureMusicRuntime, persistPrefs]);

  const previousVariation = useCallback(() => {
    void (async () => {
      try {
        const rt = await ensureMusicRuntime();
        const snap = await rt.musicManager.previousVariation();
        persistPrefs((prev) => ({
          ...prev,
          lastSeedByTheme: { ...prev.lastSeedByTheme, [snap.packId]: snap.seed },
        }));
      } catch {
        // ignore
      }
    })();
  }, [ensureMusicRuntime, persistPrefs]);

  const value = useMemo<AudioContextValue>(
    () => ({
      isMounted,
      prefs,
      music,
      playSound,
      playMoveSound,
      toggleMute,
      setSfxOn,
      setSfxVolume,
      setClockTickOn,
      setMusicOn,
      setMusicVolume,
      setMuteWhenHidden,
      setReplaySoundOn,
      newVariation,
      previousVariation,
    }),
    [
      isMounted,
      prefs,
      music,
      playSound,
      playMoveSound,
      toggleMute,
      setSfxOn,
      setSfxVolume,
      setClockTickOn,
      setMusicOn,
      setMusicVolume,
      setMuteWhenHidden,
      setReplaySoundOn,
      newVariation,
      previousVariation,
    ],
  );

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}
