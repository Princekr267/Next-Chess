export const FESTIVE_STORAGE_KEY = "next_chess_festive_enabled_v1";
export const ICE_BOARD_STORAGE_KEY = "next_chess_ice_board_v1";
export const FESTIVE_CHANGE_EVENT = "next-chess:festive-change";

/**
 * Returns true during the winter season: Dec 1 through Jan 7 (inclusive)
 * in the viewer's local time. Switches off automatically on Jan 8.
 */
export function isWinterSeason(now: Date = new Date()): boolean {
  const month = now.getMonth(); // 0 = Jan, 11 = Dec
  const day = now.getDate();
  if (month === 11) return day >= 1 && day <= 31;
  if (month === 0) return day >= 1 && day <= 7;
  return false;
}

/** Backwards-compatible alias while seasonal helpers share this module. */
export const isFestiveSeason = isWinterSeason;

function readStoredBoolean(key: string): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(key) !== "false";
  } catch {
    return true;
  }
}

function writeStoredBoolean(key: string, enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, enabled ? "true" : "false");
  } catch {
    // Ignore storage quota or private-mode access errors.
  }
  window.dispatchEvent(new CustomEvent(FESTIVE_CHANGE_EVENT));
}

/**
 * Reads user winter theme opt-out preference safely from localStorage.
 * Defaults to enabled (true) during the winter season unless explicitly set to "false".
 */
export function readFestivePreference(): boolean {
  return readStoredBoolean(FESTIVE_STORAGE_KEY);
}

/**
 * Persists the user's "Winter theme: On/Off" choice safely and notifies listeners.
 */
export function writeFestivePreference(enabled: boolean): void {
  writeStoredBoolean(FESTIVE_STORAGE_KEY, enabled);
}

/**
 * Reads user "Ice board: On/Off" preference safely from localStorage.
 * Separate from "Winter theme" so a player can keep a classic wood board in season,
 * or enjoy the ice board with chrome winter effects off. Defaults to true in season.
 */
export function readIceBoardPreference(): boolean {
  return readStoredBoolean(ICE_BOARD_STORAGE_KEY);
}

/**
 * Persists the user's "Ice board: On/Off" choice safely and notifies listeners.
 */
export function writeIceBoardPreference(enabled: boolean): void {
  writeStoredBoolean(ICE_BOARD_STORAGE_KEY, enabled);
}
