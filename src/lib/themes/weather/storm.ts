/**
 * How hard it rains in Verdant. One level sets the rain, the wind in the leaves
 * and the thunder, so the whole garden always tells the same weather.
 */

export interface RainLook {
  /** Multiplies the number of drops, their fall speed and the wind. */
  density: number;
  fall: number;
  wind: number;
}

export interface StormThunder {
  /** Multiplies the gap between strikes. */
  gap: number;
  /** Below 1, strikes tend to be nearer: brighter, and heard sooner. */
  distance: number;
}

export interface StormLevel {
  id: string;
  label: string;
  note: string;
  rain: RainLook;
  /** `null` when rain this light brings no thunder. */
  thunder: StormThunder | null;
}

export const STORM_LEVELS: readonly StormLevel[] = [
  { id: "drizzle", label: "Drizzle", note: "A few slow drops. No thunder.", rain: { density: 0.3, fall: 0.72, wind: 0.4 }, thunder: null },
  { id: "light", label: "Light", note: "Soft rain. No thunder.", rain: { density: 0.62, fall: 0.86, wind: 0.7 }, thunder: null },
  { id: "steady", label: "Steady", note: "Evening rain with thunder far away.", rain: { density: 1, fall: 1, wind: 1 }, thunder: { gap: 1, distance: 1 } },
  { id: "heavy", label: "Heavy", note: "Thick rain, wind in the leaves, more thunder.", rain: { density: 1.7, fall: 1.16, wind: 1.45 }, thunder: { gap: 0.65, distance: 0.7 } },
  { id: "storm", label: "Storm", note: "A downpour. Thunder is close and often.", rain: { density: 2.4, fall: 1.32, wind: 2 }, thunder: { gap: 0.4, distance: 0.45 } },
];

export const DEFAULT_STORM = 2;
export const MAX_RAIN_DENSITY = Math.max(...STORM_LEVELS.map((level) => level.rain.density));
export const STORM_STORAGE_KEY = "next_chess_storm_v1";
const STORM_EVENT = "next-chess:storm";

/** Index into `STORM_LEVELS`. */
export function readStorm(): number {
  try {
    const at = STORM_LEVELS.findIndex((level) => level.id === window.localStorage.getItem(STORM_STORAGE_KEY));
    return at === -1 ? DEFAULT_STORM : at;
  } catch {
    return DEFAULT_STORM;
  }
}

export function writeStorm(index: number): void {
  const level = STORM_LEVELS[index];
  if (!level) return;
  try {
    window.localStorage.setItem(STORM_STORAGE_KEY, level.id);
  } catch {
    // Private browsing: the rain stays as it is.
  }
  window.dispatchEvent(new CustomEvent(STORM_EVENT));
}

export function subscribeStorm(onChange: () => void): () => void {
  window.addEventListener(STORM_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(STORM_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}
