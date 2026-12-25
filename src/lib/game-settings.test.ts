import { beforeEach, describe, expect, it } from "vitest";
import {
  ASSIST_LIMIT_MAX,
  ASSIST_LIMIT_MIN,
  BUILTIN_PRESETS,
  canUse,
  clampAssistLimit,
  DEFAULT_GAME_SETTINGS,
  deleteUserPreset,
  formatAssistLabel,
  loadSettingsStore,
  MAX_USER_PRESETS,
  normalizeBuiltinPresetId,
  ONLINE_MAX_HINTS,
  ONLINE_MAX_UNDOS,
  parseStoredSettings,
  remainingAssists,
  resolveActivePresetId,
  sanitizeForOnline,
  saveSettingsStore,
  saveUserPreset,
  SETTINGS_STORAGE_KEY,
  SETTINGS_STORAGE_VERSION,
} from "./game-settings";

describe("game-settings", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("returns default settings when storage is empty or JSON is corrupt", () => {
    expect(loadSettingsStore()).toEqual({
      version: SETTINGS_STORAGE_VERSION,
      lastUsed: DEFAULT_GAME_SETTINGS,
      presets: [],
    });

    window.localStorage.setItem(SETTINGS_STORAGE_KEY, "{not valid json!!!");
    expect(loadSettingsStore()).toEqual({
      version: SETTINGS_STORAGE_VERSION,
      lastUsed: DEFAULT_GAME_SETTINGS,
      presets: [],
    });

    expect(parseStoredSettings("null").lastUsed).toEqual(DEFAULT_GAME_SETTINGS);
    expect(parseStoredSettings("[]").lastUsed).toEqual(DEFAULT_GAME_SETTINGS);
  });

  it("falls back to defaults on an unknown storage version", () => {
    const payload = JSON.stringify({
      version: 99,
      lastUsed: BUILTIN_PRESETS[2].settings,
      presets: [{ id: "p1", name: "Old", settings: BUILTIN_PRESETS[0].settings }],
    });

    expect(parseStoredSettings(payload)).toEqual({
      version: SETTINGS_STORAGE_VERSION,
      lastUsed: DEFAULT_GAME_SETTINGS,
      presets: [],
    });
  });

  it("migrates a stored \"master\" to \"expert\", in any position it could take", () => {
    expect(normalizeBuiltinPresetId("master")).toBe("expert");
    expect(normalizeBuiltinPresetId("standard")).toBe("standard");
    expect(normalizeBuiltinPresetId("grandmaster")).toBeNull();
    expect(normalizeBuiltinPresetId(null)).toBeNull();

    const store = parseStoredSettings(
      JSON.stringify({
        version: SETTINGS_STORAGE_VERSION,
        lastUsed: "master",
        presets: [
          { id: "master", name: "Old", settings: "master" },
          { id: "user-1", name: "Master", settings: BUILTIN_PRESETS[0].settings },
        ],
      }),
    );
    expect(resolveActivePresetId(store.lastUsed, [])).toBe("expert");
    expect(store.presets[0].id).toBe("expert");
    expect(store.presets[0].settings).toEqual(BUILTIN_PRESETS[2].settings);
    // A name the player typed is theirs, so it stays.
    expect(store.presets[1].name).toBe("Master");
    expect(parseStoredSettings('{"version":1,"lastUsed":"master"').lastUsed).toEqual(
      DEFAULT_GAME_SETTINGS,
    );
  });

  it("clamps assist limits to 1..20 and drops unknown fields during sanitization", () => {
    expect(clampAssistLimit(0)).toBe(ASSIST_LIMIT_MIN);
    expect(clampAssistLimit(999)).toBe(ASSIST_LIMIT_MAX);
    expect(clampAssistLimit(Number.NaN, 4)).toBe(4);

    const parsed = parseStoredSettings(
      JSON.stringify({
        version: SETTINGS_STORAGE_VERSION,
        extraRoot: "ignored",
        lastUsed: {
          hints: { mode: "limited", limit: 50, sneak: true },
          undo: { mode: "invalid_mode", limit: -3 },
          hintReveal: "invalid_reveal",
          showLegalMoves: false,
          highlightLastMove: "not-boolean",
          showEngineEval: false,
          autoQueen: true,
          unknownFlag: 123,
        },
        presets: [
          {
            id: "u1",
            name: "My Setup",
            settings: { hints: { mode: "limited", limit: -10 } },
            unknownPresetField: true,
          },
          { id: "", name: "Missing ID", settings: {} },
        ],
      }),
    );

    expect(parsed.lastUsed).toEqual({
      hints: { mode: "limited", limit: 20 },
      undo: { mode: DEFAULT_GAME_SETTINGS.undo.mode, limit: 1 },
      hintReveal: DEFAULT_GAME_SETTINGS.hintReveal,
      showLegalMoves: false,
      highlightLastMove: DEFAULT_GAME_SETTINGS.highlightLastMove,
      showEngineEval: false,
      autoQueen: true,
    });
    expect("unknownFlag" in parsed.lastUsed).toBe(false);
    expect(parsed.presets).toHaveLength(1);
    expect(parsed.presets[0].settings.hints.limit).toBe(1);
  });

  it("resolves built-in presets and enforces max 5 named user presets + deletion", () => {
    expect(resolveActivePresetId(BUILTIN_PRESETS[0].settings, [])).toBe("learner");
    expect(resolveActivePresetId(BUILTIN_PRESETS[1].settings, [])).toBe("standard");
    expect(resolveActivePresetId(BUILTIN_PRESETS[2].settings, [])).toBe("expert");

    let list = loadSettingsStore().presets;
    for (let i = 1; i <= MAX_USER_PRESETS; i += 1) {
      const res = saveUserPreset(list, `Preset ${i}`, {
        ...DEFAULT_GAME_SETTINGS,
        hints: { mode: "limited", limit: i },
      });
      expect(res.saved).not.toBeNull();
      list = res.presets;
    }
    expect(list).toHaveLength(MAX_USER_PRESETS);

    // 6th new preset is rejected when at max
    const overLimit = saveUserPreset(list, "Preset 6", DEFAULT_GAME_SETTINGS);
    expect(overLimit.saved).toBeNull();
    expect(overLimit.error).toMatch(/Maximum 5/);

    // Updating same name works even at max
    const overwrite = saveUserPreset(list, "preset 1", BUILTIN_PRESETS[2].settings);
    expect(overwrite.saved).not.toBeNull();
    expect(overwrite.presets).toHaveLength(MAX_USER_PRESETS);

    const afterDelete = deleteUserPreset(overwrite.presets, overwrite.presets[0].id);
    expect(afterDelete).toHaveLength(MAX_USER_PRESETS - 1);

    saveSettingsStore({
      version: SETTINGS_STORAGE_VERSION,
      lastUsed: BUILTIN_PRESETS[2].settings,
      presets: afterDelete,
    });
    const reloaded = loadSettingsStore();
    expect(reloaded.lastUsed).toEqual(BUILTIN_PRESETS[2].settings);
    expect(reloaded.presets).toHaveLength(MAX_USER_PRESETS - 1);
  });

  it("computes remainingAssists, canUse, and button labels accurately", () => {
    expect(remainingAssists({ mode: "off", limit: 5 }, 0)).toBe(0);
    expect(canUse({ mode: "off", limit: 5 }, 0)).toBe(false);
    expect(formatAssistLabel("Hint", { mode: "off", limit: 5 }, 0)).toBe("Hint (Off)");

    expect(remainingAssists({ mode: "limited", limit: 3 }, 1)).toBe(2);
    expect(canUse({ mode: "limited", limit: 3 }, 2)).toBe(true);
    expect(canUse({ mode: "limited", limit: 3 }, 3)).toBe(false);
    expect(formatAssistLabel("Hint", { mode: "limited", limit: 3 }, 1)).toBe("Hint (2 left)");

    expect(remainingAssists({ mode: "unlimited", limit: 1 }, 50)).toBeNull();
    expect(canUse({ mode: "unlimited", limit: 1 }, 50)).toBe(true);
    expect(formatAssistLabel("Undo", { mode: "unlimited", limit: 1 }, 50)).toBe("Undo");
  });

  it("caps unlimited and excessive quotas cleanly in sanitizeForOnline", () => {
    const unlimited = BUILTIN_PRESETS[0].settings;
    const onlineFromLearner = sanitizeForOnline(unlimited);
    expect(onlineFromLearner.hints).toEqual({ mode: "limited", limit: ONLINE_MAX_HINTS });
    expect(onlineFromLearner.undo).toEqual({ mode: "limited", limit: ONLINE_MAX_UNDOS });

    const excessive = {
      ...DEFAULT_GAME_SETTINGS,
      hints: { mode: "limited" as const, limit: 15 },
      undo: { mode: "off" as const, limit: 1 },
    };
    const onlineExcessive = sanitizeForOnline(excessive);
    expect(onlineExcessive.hints).toEqual({ mode: "limited", limit: ONLINE_MAX_HINTS });
    expect(onlineExcessive.undo).toEqual({ mode: "off", limit: 1 });
  });

  it("defaults faceToFace to falsy and persists explicit faceToFace boolean", () => {
    expect(Boolean(DEFAULT_GAME_SETTINGS.faceToFace)).toBe(false);
    saveSettingsStore({
      version: SETTINGS_STORAGE_VERSION,
      lastUsed: { ...DEFAULT_GAME_SETTINGS, faceToFace: true },
      presets: [],
    });
    const reloaded = loadSettingsStore();
    expect(reloaded.lastUsed.faceToFace).toBe(true);
    expect(resolveActivePresetId(reloaded.lastUsed, [])).toBe("standard");
  });
});
