export type AssistMode = "off" | "limited" | "unlimited";
export type HintRevealMode = "piece" | "move";

export interface AssistQuota {
  mode: AssistMode;
  /** Maximum uses allowed per game (1..20) when `mode === "limited"`. */
  limit: number;
}

export interface GameSettings {
  hints: AssistQuota;
  undo: AssistQuota;
  hintReveal: HintRevealMode;
  showLegalMoves: boolean;
  highlightLastMove: boolean;
  /** Bot mode only; ignored in Local pass-and-play. */
  showEngineEval: boolean;
  autoQueen: boolean;
  /** Local Focus mode only: rotates the top player strip 180° for table pass-and-play. */
  faceToFace?: boolean;
}

export type BuiltinPresetId = "learner" | "standard" | "expert";

export interface BuiltinPreset {
  id: BuiltinPresetId;
  label: string;
  description: string;
  settings: GameSettings;
}

export interface SavedPreset {
  id: string;
  name: string;
  settings: GameSettings;
}

export interface StoredSettingsPayload {
  version: number;
  lastUsed: GameSettings;
  presets: SavedPreset[];
}

export const SETTINGS_STORAGE_KEY = "next_chess_settings_v1";
export const SETTINGS_STORAGE_VERSION = 1;
export const ASSIST_LIMIT_MIN = 1;
export const ASSIST_LIMIT_MAX = 20;
export const MAX_USER_PRESETS = 5;
export const ONLINE_MAX_HINTS = 3;
export const ONLINE_MAX_UNDOS = 3;

export const BUILTIN_PRESETS: readonly BuiltinPreset[] = [
  {
    id: "learner",
    label: "Learner",
    description: "Unlimited hints & undo with all board helpers enabled",
    settings: {
      hints: { mode: "unlimited", limit: 3 },
      undo: { mode: "unlimited", limit: 3 },
      hintReveal: "move",
      showLegalMoves: true,
      highlightLastMove: true,
      showEngineEval: true,
      autoQueen: false,
    },
  },
  {
    id: "standard",
    label: "Standard",
    description: "3 hints & 3 undos with visual board assists",
    settings: {
      hints: { mode: "limited", limit: 3 },
      undo: { mode: "limited", limit: 3 },
      hintReveal: "move",
      showLegalMoves: true,
      highlightLastMove: true,
      showEngineEval: true,
      autoQueen: false,
    },
  },
  {
    id: "expert",
    label: "Expert",
    description: "Strict play — no hints, no undo, and no helpers",
    settings: {
      hints: { mode: "off", limit: 1 },
      undo: { mode: "off", limit: 1 },
      hintReveal: "piece",
      showLegalMoves: false,
      highlightLastMove: false,
      showEngineEval: false,
      autoQueen: false,
    },
  },
] as const;

/** Reads a stored built-in preset id; "expert" was called "master" before P15. */
export function normalizeBuiltinPresetId(raw: unknown): BuiltinPresetId | null {
  const id = raw === "master" ? "expert" : raw;
  return BUILTIN_PRESETS.find((preset) => preset.id === id)?.id ?? null;
}

export function cloneSettings(settings: GameSettings): GameSettings {
  return {
    hints: { ...settings.hints },
    undo: { ...settings.undo },
    hintReveal: settings.hintReveal,
    showLegalMoves: settings.showLegalMoves,
    highlightLastMove: settings.highlightLastMove,
    showEngineEval: settings.showEngineEval,
    autoQueen: settings.autoQueen,
    ...(typeof settings.faceToFace === "boolean" ? { faceToFace: settings.faceToFace } : {}),
  };
}

export const DEFAULT_GAME_SETTINGS: GameSettings = cloneSettings(BUILTIN_PRESETS[1].settings);

export function clampAssistLimit(value: unknown, fallback = 3): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(ASSIST_LIMIT_MIN, Math.min(ASSIST_LIMIT_MAX, Math.round(value)));
}

function isAssistMode(value: unknown): value is AssistMode {
  return value === "off" || value === "limited" || value === "unlimited";
}

function isHintRevealMode(value: unknown): value is HintRevealMode {
  return value === "piece" || value === "move";
}

function sanitizeAssistQuota(raw: unknown, fallback: AssistQuota): AssistQuota {
  if (!raw || typeof raw !== "object") {
    return { ...fallback };
  }
  const candidate = raw as Record<string, unknown>;
  return {
    mode: isAssistMode(candidate.mode) ? candidate.mode : fallback.mode,
    limit: clampAssistLimit(candidate.limit, fallback.limit),
  };
}

/**
 * Validate and clamp an untrusted settings object, dropping any unknown fields
 * and falling back field-by-field to `DEFAULT_GAME_SETTINGS`.
 */
