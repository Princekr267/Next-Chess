"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  BUILTIN_PRESETS,
  cloneSettings,
  createDefaultStore,
  deleteUserPreset,
  loadSettingsStore,
  resolveActivePresetId,
  sanitizeSettings,
  saveSettingsStore,
  saveUserPreset,
  type GameSettings,
  type SavedPreset,
  type StoredSettingsPayload,
} from "@/lib/game-settings";

const PERSIST_DEBOUNCE_MS = 250;

export interface UseGameSettingsResult {
  settings: GameSettings;
  userPresets: SavedPreset[];
  activePresetId: string;
  isLoaded: boolean;
  updateSettings: (updater: GameSettings | ((prev: GameSettings) => GameSettings)) => void;
  saveDefaultSettings: (nextSettings: GameSettings) => void;
  selectPreset: (presetId: string) => void;
  saveCurrentAsPreset: (
    name: string,
    overrideSettings?: GameSettings,
  ) => { ok: boolean; error?: string; savedName?: string; savedId?: string };
  deletePreset: (presetId: string) => void;
}

/**
 * React hook managing pre-game settings & saved user presets in localStorage.
 * Loads once on mount without overwriting saved defaults, debounces writes cleanly,
 * and exposes `saveDefaultSettings` / `saveCurrentAsPreset` for setup screens.
 */
export function useGameSettings(): UseGameSettingsResult {
  const [store, setStore] = useState<StoredSettingsPayload>(() => createDefaultStore());
  const [isLoaded, setIsLoaded] = useState(false);
  const hasHydratedRef = useRef(false);
  const dirtyRef = useRef(false);
  const latestStoreRef = useRef<StoredSettingsPayload>(store);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    latestStoreRef.current = store;
  }, [store]);

  // Load persisted store once after mount (avoids SSR hydration mismatch).
  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      const loaded = loadSettingsStore();
      hasHydratedRef.current = true;
      latestStoreRef.current = loaded;
      setStore(loaded);
      setIsLoaded(true);
    });

    return () => {
      cancelled = true;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      if (dirtyRef.current) {
        saveSettingsStore(latestStoreRef.current);
        dirtyRef.current = false;
      }
    };
  }, []);

  const schedulePersist = useCallback((nextStore: StoredSettingsPayload) => {
    latestStoreRef.current = nextStore;
    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
    }
    dirtyRef.current = true;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null;
      if (dirtyRef.current) {
        saveSettingsStore(latestStoreRef.current);
        dirtyRef.current = false;
      }
    }, PERSIST_DEBOUNCE_MS);
  }, []);

  const persistImmediate = useCallback((nextStore: StoredSettingsPayload) => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    hasHydratedRef.current = true;
    dirtyRef.current = false;
    latestStoreRef.current = nextStore;
    saveSettingsStore(nextStore);
  }, []);

  const updateSettings = useCallback(
    (updater: GameSettings | ((prev: GameSettings) => GameSettings)) => {
      setStore((prev) => {
        const nextLastUsed =
          typeof updater === "function" ? updater(prev.lastUsed) : cloneSettings(updater);
        const nextStore: StoredSettingsPayload = {
          ...prev,
          lastUsed: sanitizeSettings(nextLastUsed),
        };
        schedulePersist(nextStore);
        return nextStore;
      });
    },
    [schedulePersist],
  );

  const saveDefaultSettings = useCallback(
    (nextSettings: GameSettings) => {
      const clean = cloneSettings(sanitizeSettings(nextSettings));
      setStore((prev) => {
        const nextStore: StoredSettingsPayload = {
          ...prev,
          lastUsed: clean,
        };
        persistImmediate(nextStore);
        return nextStore;
      });
    },
    [persistImmediate],
  );

  const selectPreset = useCallback(
    (presetId: string) => {
      const builtin = BUILTIN_PRESETS.find((p) => p.id === presetId);
      if (builtin) {
        updateSettings(cloneSettings(builtin.settings));
        return;
      }
      const userMatch = latestStoreRef.current.presets.find((p) => p.id === presetId);
      if (userMatch) {
        updateSettings(cloneSettings(userMatch.settings));
      }
    },
    [updateSettings],
  );

  const saveCurrentAsPreset = useCallback(
    (
      name: string,
      overrideSettings?: GameSettings,
    ): { ok: boolean; error?: string; savedName?: string; savedId?: string } => {
      const current = latestStoreRef.current;
      const targetSettings = overrideSettings ?? current.lastUsed;
      const result = saveUserPreset(current.presets, name, targetSettings);
      if (!result.saved) {
        return { ok: false, error: result.error };
      }
      const nextStore: StoredSettingsPayload = {
        ...current,
        presets: result.presets,
      };
      setStore(nextStore);
      persistImmediate(nextStore);
      return { ok: true, savedName: result.saved.name, savedId: result.saved.id };
    },
    [persistImmediate],
  );

  const deletePreset = useCallback(
    (presetId: string) => {
      setStore((prev) => {
        const nextStore: StoredSettingsPayload = {
          ...prev,
          presets: deleteUserPreset(prev.presets, presetId),
        };
        persistImmediate(nextStore);
        return nextStore;
      });
    },
    [persistImmediate],
  );

  const activePresetId = resolveActivePresetId(store.lastUsed, store.presets);

  return {
    settings: store.lastUsed,
    userPresets: store.presets,
    activePresetId,
    isLoaded,
    updateSettings,
    saveDefaultSettings,
    selectPreset,
    saveCurrentAsPreset,
    deletePreset,
  };
}
