import {
  PLAY_MODES,
  readLastUsedMode,
  type PlayModeDef,
} from "@/lib/modes";
import type { GameSettings } from "@/lib/game-settings";
import type { BotDifficultyId } from "@/components/chess/bot-helpers";

export { PLAY_MODES, type PlayModeDef };
export type PlayModeConfig = PlayModeDef;

export type HubModeId = "bot" | "local" | "online" | "puzzles";

export interface PlayHubStartPayload {
  mode: "bot" | "local";
  settings: GameSettings;
  difficulty: BotDifficultyId;
  playerColor: "white" | "black";
  playerOne: string;
  playerTwo: string;
}

/** Maps query param `?mode=` values (including legacy `friend`) to a valid hub mode ID. */
export function normalizeHubModeParam(
  raw: string | null | undefined,
  modes: readonly PlayModeConfig[] = PLAY_MODES,
): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === "friend") return "online";
  const match = modes.find((m) => m.id === cleaned || m.hash === cleaned);
  return match ? match.id : null;
}

/**
 * Precedence: URL `?mode=` > URL `#hash` > stored last-used mode > first mode (`bot`).
 */
export function resolveHubInitialMode(params: {
  modeParam?: string | null;
  hash?: string | null;
  storedId?: string | null;
  modes?: readonly PlayModeConfig[];
}): string {
  const modes = params.modes ?? PLAY_MODES;
  const fallback = modes[0]?.id ?? "bot";

  const fromQuery = normalizeHubModeParam(params.modeParam, modes);
  if (fromQuery) return fromQuery;

  const cleanHash = params.hash?.replace(/^#/, "").trim().toLowerCase();
  if (cleanHash) {
    const fromHash = normalizeHubModeParam(cleanHash, modes);
    if (fromHash) return fromHash;
  }

  const fromStored = normalizeHubModeParam(params.storedId, modes);
  if (fromStored) return fromStored;

  return fallback;
}

export function readHubInitialModeFromBrowser(
  modeParam?: string | null,
  modes: readonly PlayModeConfig[] = PLAY_MODES,
): string {
  if (typeof window === "undefined") {
    return resolveHubInitialMode({ modeParam, modes });
  }
  return resolveHubInitialMode({
    modeParam,
    hash: window.location.hash,
    storedId: readLastUsedMode(),
    modes,
  });
}

/** Returns 6 uppercase characters for letterpress room-code tile preview. */
export function toRoomCodeTiles(raw: string, fallback = "NX4C9K"): string[] {
  const clean = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const source = clean.length > 0 ? clean : fallback;
  return Array.from({ length: 6 }, (_, i) => source[i] ?? "·");
}