export function sanitizeSettings(raw: unknown): GameSettings {
  if (typeof raw === "string") {
    const id = normalizeBuiltinPresetId(raw);
    const preset = BUILTIN_PRESETS.find((p) => p.id === id);
    return cloneSettings(preset?.settings ?? DEFAULT_GAME_SETTINGS);
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return cloneSettings(DEFAULT_GAME_SETTINGS);
  }
  const candidate = raw as Record<string, unknown>;
  const sanitized: GameSettings = {
    hints: sanitizeAssistQuota(candidate.hints, DEFAULT_GAME_SETTINGS.hints),
    undo: sanitizeAssistQuota(candidate.undo, DEFAULT_GAME_SETTINGS.undo),
    hintReveal: isHintRevealMode(candidate.hintReveal)
      ? candidate.hintReveal
      : DEFAULT_GAME_SETTINGS.hintReveal,
    showLegalMoves:
      typeof candidate.showLegalMoves === "boolean"
        ? candidate.showLegalMoves
        : DEFAULT_GAME_SETTINGS.showLegalMoves,
    highlightLastMove:
      typeof candidate.highlightLastMove === "boolean"
        ? candidate.highlightLastMove
        : DEFAULT_GAME_SETTINGS.highlightLastMove,
    showEngineEval:
      typeof candidate.showEngineEval === "boolean"
        ? candidate.showEngineEval
        : DEFAULT_GAME_SETTINGS.showEngineEval,
    autoQueen:
      typeof candidate.autoQueen === "boolean"
        ? candidate.autoQueen
        : DEFAULT_GAME_SETTINGS.autoQueen,
  };
  if (typeof candidate.faceToFace === "boolean") {
    sanitized.faceToFace = candidate.faceToFace;
  }
  return sanitized;
}

function sanitizePreset(raw: unknown): SavedPreset | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return null;
  }
  const item = raw as Record<string, unknown>;
  if (typeof item.id !== "string" || typeof item.name !== "string") {
    return null;
  }
  const rawId = item.id.trim();
  const id = normalizeBuiltinPresetId(rawId) ?? rawId;
  const name = item.name.trim().slice(0, 28);
  if (!id || !name) {
    return null;
  }
  return {
    id,
    name,
    settings: sanitizeSettings(item.settings),
  };
}

export function createDefaultStore(): StoredSettingsPayload {
  return {
    version: SETTINGS_STORAGE_VERSION,
    lastUsed: cloneSettings(DEFAULT_GAME_SETTINGS),
    presets: [],
  };
}

/** Parse and sanitize a raw JSON string from storage. */
export function parseStoredSettings(rawJson: string | null): StoredSettingsPayload {
  if (!rawJson) {
    return createDefaultStore();
  }
  try {
    const parsed: unknown = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return createDefaultStore();
    }
    const obj = parsed as Record<string, unknown>;
    if (obj.version !== SETTINGS_STORAGE_VERSION) {
      return createDefaultStore();
    }
    const rawPresets = Array.isArray(obj.presets) ? obj.presets : [];
    const seenIds = new Set<string>();
    const presets: SavedPreset[] = [];
    for (const entry of rawPresets) {
      const clean = sanitizePreset(entry);
      if (clean && !seenIds.has(clean.id)) {
        seenIds.add(clean.id);
        presets.push(clean);
        if (presets.length >= MAX_USER_PRESETS) break;
      }
    }
    return {
      version: SETTINGS_STORAGE_VERSION,
      lastUsed: sanitizeSettings(obj.lastUsed),
      presets,
    };
  } catch {
    return createDefaultStore();
  }
}

export function loadSettingsStore(): StoredSettingsPayload {
  if (typeof window === "undefined") {
    return createDefaultStore();
  }
  try {
    return parseStoredSettings(window.localStorage.getItem(SETTINGS_STORAGE_KEY));
  } catch {
    return createDefaultStore();
  }
}

export function saveSettingsStore(store: StoredSettingsPayload): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    const cleanPayload: StoredSettingsPayload = {
      version: SETTINGS_STORAGE_VERSION,
      lastUsed: sanitizeSettings(store.lastUsed),
      presets: store.presets.slice(0, MAX_USER_PRESETS).map((p) => ({
        id: p.id,
        name: p.name.trim().slice(0, 28) || "Preset",
        settings: sanitizeSettings(p.settings),
      })),
    };
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(cleanPayload));
  } catch {
    // Incognito or storage quota full — fail silently (mirrors play/page.tsx pattern)
  }
}

/**
 * Number of assists remaining for a quota:
 * - `null` when unlimited
 * - `0` when off
 * - non-negative remaining count when limited
 */
export function remainingAssists(quota: AssistQuota, used: number): number | null {
  if (quota.mode === "off") return 0;
  if (quota.mode === "unlimited") return null;
  const safeUsed = Number.isFinite(used) ? Math.max(0, Math.floor(used)) : 0;
  return Math.max(0, clampAssistLimit(quota.limit) - safeUsed);
}

export function canUse(quota: AssistQuota, used: number): boolean {
  const remaining = remainingAssists(quota, used);
  return remaining === null || remaining > 0;
}

export function formatAssistLabel(baseLabel: string, quota: AssistQuota, used: number): string {
  if (quota.mode === "off") return `${baseLabel} (Off)`;
  if (quota.mode === "unlimited") return baseLabel;
  const left = remainingAssists(quota, used) ?? 0;
  return `${baseLabel} (${left} left)`;
}

