import { FESTIVE_STORAGE_KEY } from "@/lib/festive";
import { THEME_SOUND_BRIEFS } from "./sound-briefs";
import { THEME_VOICES } from "./voice";
import type {
  ThemeDateWindow,
  ThemeDefinition,
  ThemeId,
  ThemePreferences,
} from "./types";

export const THEME_STORAGE_KEY = "next_chess_theme_prefs_v1";
export const THEME_CHANGE_EVENT = "next-chess:theme-change";

/** Migrates legacy theme IDs (e.g. "evergreen" -> "monsoon") safely. */
export function normalizeThemeId(raw: unknown): ThemeId | undefined {
  if (raw === "evergreen") return "monsoon";
  if (raw === "classic" || raw === "frost" || raw === "summer" || raw === "monsoon") {
    return raw;
  }
  return undefined;
}

export const THEME_REGISTRY: Record<ThemeId, ThemeDefinition> = {
  classic: {
    id: "classic",
    name: "Hearth",
    blurb: "Warm lamp study, carved wood, and amber clay.",
    category: "standalone",
    status: "live",
    themeColor: "#43341e",
    window: null,
    fx: ["classic-meta"],
    soundPack: "classic",
    soundBrief: THEME_SOUND_BRIEFS.classic,
    audio: { packId: "classic", label: "Warm Wood & Felt Piano" },
    voice: THEME_VOICES.classic,
    motion: {
      character: "soft-and-warm",
      ease: "cubic-bezier(0.22, 1, 0.36, 1)",
      durationScale: 1,
      arriveDurationMs: 260,
      startDurationMs: 220,
      checkDurationMs: 420,
      resultDurationMs: 260,
    },
    palette: {
      bg: "#43341e",
      inkLight: "#fdf3e3",
      darkSurface: "#50402a",
      lightSurface: "#fdf8f0",
      inkDark: "#2e2010",
      accent: "#c97d10",
      boardLight: "#e8dcc8",
      boardDark: "#4a3828",
      pieceWhite: "#fdf8f0",
      pieceBlack: "#2a1b0f",
      highlightLastMove: "#f59e0b",
      highlightCheck: "#dc2626",
      highlightLegalDot: "#1f150c",
      highlightSelected: "#2563eb",
    },
  },
  frost: {
    id: "frost",
    name: "Frost",
    blurb: "Warm room seen through frosted winter glass.",
    category: "season",
    status: "live",
    themeColor: "#1e2b36",
    window: { startMonth: 12, startDay: 1, endMonth: 2, endDay: 29 },
    fx: ["frost-meta", "frost-specks"],
    soundPack: "frost",
    soundBrief: THEME_SOUND_BRIEFS.frost,
    audio: { packId: "frost", label: "Snowfall & Holiday Celesta" },
    voice: THEME_VOICES.frost,
    motion: {
      character: "crisp-then-settled",
      ease: "cubic-bezier(0.16, 1, 0.3, 1)",
      durationScale: 0.92,
      arriveDurationMs: 480,
      startDurationMs: 420,
      checkDurationMs: 1100,
      resultDurationMs: 420,
    },
    palette: {
      bg: "#1e2b36",
      inkLight: "#f2f7fa",
      darkSurface: "#293945",
      lightSurface: "#f4f8fb",
      inkDark: "#15222c",
      accent: "#4c829e",
      boardLight: "#b8cdd9",
      boardDark: "#2b4657",
      pieceWhite: "#f8fbfd",
      pieceBlack: "#13202a",
      highlightLastMove: "#e09f3e",
      highlightCheck: "#d63b47",
      highlightLegalDot: "#13202a",
      highlightSelected: "#2e7ca8",
    },
  },
  summer: {
    id: "summer",
    name: "Solstice",
    blurb: "Coastal sand, glazed ceramic, and a sunlit 3D island chessboard.",
    category: "season",
    status: "live",
    themeColor: "#a6e3d9",
    window: { startMonth: 4, startDay: 1, endMonth: 6, endDay: 30 },
    fx: ["summer-meta", "summer-clay"],
    soundPack: "summer",
    soundBrief: THEME_SOUND_BRIEFS.summer,
    audio: { packId: "summer", label: "Coastal Breeze & Nylon Pluck" },
    voice: THEME_VOICES.summer,
    motion: {
      character: "snappy-and-clear",
      ease: "cubic-bezier(0.2, 0.9, 0.3, 1)",
      durationScale: 0.88,
      arriveDurationMs: 280,
      startDurationMs: 240,
      checkDurationMs: 520,
      resultDurationMs: 320,
    },
    palette: {
      bg: "#FFFCF5",
      inkLight: "#FFFCF5",
      darkSurface: "#0f4c5c",
      lightSurface: "#FFFCF5",
      inkDark: "#0f3b47",
      accent: "#ff6f5e",
      boardLight: "#F2DFB8",
      boardDark: "#1A8B95",
      pieceWhite: "#FFFCF5",
      pieceBlack: "#082430",
      highlightLastMove: "#5CCFD0",
      highlightCheck: "#ff6f5e",
      highlightLegalDot: "#0f3b47",
      highlightSelected: "#6D28D9",
    },
  },
  monsoon: {
    id: "monsoon",
    name: "Verdant",
    blurb: "Rain-washed leaves at dusk, one warm paper lantern, and wet stone.",
    category: "season",
    status: "live",
    themeColor: "#122119",
    window: { startMonth: 7, startDay: 1, endMonth: 9, endDay: 30 },
    fx: ["monsoon-meta", "monsoon-rain"],
    soundPack: "monsoon",
    soundBrief: THEME_SOUND_BRIEFS.monsoon,
    audio: { packId: "monsoon", label: "Kalimba, Rain & Thunder" },
    voice: THEME_VOICES.monsoon,
    motion: {
      character: "weighted-and-damp",
      ease: "cubic-bezier(0.22, 1, 0.36, 1)",
      durationScale: 1,
      arriveDurationMs: 340,
      startDurationMs: 280,
      checkDurationMs: 560,
      resultDurationMs: 340,
    },
    palette: {
      bg: "#122119",
      inkLight: "#edf4ef",
      darkSurface: "#1b3125",
      lightSurface: "#f1f6f2",
      inkDark: "#0f2016",
      accent: "#c59b38",
      boardLight: "#dae4d8",
      boardDark: "#224d37",
      pieceWhite: "#f4f8f5",
      pieceBlack: "#0f2016",
      highlightLastMove: "#d99b26",
      highlightCheck: "#c53b45",
      highlightLegalDot: "#0f2016",
      highlightSelected: "#38bdf8",
    },
  },
};

