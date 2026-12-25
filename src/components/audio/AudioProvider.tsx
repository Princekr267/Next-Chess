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
import { useTheme } from "@/components/themes/ThemeProvider";
import {
  DEFAULT_AUDIO_PREFS,
  readAudioPrefs,
  writeAudioPrefs,
  type AudioPrefs,
} from "@/lib/audio/prefs";
import type { SoundEvent, MoveSoundInput, GameStateSoundInput } from "@/lib/audio/events";
import type { ScrollNote } from "@/lib/audio/scroll-melody";
import { uiSoundFor } from "@/lib/audio/ui-sounds";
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
  playSound: (event: SoundEvent, opts?: { packId?: AudioPackId; level?: number }) => void;
  playMoveSound: (
    move: MoveSoundInput | null | undefined,
    game: GameStateSoundInput | null | undefined,
  ) => void;
  playScrollNote: (note: ScrollNote) => void;
  toggleMute: () => void;
  setSfxOn: (enabled: boolean) => void;
  setSfxVolume: (volume: number) => void;
  setClockTickOn: (enabled: boolean) => void;
  setUiSoundOn: (enabled: boolean) => void;
  setScrollSoundOn: (enabled: boolean) => void;
  setReplaySoundOn: (enabled: boolean) => void;
}

const NOOP_AUDIO_CONTEXT: AudioContextValue = {
  isMounted: false,
  prefs: DEFAULT_AUDIO_PREFS,
  playSound: () => {},
  playMoveSound: () => {},
  playScrollNote: () => {},
  toggleMute: () => {},
  setSfxOn: () => {},
  setSfxVolume: () => {},
  setClockTickOn: () => {},
  setUiSoundOn: () => {},
  setScrollSoundOn: () => {},
  setReplaySoundOn: () => {},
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

/** Browsers only allow sound after the first click, tap or key press. */
function pageMayPlay(): boolean {
  return navigator.userActivation?.hasBeenActive ?? true;
}

/** Fastest repeat of the slider tick. */
const TICK_GAP_MS = 45;

/**
 * Root client audio coordinator.
 * - Reads `next_chess_audio_prefs_v1` after mount, so server and client markup match.
 * - Loads the engine and sounds on the first sound that is wanted.
 * - Wraps every call, so an audio failure never reaches gameplay.
 */
export function AudioProvider({ children }: { children: ReactNode }) {
  const { themeId, isMounted: themeMounted } = useTheme();

  const [isMounted, setIsMounted] = useState(false);
  const [prefs, setPrefs] = useState<AudioPrefs>(DEFAULT_AUDIO_PREFS);

  const prefsRef = useRef<AudioPrefs>(DEFAULT_AUDIO_PREFS);
  const themeIdRef = useRef(themeId);
  const audioRuntimeRef = useRef<LoadedAudioRuntime | null>(null);
  const audioLoadPromiseRef = useRef<Promise<LoadedAudioRuntime> | null>(null);
  const prevThemeRef = useRef<string | null>(null);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    themeIdRef.current = themeId;
  }, [themeId]);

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
        const runtime: LoadedAudioRuntime = { audioEngine, sfxPlayer, soundForMove };
        audioRuntimeRef.current = runtime;
        return runtime;
      })();
    }
    return audioLoadPromiseRef.current;
  }, []);

  /** Shared path for every sound: checks the settings, wakes the engine, plays. */
  const withPlayer = useCallback(
    (play: (rt: LoadedAudioRuntime, packId: AudioPackId) => void) => {
      if (prefsRef.current.muted || !prefsRef.current.sfxOn) return;
      const packId = getThemeDefinition(themeIdRef.current).audio.packId;
      void (async () => {
        try {
          const rt = await ensureAudioRuntime();
          await rt.audioEngine.resume();
          rt.audioEngine.setMasterMuted(prefsRef.current.muted);
          rt.audioEngine.setSfxVolume(prefsRef.current.sfxVolume);
          play(rt, packId);
        } catch {
          // Audio must never throw into gameplay
        }
      })();
    },
    [ensureAudioRuntime],
  );

  const playSound = useCallback(
    (event: SoundEvent, opts?: { packId?: AudioPackId; level?: number }) => {
      if (MOMENT_SOUNDS.has(event)) publishGameMoment();
      if (event === "clockTick" && !prefsRef.current.clockTickOn) return;
      withPlayer((rt, packId) => rt.sfxPlayer.play(event, opts?.packId ?? packId, opts?.level));
    },
    [withPlayer],
  );

  const playMoveSound = useCallback(
    (
      move: MoveSoundInput | null | undefined,
      game: GameStateSoundInput | null | undefined,
    ) => {
      if (isCriticalMove(move, game)) publishGameMoment();
      withPlayer((rt, packId) => rt.sfxPlayer.play(rt.soundForMove(move, game), packId));
    },
    [withPlayer],
  );

  const playScrollNote = useCallback(
    (note: ScrollNote) => {
      if (!prefsRef.current.scrollSoundOn || !pageMayPlay()) return;
      withPlayer((rt, packId) => rt.sfxPlayer.playScrollNote(note, packId));
    },
    [withPlayer],
  );

  // A theme introduces itself with its own sound when it is picked.
  useEffect(() => {
    if (!themeMounted || !isMounted) return;
    const prev = prevThemeRef.current;
    prevThemeRef.current = themeId;
    if (prev === null || prev === themeId) return;
    playSound("themeSwitch", { packId: getThemeDefinition(themeId).audio.packId });
  }, [themeId, themeMounted, isMounted, playSound]);

  // One listener gives every button, tab, switch, slider and link its sound.
  useEffect(() => {
    let lastTickAt = 0;
    const onClick = (e: MouseEvent) => {
      if (!prefsRef.current.uiSoundOn) return;
      const event = uiSoundFor(e.target);
      if (event) playSound(event);
    };
    const onInput = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLInputElement) || el.type !== "range") return;
      if (!prefsRef.current.uiSoundOn || el.closest('[data-sound="off"]')) return;
      const now = performance.now();
      if (now - lastTickAt < TICK_GAP_MS) return;
      lastTickAt = now;
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      playSound("uiTick", { level: max > min ? (Number(el.value) - min) / (max - min) : 0 });
    };
    // Capture: a switch must be read before its click changes it.
    document.addEventListener("click", onClick, true);
    document.addEventListener("input", onInput, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("input", onInput, true);
    };
  }, [playSound]);

  // Thunder follows its flash of light.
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
        if (!document.hidden && pageMayPlay()) playSound("thunder");
      }, soundDelayMs);
    };
    window.addEventListener(WEATHER_THUNDER_EVENT, onThunder);
    window.addEventListener(GAME_MOMENT_EVENT, cancel);
    return () => {
      cancel();
      window.removeEventListener(WEATHER_THUNDER_EVENT, onThunder);
      window.removeEventListener(GAME_MOMENT_EVENT, cancel);
    };
  }, [playSound]);

  // A hidden tab makes no sound; the next sound wakes the engine again.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) void audioRuntimeRef.current?.audioEngine.suspend();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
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

  const setUiSoundOn = useCallback(
    (enabled: boolean) => {
      persistPrefs((prev) => ({ ...prev, uiSoundOn: enabled }));
    },
    [persistPrefs],
  );

  const setScrollSoundOn = useCallback(
    (enabled: boolean) => {
      persistPrefs((prev) => ({ ...prev, scrollSoundOn: enabled }));
    },
    [persistPrefs],
  );

  const setReplaySoundOn = useCallback(
    (enabled: boolean) => {
      persistPrefs((prev) => ({ ...prev, replaySoundOn: enabled }));
    },
    [persistPrefs],
  );

  const value = useMemo<AudioContextValue>(
    () => ({
      isMounted,
      prefs,
      playSound,
      playMoveSound,
      playScrollNote,
      toggleMute,
      setSfxOn,
      setSfxVolume,
      setClockTickOn,
      setUiSoundOn,
      setScrollSoundOn,
      setReplaySoundOn,
    }),
    [
      isMounted,
      prefs,
      playSound,
      playMoveSound,
      playScrollNote,
      toggleMute,
      setSfxOn,
      setSfxVolume,
      setClockTickOn,
      setUiSoundOn,
      setScrollSoundOn,
      setReplaySoundOn,
    ],
  );

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}
