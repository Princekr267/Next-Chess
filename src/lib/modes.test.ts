import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildModeStartHref,
  DEFAULT_MODE_SELECTIONS,
  formatDifficultyMeta,
  LAST_USED_MODE_KEY,
  nextModeIndex,
  PLAY_MODES,
  readLastUsedMode,
  resolveInitialModeId,
  writeLastUsedMode,
  type PlayModeDef,
} from "./modes";

const FIVE_MODES: readonly PlayModeDef[] = [
  ...PLAY_MODES,
  {
    id: "sandbox",
    hash: "sandbox",
    title: "Sandbox",
    shortLine: "Extra slot test",
    description: "Verifies adding a mode takes one config entry.",
    href: "/play?mode=local",
    preloadMode: "local",
    requiresAuth: false,
    art: "emblem",
    ctaLabel: "Open Sandbox",
    options: { kind: "none" },
  },
];

describe("modes config & pure helpers", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("exposes exactly the 4 real play modes today and scales cleanly to 5+", () => {
    expect(PLAY_MODES.map((m) => m.id)).toEqual(["bot", "local", "online", "puzzles"]);
    expect(FIVE_MODES.length).toBe(5);
    expect(resolveInitialModeId(FIVE_MODES, "#sandbox", null)).toBe("sandbox");
    expect(nextModeIndex(4, "ArrowDown", FIVE_MODES.length)).toBe(0);
    expect(nextModeIndex(0, "ArrowUp", FIVE_MODES.length)).toBe(4);
  });

  it("resolves initial mode: hash > stored last-used > bot", () => {
    expect(resolveInitialModeId(PLAY_MODES, "#online", "local")).toBe("online");
    expect(resolveInitialModeId(PLAY_MODES, "#unknown", "local")).toBe("local");
    expect(resolveInitialModeId(PLAY_MODES, "", "missing")).toBe("bot");
    expect(resolveInitialModeId(PLAY_MODES, null, null)).toBe("bot");
  });

  it("supports roving-tabindex navigation keys across 3 modes", () => {
    expect(nextModeIndex(0, "ArrowDown", 3)).toBe(1);
    expect(nextModeIndex(1, "ArrowRight", 3)).toBe(2);
    expect(nextModeIndex(2, "ArrowDown", 3)).toBe(0);
    expect(nextModeIndex(0, "ArrowUp", 3)).toBe(2);
    expect(nextModeIndex(0, "ArrowLeft", 3)).toBe(2);
    expect(nextModeIndex(1, "Home", 3)).toBe(0);
    expect(nextModeIndex(0, "End", 3)).toBe(2);
    expect(nextModeIndex(1, "Enter", 3)).toBeNull();
  });

  it("handles localStorage persistence and throwing storage safely", () => {
    writeLastUsedMode("local");
    expect(window.localStorage.getItem(LAST_USED_MODE_KEY)).toBe("local");
    expect(readLastUsedMode()).toBe("local");

    const spy = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(readLastUsedMode()).toBeNull();
    spy.mockRestore();
  });

  it("formats real difficulty metadata and builds deep-link URLs", () => {
    expect(formatDifficultyMeta("beginner")).toContain("Skill 0");
    expect(formatDifficultyMeta("medium")).toBe("1450 Elo");
    expect(formatDifficultyMeta("expert")).toBe("2350 Elo");

    const botHref = buildModeStartHref(PLAY_MODES[0], {
      ...DEFAULT_MODE_SELECTIONS,
      difficulty: "hard",
      playerColor: "black",
      presetId: "expert",
    });
    expect(botHref).toBe("/play?mode=bot&difficulty=hard&color=black&preset=expert");

    const localHref = buildModeStartHref(PLAY_MODES[1], {
      ...DEFAULT_MODE_SELECTIONS,
      faceToFace: true,
      presetId: "learner",
    });
    expect(localHref).toBe("/play?mode=local&color=white&preset=learner&faceToFace=1");

    const joinHref = buildModeStartHref(PLAY_MODES[2], {
      ...DEFAULT_MODE_SELECTIONS,
      onlineTab: "join",
      joinCode: "ab12cd",
    });
    expect(joinHref).toBe("/play?mode=friend&room=AB12CD");
  });
});
