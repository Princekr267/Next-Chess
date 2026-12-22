import {
  BUILTIN_PRESETS,
  type BuiltinPresetId,
  type GameSettings,
} from "./game-settings";
import { DIFFICULTY_CONFIGS, type DifficultyId } from "./engine/difficulty";

export type ModeArtKind = "clock" | "board" | "letter" | "emblem";

export interface ModeOptionSummary {
  kind: "bot" | "local" | "online" | "none";
}

export interface PlayModeDef {
  id: string;
  hash: string;
  title: string;
  shortLine: string;
  description: string;
  href: string;
  preloadMode: "bot" | "local" | "friend";
  requiresAuth: boolean;
  art: ModeArtKind;
  ctaLabel: string;
  options: ModeOptionSummary;
}

export type PlayableBotDifficulty = Exclude<DifficultyId, "full">;

export const PLAYABLE_BOT_DIFFICULTIES: readonly PlayableBotDifficulty[] = [
  "beginner",
  "easy",
  "medium",
  "hard",
  "expert",
] as const;

export const LAST_USED_MODE_KEY = "next_chess_last_mode_v1";

/**
 * Single source of truth for `/modes`.
 * Adding a fourth mode later requires only appending one entry here.
 */
export const PLAY_MODES: readonly PlayModeDef[] = [
  {
    id: "bot",
    hash: "bot",
    title: "vs Base Bot",
    shortLine: "Local Stockfish AI",
    description:
      "Play against the in-browser Stockfish engine across calibrated strength tiers with no sign-up required.",
    href: "/play?mode=bot",
    preloadMode: "bot",
    requiresAuth: false,
    art: "clock",
    ctaLabel: "Start Bot Match",
    options: { kind: "bot" },
  },
  {
    id: "local",
    hash: "local",
    title: "Local Board",
    shortLine: "Pass & play",
    description:
      "Two players share one screen with optional 180-degree top-strip rotation for face-to-face table play.",
    href: "/play?mode=local",
    preloadMode: "local",
    requiresAuth: false,
    art: "board",
    ctaLabel: "Start Local Match",
    options: { kind: "local" },
  },
  {
    id: "online",
    hash: "online",
    title: "vs Friend",
    shortLine: "Private room code",
    description:
      "Create a private room with real clocks and move sync, or join a friend directly with a 6-character code.",
    href: "/play?mode=friend",
    preloadMode: "friend",
    requiresAuth: true,
    art: "letter",
    ctaLabel: "Open Room Lobby",
    options: { kind: "online" },
  },
] as const;

export interface ModeDraftSelections {
  difficulty: PlayableBotDifficulty;
  playerColor: "white" | "black";
  presetId: BuiltinPresetId;
  faceToFace: boolean;
  onlineTab: "create" | "join";
  onlineTimeSec: number;
  onlineIncSec: number;
  onlineColor: "white" | "black" | "random";
  joinCode: string;
}

export const DEFAULT_MODE_SELECTIONS: ModeDraftSelections = {
  difficulty: "medium",
  playerColor: "white",
  presetId: "standard",
  faceToFace: false,
  onlineTab: "create",
  onlineTimeSec: 300,
  onlineIncSec: 0,
  onlineColor: "white",
  joinCode: "",
};

/** Returns a concise human label for a real `DIFFICULTY_CONFIGS` entry. */
export function formatDifficultyMeta(id: PlayableBotDifficulty): string {
  const cfg = DIFFICULTY_CONFIGS[id];
  if (cfg.limitStrength && cfg.uciElo !== undefined) {
    return `${cfg.uciElo} Elo`;
  }
  const depthText = cfg.searchLimit.type === "depth" ? ` · d${cfg.searchLimit.depth}` : "";
  return `Skill ${cfg.skillLevel}${depthText}`;
}

export function getPresetSettings(
  presetId: BuiltinPresetId,
  faceToFace: boolean,
): GameSettings {
  const preset = BUILTIN_PRESETS.find((p) => p.id === presetId) ?? BUILTIN_PRESETS[1];
  return {
    ...preset.settings,
    hints: { ...preset.settings.hints },
    undo: { ...preset.settings.undo },
    faceToFace,
  };
}

/**
 * Resolves the initially selected mode:
 * 1. Matching URL hash (`#bot`, `#local`, `#online`, ...)
 * 2. Valid last-used mode id from storage
 * 3. `"bot"` if present, else first mode in the config array
 */
export function resolveInitialModeId(
  modes: readonly PlayModeDef[],
  rawHash: string | null | undefined,
  storedId: string | null | undefined,
): string {
  if (modes.length === 0) return "";
  const cleanHash = (rawHash ?? "").replace(/^#/, "").trim().toLowerCase();
  if (cleanHash) {
    const hashMatch = modes.find(
      (m) => m.hash.toLowerCase() === cleanHash || m.id.toLowerCase() === cleanHash,
    );
    if (hashMatch) return hashMatch.id;
  }
  if (storedId) {
    const storedMatch = modes.find((m) => m.id === storedId);
    if (storedMatch) return storedMatch.id;
  }
  const botMatch = modes.find((m) => m.id === "bot");
  return botMatch ? botMatch.id : modes[0].id;
}

export function readLastUsedMode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LAST_USED_MODE_KEY);
  } catch {
    return null;
  }
}

export function writeLastUsedMode(id: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LAST_USED_MODE_KEY, id);
  } catch {
    // Storage unavailable or full
  }
}

/**
 * Pure roving-tabindex navigation helper supporting horizontal & vertical arrows,
 * Home, and End across any mode list length (3, 4, ...).
 */
export function nextModeIndex(
  currentIndex: number,
  key: string,
  count: number,
): number | null {
  if (count <= 0) return null;
  const safeIdx = Math.max(0, Math.min(count - 1, currentIndex));
  if (key === "ArrowDown" || key === "ArrowRight") {
    return (safeIdx + 1) % count;
  }
  if (key === "ArrowUp" || key === "ArrowLeft") {
    return (safeIdx - 1 + count) % count;
  }
  if (key === "Home") {
    return 0;
  }
  if (key === "End") {
    return count - 1;
  }
  return null;
}

/** Builds a clean deep-link URL preserving the user's selected mode options. */
export function buildModeStartHref(
  mode: PlayModeDef,
  selections: ModeDraftSelections,
): string {
  if (mode.options.kind === "bot") {
    const params = new URLSearchParams({
      mode: "bot",
      difficulty: selections.difficulty,
      color: selections.playerColor,
      preset: selections.presetId,
    });
    return `/play?${params.toString()}`;
  }

  if (mode.options.kind === "local") {
    const params = new URLSearchParams({
      mode: "local",
      color: selections.playerColor,
      preset: selections.presetId,
    });
    if (selections.faceToFace) {
      params.set("faceToFace", "1");
    }
    return `/play?${params.toString()}`;
  }

  if (mode.options.kind === "online") {
    const cleanCode = selections.joinCode.trim().toUpperCase();
    if (selections.onlineTab === "join" && cleanCode.length === 6) {
      return `/play?mode=friend&room=${encodeURIComponent(cleanCode)}`;
    }
    const params = new URLSearchParams({
      mode: "friend",
      tab: selections.onlineTab,
      tc: String(selections.onlineTimeSec),
      inc: String(selections.onlineIncSec),
      color: selections.onlineColor,
    });
    return `/play?${params.toString()}`;
  }

  return mode.href;
}
