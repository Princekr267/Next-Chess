import type { ThunderPlan } from "./thunder";

/** Window events and the saved preference that tie thunder, audio and games together. */

export const WEATHER_THUNDER_EVENT = "weather:thunder";
/** A check, checkmate or game result just happened. */
export const GAME_MOMENT_EVENT = "next-chess:game-moment";
export const THUNDER_STORAGE_KEY = "next_chess_thunder_v1";
/** Gap between the light and the sound, from the nearest strike to the farthest. */
export const THUNDER_DELAY_MS = [300, 2000] as const;
const BOARD_SELECTOR = "[data-square]";
const THUNDER_PREF_EVENT = "next-chess:thunder-pref";

export interface WeatherThunderDetail {
  soundDelayMs: number;
  /** A visible strike: its light curve, and where it comes down (0..1 across the screen). */
  bolt?: { plan: ThunderPlan; x: number };
}

/** 1 for a strike overhead, 0 for one on the horizon: nearer thunder is heard sooner. */
export function strikeNearness(soundDelayMs: number): number {
  const [near, far] = THUNDER_DELAY_MS;
  return Math.min(1, Math.max(0, (far - soundDelayMs) / (far - near)));
}

/** While a board is on the page, thunder stays a soft light with no bolt. */
export function isBoardOnPage(): boolean {
  return document.querySelector(BOARD_SELECTOR) !== null;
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