export const THEME_LIST: readonly ThemeDefinition[] = Object.values(THEME_REGISTRY);

/**
 * Checks whether `now` (viewer local time) falls inside an inclusive month/day window,
 * including year-wrapping windows such as Dec 1 .. Feb 28/29.
 */
export function isDateInThemeWindow(
  window: ThemeDateWindow,
  now: Date = new Date(),
): boolean {
  const month = now.getMonth() + 1; // 1..12
  const day = now.getDate(); // 1..31
  const current = month * 100 + day;
  const start = window.startMonth * 100 + window.startDay;
  const end = window.endMonth * 100 + window.endDay;

  if (start <= end) {
    return current >= start && current <= end;
  }
  return current >= start || current <= end;
}

export function getThemeDefinition(id: ThemeId): ThemeDefinition {
  return THEME_REGISTRY[id] ?? THEME_REGISTRY.classic;
}

/**
 * Resolves the active live theme from preferences and viewer local date.
 * - "off" always yields "classic" (Hearth).
 * - "manual" migrates legacy "evergreen" -> "monsoon".
 * - "auto": Frost (Dec 1-Feb 29), Solstice (Apr 1-Jun 30), Verdant (Jul 1-Sep 30), else Hearth (March, October, November).
 */
export function resolveTheme(
  prefs: ThemePreferences = { mode: "auto" },
  now: Date = new Date(),
): ThemeId {
  if (prefs.mode === "off") return "classic";

  if (prefs.mode === "manual") {
    const normalized = prefs.themeId ? normalizeThemeId(prefs.themeId) : undefined;
    if (normalized) {
      const chosen = THEME_REGISTRY[normalized];
      if (chosen && chosen.status === "live") {
        return chosen.id;
      }
    }
    return "classic";
  }

  for (const theme of THEME_LIST) {
    if (theme.category !== "season") continue;
    if (theme.status !== "live" || !theme.window) continue;
    if (isDateInThemeWindow(theme.window, now)) {
      return theme.id;
    }
  }

  return "classic";
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatAutoThemeLabel(now: Date = new Date()): string {
  const autoId = resolveTheme({ mode: "auto" }, now);
  const def = getThemeDefinition(autoId);
  if (def.id === "classic" || !def.window) {
    return "Auto: Hearth";
  }
  const monthNum = now.getMonth() + 1;
  const endYear =
    def.window.startMonth > def.window.endMonth && monthNum >= def.window.startMonth
      ? now.getFullYear() + 1
      : now.getFullYear();
  const actualMonthDays = new Date(endYear, def.window.endMonth, 0).getDate();
  const displayEndDay = Math.min(def.window.endDay, actualMonthDays);
  const monthLabel = SHORT_MONTHS[def.window.endMonth - 1] ?? "";
  return `Auto: ${def.name} until ${monthLabel} ${displayEndDay}`;
}

export function readThemePreferences(): ThemePreferences {
  if (typeof window === "undefined") return { mode: "auto", reduceEffects: false };
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
      const mode =
        parsed.mode === "off" || parsed.mode === "manual" || parsed.mode === "auto"
          ? parsed.mode
          : "auto";
      const themeId = normalizeThemeId(parsed.themeId);
      return {
        mode,
        themeId,
        reduceEffects: Boolean(parsed.reduceEffects),
      };
    }
    if (window.localStorage.getItem(FESTIVE_STORAGE_KEY) === "false") {
      return { mode: "off", reduceEffects: false };
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }
  return { mode: "auto", reduceEffects: false };
}

export function writeThemePreferences(prefs: ThemePreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(prefs));
    const winterActiveAfterWrite = resolveTheme(prefs) === "frost";
    window.localStorage.setItem(
      FESTIVE_STORAGE_KEY,
      prefs.mode === "off" || (prefs.mode === "manual" && !winterActiveAfterWrite)
        ? "false"
        : "true",
    );
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
  window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT));
}
