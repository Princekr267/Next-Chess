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
import { flushSync } from "react-dom";
import dynamic from "next/dynamic";
import { FESTIVE_CHANGE_EVENT, FESTIVE_STORAGE_KEY } from "@/lib/festive";
import { mountThemeFx } from "@/lib/themes/fx";
import {
  THEME_SWITCHING_ATTR,
  THEME_SWITCH_DURATION_MS,
} from "@/lib/themes/init-script";
import {
  formatAutoThemeLabel,
  readThemePreferences,
  resolveTheme,
  THEME_CHANGE_EVENT,
  THEME_STORAGE_KEY,
  writeThemePreferences,
} from "@/lib/themes/registry";
import { canRevealTheme, revealTheme } from "@/lib/themes/theme-reveal";
import type { ThemeId, ThemePreferences } from "@/lib/themes/types";
import { isMotionAllowed } from "@/lib/motion";
import type { WeatherKind } from "@/lib/themes/weather/weather-core";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { ThemePickerModal } from "./ThemePickerModal";

const VerdantBackdrop = dynamic(() => import("./verdant/VerdantBackdrop"), { ssr: false });
const HearthBackdrop = dynamic(() => import("./hearth/HearthBackdrop"), { ssr: false });
const FrostFog = dynamic(() => import("./frost/FrostFog"), { ssr: false });
const WeatherLayer = dynamic(() => import("./weather/WeatherLayer"), { ssr: false });

/** Themes whose weather falls across every page and lands on the footer. */
const THEME_WEATHER: Partial<Record<ThemeId, WeatherKind>> = {
  frost: "snow",
  monsoon: "rain",
};

export type ThemeSelectionValue = "auto" | ThemeId;

export interface ThemeContextValue {
  isMounted: boolean;
  themeId: ThemeId;
  preferences: ThemePreferences;
  selectionValue: ThemeSelectionValue;
  autoThemeId: ThemeId;
  autoLabel: string;
  reduceEffects: boolean;
  isPickerOpen: boolean;
  openThemePicker: () => void;
  closeThemePicker: () => void;
  selectThemeChoice: (choice: ThemeSelectionValue) => void;
  setReduceEffects: (enabled: boolean) => void;
}

const SERVER_PREFS: ThemePreferences = { mode: "auto", reduceEffects: false };

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useThemeOptional(): ThemeContextValue | null {
  return useContext(ThemeContext);
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      isMounted: false,
      themeId: "classic",
      preferences: SERVER_PREFS,
      selectionValue: "auto",
      autoThemeId: "classic",
      autoLabel: "Auto: Classic",
      reduceEffects: false,
      isPickerOpen: false,
      openThemePicker: () => {},
      closeThemePicker: () => {},
      selectThemeChoice: () => {},
      setReduceEffects: () => {},
    };
  }
  return ctx;
}

function toSelectionValue(
  prefs: ThemePreferences,
  resolved: ThemeId,
): ThemeSelectionValue {
  if (prefs.mode === "auto") return "auto";
  if (prefs.mode === "off") return "classic";
  return resolved;
}

