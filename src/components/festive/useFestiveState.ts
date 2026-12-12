"use client";

import { useEffect, useState } from "react";
import {
  FESTIVE_CHANGE_EVENT,
  FESTIVE_STORAGE_KEY,
  isFestiveSeason,
  readFestivePreference,
} from "@/lib/festive";

export interface FestiveClientState {
  isMounted: boolean;
  isSeason: boolean;
  isEnabled: boolean;
}

/**
 * Hydration-safe seasonal state: returns `{ isMounted: false, isSeason: false, isEnabled: false }`
 * on the server and first client render, then evaluates local date + localStorage preference after mount.
 */
export function useFestiveState(): FestiveClientState {
  const [state, setState] = useState<FestiveClientState>({
    isMounted: false,
    isSeason: false,
    isEnabled: false,
  });

  useEffect(() => {
    const sync = () => {
      setState({
        isMounted: true,
        isSeason: isFestiveSeason(new Date()),
        isEnabled: readFestivePreference(),
      });
    };

    queueMicrotask(sync);

    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === FESTIVE_STORAGE_KEY) {
        sync();
      }
    };

    window.addEventListener(FESTIVE_CHANGE_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(FESTIVE_CHANGE_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  return state;
}
