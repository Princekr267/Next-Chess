export const FESTIVE_STORAGE_KEY = "next_chess_festive_enabled_v1";
export const FESTIVE_CHANGE_EVENT = "next-chess:festive-change";

/**
 * Returns true from Dec 1 through Jan 7 (inclusive) in the viewer's LOCAL time.
 */
export function isFestiveSeason(now: Date = new Date()): boolean {
  const month = now.getMonth(); // 0 = Jan, 11 = Dec
  const day = now.getDate();
  if (month === 11) return true;
  if (month === 0 && day >= 1 && day <= 7) return true;
  return false;
}

export interface NewYearCountdown {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/**
 * Returns `{ days, hours, minutes, seconds }` until local Jan 1 00:00:00,
 * ONLY during December. Returns `null` outside December.
 */
export function newYearCountdown(now: Date = new Date()): NewYearCountdown | null {
  if (now.getMonth() !== 11) return null;

  const target = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0);
  const diffMs = Math.max(0, target.getTime() - now.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);

  const days = Math.floor(totalSeconds / 86_400);
  const hours = Math.floor((totalSeconds % 86_400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return { days, hours, minutes, seconds };
}

export interface FestiveGreeting {
  kind: "christmas" | "countdown" | "new_year" | "season";
  label: string;
}

/**
 * Returns the seasonal greeting for the viewer's local date:
 * - Dec 24-26: "Merry Christmas"
 * - Dec 27-31: "New Year Countdown"
 * - Jan 1-7:   "Happy New Year <year>"
 * - Dec 1-23:  "Happy Holidays"
 * Returns `null` outside Dec 1 .. Jan 7.
 */
export function getFestiveGreeting(now: Date = new Date()): FestiveGreeting | null {
  if (!isFestiveSeason(now)) return null;

  const month = now.getMonth();
  const day = now.getDate();

  if (month === 11) {
    if (day >= 24 && day <= 26) {
      return { kind: "christmas", label: "Merry Christmas" };
    }
    if (day >= 27) {
      return { kind: "countdown", label: "New Year Countdown" };
    }
    return { kind: "season", label: "Happy Holidays" };
  }

  // Jan 1..7
  return { kind: "new_year", label: `Happy New Year ${now.getFullYear()}` };
}

export function readFestivePreference(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(FESTIVE_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

export function writeFestivePreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(FESTIVE_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
    // Ignore storage errors (incognito / quota)
  }
  window.dispatchEvent(new CustomEvent(FESTIVE_CHANGE_EVENT));
}