/**
 * Root client coordinator for THEMES-v2:
 * - Reads persisted preferences safely after mount (never breaking SSR hydration)
 * - Mounts active theme FX (`[data-theme]`, `<meta name="theme-color">`, lazy CSS)
 * - Runs a <= 250 ms CSS token crossfade on interactive theme switch unless reduced motion is on
 * - Hosts the global Theme Picker dialog accessible from both Footer and in-game More menus
 */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const { reduceMotion } = useReduceMotionPreference();
  const [isMounted, setIsMounted] = useState(false);
  const [preferences, setPreferences] = useState<ThemePreferences>(SERVER_PREFS);
  const [nowMs, setNowMs] = useState<number>(0);
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const switchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const syncFromStorage = useCallback(() => {
    setPreferences(readThemePreferences());
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    queueMicrotask(() => {
      syncFromStorage();
      setIsMounted(true);
    });

    const onStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === THEME_STORAGE_KEY ||
        e.key === FESTIVE_STORAGE_KEY
      ) {
        syncFromStorage();
      }
    };

    window.addEventListener(THEME_CHANGE_EVENT, syncFromStorage);
    window.addEventListener(FESTIVE_CHANGE_EVENT, syncFromStorage);
    window.addEventListener("storage", onStorage);

    return () => {
      window.removeEventListener(THEME_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener(FESTIVE_CHANGE_EVENT, syncFromStorage);
      window.removeEventListener("storage", onStorage);
    };
  }, [syncFromStorage]);

  useEffect(() => {
    return () => {
      if (switchTimerRef.current !== null) {
        clearTimeout(switchTimerRef.current);
        switchTimerRef.current = null;
      }
      if (typeof document !== "undefined") {
        delete document.documentElement.dataset[THEME_SWITCHING_ATTR];
      }
    };
  }, []);

  const triggerThemeCrossfade = useCallback(() => {
    if (typeof document === "undefined") return;
    const osReduced =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion || osReduced) {
      delete document.documentElement.dataset[THEME_SWITCHING_ATTR];
      return;
    }

    if (switchTimerRef.current !== null) {
      clearTimeout(switchTimerRef.current);
    }
    document.documentElement.dataset[THEME_SWITCHING_ATTR] = "true";
    switchTimerRef.current = setTimeout(() => {
      switchTimerRef.current = null;
      if (typeof document !== "undefined") {
        delete document.documentElement.dataset[THEME_SWITCHING_ATTR];
      }
    }, THEME_SWITCH_DURATION_MS);
  }, [reduceMotion]);

  const nowDate = useMemo(
    () => (isMounted ? new Date(nowMs) : new Date(2026, 6, 1)),
    [isMounted, nowMs],
  );

  const themeId = useMemo(
    () => (isMounted ? resolveTheme(preferences, nowDate) : "classic"),
    [isMounted, preferences, nowDate],
  );

  const autoThemeId = useMemo(
    () => (isMounted ? resolveTheme({ mode: "auto" }, nowDate) : "classic"),
    [isMounted, nowDate],
  );

  const autoLabel = useMemo(
    () => (isMounted ? formatAutoThemeLabel(nowDate) : "Auto: Classic"),
    [isMounted, nowDate],
  );

  const reduceEffects = Boolean(preferences.reduceEffects);
  const selectionValue = toSelectionValue(preferences, themeId);

  // Mount `[data-theme]`, `<meta name="theme-color">`, `[data-reduce-effects]`, and lazy theme CSS
  useEffect(() => {
    if (!isMounted) return;
    return mountThemeFx(themeId, { reduceEffects });
  }, [isMounted, themeId, reduceEffects]);

  const openThemePicker = useCallback(() => {
    setIsPickerOpen(true);
  }, []);

  const closeThemePicker = useCallback(() => {
    setIsPickerOpen(false);
  }, []);

  const selectThemeChoice = useCallback(
    (choice: ThemeSelectionValue) => {
      const nextPrefs: ThemePreferences =
        choice === "auto"
          ? { mode: "auto", reduceEffects: Boolean(preferences.reduceEffects) }
          : {
              mode: "manual",
              themeId: choice,
              reduceEffects: Boolean(preferences.reduceEffects),
            };
      const apply = () => {
        setNowMs(Date.now());
        setPreferences(nextPrefs);
        writeThemePreferences(nextPrefs);
      };
      const nextThemeId = resolveTheme(nextPrefs, new Date());
      if (nextThemeId !== themeId && canRevealTheme() && isMotionAllowed()) {
        void revealTheme(nextThemeId, () => flushSync(apply));
        return;
      }
      triggerThemeCrossfade();
      apply();
    },
    [preferences.reduceEffects, themeId, triggerThemeCrossfade],
  );

  const setReduceEffects = useCallback(
    (enabled: boolean) => {
      const nextPrefs: ThemePreferences = {
        ...preferences,
        reduceEffects: enabled,
      };
      setPreferences(nextPrefs);
      writeThemePreferences(nextPrefs);
    },
    [preferences],
  );

  const contextValue = useMemo<ThemeContextValue>(
    () => ({
      isMounted,
      themeId,
      preferences,
      selectionValue,
      autoThemeId,
      autoLabel,
      reduceEffects,
      isPickerOpen,
      openThemePicker,
      closeThemePicker,
      selectThemeChoice,
      setReduceEffects,
    }),
    [
      isMounted,
      themeId,
      preferences,
      selectionValue,
      autoThemeId,
      autoLabel,
      reduceEffects,
      isPickerOpen,
      openThemePicker,
      closeThemePicker,
      selectThemeChoice,
      setReduceEffects,
    ],
  );

  const weatherKind = isMounted ? THEME_WEATHER[themeId] : undefined;

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
      {isMounted && themeId === "classic" && <HearthBackdrop />}
      {isMounted && themeId === "monsoon" && <VerdantBackdrop reduceEffects={reduceEffects} />}
      {isMounted && themeId === "frost" && <FrostFog reduceEffects={reduceEffects} />}
      {weatherKind && (
        <WeatherLayer key={weatherKind} kind={weatherKind} reduceEffects={reduceEffects} />
      )}
      <ThemePickerModal isOpen={isPickerOpen} onClose={closeThemePicker} />
    </ThemeContext.Provider>
  );
}