export function formatQuotaSummary(quota: AssistQuota, used?: number): string {
  if (quota.mode === "off") return "Off";
  if (quota.mode === "unlimited") return "Unlimited";
  if (typeof used === "number") {
    return `${remainingAssists(quota, used) ?? 0} left`;
  }
  return `${clampAssistLimit(quota.limit)} max`;
}

export function areSettingsEqual(a: GameSettings, b: GameSettings): boolean {
  return (
    a.hints.mode === b.hints.mode &&
    (a.hints.mode !== "limited" || a.hints.limit === b.hints.limit) &&
    a.undo.mode === b.undo.mode &&
    (a.undo.mode !== "limited" || a.undo.limit === b.undo.limit) &&
    a.hintReveal === b.hintReveal &&
    a.showLegalMoves === b.showLegalMoves &&
    a.highlightLastMove === b.highlightLastMove &&
    a.showEngineEval === b.showEngineEval &&
    a.autoQueen === b.autoQueen
  );
}

export function resolveActivePresetId(
  settings: GameSettings,
  userPresets: readonly SavedPreset[],
): string {
  const builtin = BUILTIN_PRESETS.find((preset) => areSettingsEqual(preset.settings, settings));
  if (builtin) return builtin.id;
  const custom = userPresets.find((preset) => areSettingsEqual(preset.settings, settings));
  if (custom) return custom.id;
  return "custom";
}

export function saveUserPreset(
  existing: readonly SavedPreset[],
  rawName: string,
  settings: GameSettings,
): { presets: SavedPreset[]; saved: SavedPreset | null; error?: string } {
  const cleanName = rawName.trim().slice(0, 28);
  if (!cleanName) {
    return { presets: [...existing], saved: null, error: "Enter a preset name." };
  }

  const sameNameIndex = existing.findIndex(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase(),
  );

  if (sameNameIndex === -1 && existing.length >= MAX_USER_PRESETS) {
    return {
      presets: [...existing],
      saved: null,
      error: `Maximum ${MAX_USER_PRESETS} saved presets reached. Delete one first.`,
    };
  }

  const entry: SavedPreset = {
    id:
      sameNameIndex >= 0
        ? existing[sameNameIndex].id
        : `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    settings: cloneSettings(sanitizeSettings(settings)),
  };

  if (sameNameIndex >= 0) {
    const next = existing.map((p, idx) => (idx === sameNameIndex ? entry : p));
    return { presets: next, saved: entry };
  }

  return { presets: [...existing, entry], saved: entry };
}

export function deleteUserPreset(existing: readonly SavedPreset[], id: string): SavedPreset[] {
  return existing.filter((p) => p.id !== id);
}

/**
 * Clamp game settings for upcoming Phase B online rooms so "unlimited" becomes
 * a capped "limited" allowance and excessive counts never exceed online bounds.
 */
export function sanitizeForOnline(settings: GameSettings): GameSettings {
  const clean = sanitizeSettings(settings);
  const clampQuotaForOnline = (quota: AssistQuota, maxOnline: number): AssistQuota => {
    if (quota.mode === "off") {
      return { mode: "off", limit: 1 };
    }
    if (quota.mode === "unlimited") {
      return { mode: "limited", limit: maxOnline };
    }
    return {
      mode: "limited",
      limit: Math.min(clampAssistLimit(quota.limit), maxOnline),
    };
  };

  return {
    ...clean,
    hints: clampQuotaForOnline(clean.hints, ONLINE_MAX_HINTS),
    undo: clampQuotaForOnline(clean.undo, ONLINE_MAX_UNDOS),
  };
}

/** Format a live one-line setup summary for the top of GameSetupScreen. */
export function formatSetupSummaryLine(params: {
  variant: "bot" | "local" | "online";
  settings: GameSettings;
  difficultyLabel?: string;
  playerColor?: "white" | "black" | "random";
}): string {
  const { variant, settings, difficultyLabel = "Medium", playerColor = "white" } = params;
  const effective = variant === "online" ? sanitizeForOnline(settings) : settings;
  const parts: string[] = [];

  if (variant === "bot") {
    parts.push(`${difficultyLabel} bot`);
  } else if (variant === "local") {
    parts.push("Local pass & play");
  } else {
    parts.push(
      effective.hints.mode === "off" && effective.undo.mode === "off"
        ? "Online · Rated"
        : "Online · Unrated",
    );
  }

  const colorLabel =
    playerColor === "random" ? "Random" : playerColor === "black" ? "Black" : "White";
  parts.push(colorLabel);

  const hintText =
    effective.hints.mode === "off"
      ? "Hints off"
      : effective.hints.mode === "unlimited"
        ? "Unlimited hints"
        : `${clampAssistLimit(effective.hints.limit)} ${clampAssistLimit(effective.hints.limit) === 1 ? "hint" : "hints"}`;
  const undoText =
    effective.undo.mode === "off"
      ? "Undo off"
      : effective.undo.mode === "unlimited"
        ? "Unlimited undos"
        : `${clampAssistLimit(effective.undo.limit)} ${clampAssistLimit(effective.undo.limit) === 1 ? "undo" : "undos"}`;

  parts.push(hintText, undoText);
  return parts.join(" · ");
}
