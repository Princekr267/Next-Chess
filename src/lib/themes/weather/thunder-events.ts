import type { ThunderPlan } from "./thunder";

/** Window events and the saved preference that tie thunder, audio and games together. */

export const WEATHER_THUNDER_EVENT = "weather:thunder";
/** A check, checkmate or game result just happened. */
export const GAME_MOMENT_EVENT = "next-chess:game-moment";
export const THUNDER_STORAGE_KEY = "next_chess_thunder_v1";
const THUNDER_PREF_EVENT = "next-chess:thunder-pref";

export interface WeatherThunderDetail {
  soundDelayMs: number;
  /** Light curve of a visible strike; absent on game pages and low-power devices. */
  bolt?: ThunderPlan;
}

export function publishThunder(detail: WeatherThunderDetail): void {
  window.dispatchEvent(new CustomEvent<WeatherThunderDetail>(WEATHER_THUNDER_EVENT, { detail }));
}

export function publishGameMoment(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(GAME_MOMENT_EVENT));
}

export function isCriticalMove(
  move: { san?: string } | null | undefined,
  game:
    | {
        inCheck?: () => boolean;
        isCheckmate?: () => boolean;
        isStalemate?: () => boolean;
        isDraw?: () => boolean;
      }
    | null
    | undefined,
): boolean {
  if (!move) return false;
  return Boolean(
    /[+#]/.test(move.san ?? "") ||
      game?.inCheck?.() ||
      game?.isCheckmate?.() ||
      game?.isStalemate?.() ||
      game?.isDraw?.(),
  );
}

/** On unless the user turned it off. */
export function readThunderPref(): boolean {
  try {
    return window.localStorage.getItem(THUNDER_STORAGE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function writeThunderPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(THUNDER_STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Private browsing: the choice lasts until reload at most.
  }
  window.dispatchEvent(new CustomEvent(THUNDER_PREF_EVENT));
}

export function subscribeThunderPref(onChange: () => void): () => void {
  window.addEventListener(THUNDER_PREF_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(THUNDER_PREF_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
