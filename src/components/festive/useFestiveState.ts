"use client";

import { useEffect, useState } from "react";
import {
  FESTIVE_CHANGE_EVENT,
  FESTIVE_STORAGE_KEY,
  ICE_BOARD_STORAGE_KEY,
  isWinterSeason,
  readFestivePreference,
  readIceBoardPreference,
} from "@/lib/festive";

export interface WinterState {
  /** True only after client mount so SSR output stays hydration-safe. */
  isMounted: boolean;
  /** True when the viewer's local clock is Dec 1 .. Jan 7. */
  isSeason: boolean;
  /** User's Winter theme preference (defaults to true in season). */
  isEnabled: boolean;
  /** True when winter material surfaces (nav, dialogs, one hero card) should render. */
  isActive: boolean;
  /** User's independent Ice board preference (defaults to true in season). */
  isIceBoardEnabled: boolean;
  /** True when the winter ice board palette should apply. */
  isIceBoardActive: boolean;
  prefersReducedMotion: boolean;
}

const SERVER_SNAPSHOT: WinterState = {
  isMounted: false,
  isSeason: false,
  isEnabled: false,
  isActive: false,
  isIceBoardEnabled: false,
  isIceBoardActive: false,
  prefersReducedMotion: false,
};

/**
 * Hydration-safe client state for the Dec 1 .. Jan 7 winter theme and Ice board toggle.
 * Always returns inactive values on the server and resolves after mount.
 */
export function useFestiveState(): WinterState {
  const [state, setState] = useState<WinterState>(SERVER_SNAPSHOT);

  useEffect(() => {
    const media =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    const refresh = () => {
      const season = isWinterSeason(new Date());
      const winterEnabled = readFestivePreference();
      const iceBoardEnabled = readIceBoardPreference();
      const reduced = Boolean(media?.matches);

      setState({
        isMounted: true,
        isSeason: season,
        isEnabled: winterEnabled,
        isActive: season && winterEnabled,
        isIceBoardEnabled: iceBoardEnabled,
        isIceBoardActive: season && iceBoardEnabled,
        prefersReducedMotion: reduced,
      });
    };

    refresh();

    const onStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === FESTIVE_STORAGE_KEY ||
        e.key === ICE_BOARD_STORAGE_KEY
      ) {
        refresh();
      }
    };

    window.addEventListener(FESTIVE_CHANGE_EVENT, refresh);
    window.addEventListener("storage", onStorage);
    media?.addEventListener?.("change", refresh);

    return () => {
      window.removeEventListener(FESTIVE_CHANGE_EVENT, refresh);
      window.removeEventListener("storage", onStorage);
      media?.removeEventListener?.("change", refresh);
    };
  }, []);

  return state;
}
