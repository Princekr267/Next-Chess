"use client";

import { useEffect, useState } from "react";
import {
  FESTIVE_CHANGE_EVENT,
  FESTIVE_STORAGE_KEY,
  isWinterSeason,
  readFestivePreference,
} from "@/lib/festive";
import {
  readThemePreferences,
  resolveTheme,
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
} from "@/lib/themes/registry";

export interface WinterState {
  /** True only after client mount so SSR output stays hydration-safe. */
  isMounted: boolean;
  /** True when the viewer's local clock is Dec 1 .. Jan 7. */
  isSeason: boolean;
  /** User's Winter theme preference (defaults to true in season). */
  isEnabled: boolean;
  /** True when winter theme (chrome, frost, snow caps, and ice board) should apply. */
  isActive: boolean;
  prefersReducedMotion: boolean;
}

const SERVER_SNAPSHOT: WinterState = {
  isMounted: false,
  isSeason: false,
  isEnabled: false,
  isActive: false,
  prefersReducedMotion: false,
};

/**
 * Hydration-safe client state for the Dec 1 .. Jan 7 winter / Frost theme.
 * Syncs across both the legacy winter toggle and the THEMES-v2 Theme Picker.
 */
export function useFestiveState(): WinterState {
  const [state, setState] = useState<WinterState>(SERVER_SNAPSHOT);

  useEffect(() => {
    const media =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    const refresh = () => {
      const now = new Date();
      const season = isWinterSeason(now);
      const prefs = readThemePreferences();
      const activeTheme = resolveTheme(prefs, now);
      const isFrost = activeTheme === "frost";
      const winterEnabled =
        prefs.mode === "off"
          ? false
          : prefs.mode === "manual"
            ? isFrost
            : readFestivePreference();
      const reduced = Boolean(media?.matches);

      setState({
        isMounted: true,
        isSeason: season,
        isEnabled: winterEnabled,
        isActive: isFrost,
        prefersReducedMotion: reduced,
      });
    };

    refresh();

    const onStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === FESTIVE_STORAGE_KEY ||
        e.key === THEME_STORAGE_KEY
      ) {
        refresh();
      }
    };

    window.addEventListener(FESTIVE_CHANGE_EVENT, refresh);
    window.addEventListener(THEME_CHANGE_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    media?.addEventListener?.("change", refresh);

    return () => {
      window.removeEventListener(FESTIVE_CHANGE_EVENT, refresh);
      window.removeEventListener(THEME_CHANGE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
      media?.removeEventListener?.("change", refresh);
    };
  }, []);

  return state;
}
