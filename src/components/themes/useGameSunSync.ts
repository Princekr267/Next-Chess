"use client";

import { useEffect } from "react";
import {
  applySunCssVars,
  readSunPreferences,
  SUN_CHANGE_EVENT,
  sunPhaseFromPlies,
  sunState,
} from "@/lib/themes/sun";
import { useThemeOptional } from "./ThemeProvider";

/**
 * Updates Summer sun variables once per move AFTER board render when the user
 * enables "Sun follows the game" (zero board/drag hot-path coupling).
 */
export function useGameSunSync(plies: number, isGameOver: boolean): void {
  const theme = useThemeOptional();
  const isSummer = Boolean(theme?.isMounted && theme.themeId === "summer");

  useEffect(() => {
    if (!isSummer || typeof document === "undefined") return;
    const sync = () => {
      const prefs = readSunPreferences();
      const root = document.documentElement;
      if (!prefs.gameFollows) {
        delete root.dataset.summerGame;
        return;
      }
      root.dataset.summerGame = "1";
      const phase = sunPhaseFromPlies(plies, isGameOver);
      applySunCssVars(sunState(phase), { throttleMs: 1000 });
    };

    sync();
    window.addEventListener(SUN_CHANGE_EVENT, sync);
    return () => {
      window.removeEventListener(SUN_CHANGE_EVENT, sync);
      delete document.documentElement.dataset.summerGame;
    };
  }, [isSummer, plies, isGameOver]);
}
