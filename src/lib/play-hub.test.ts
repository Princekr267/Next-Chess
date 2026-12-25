import { describe, expect, it } from "vitest";
import {
  normalizeHubModeParam,
  PLAY_MODES,
  resolveHubInitialMode,
  toRoomCodeTiles,
  type PlayModeConfig,
} from "./play-hub";

const FIVE_MODES: readonly PlayModeConfig[] = [
  ...PLAY_MODES,
  {
    id: "sandbox",
    hash: "sandbox",
    title: "Sandbox",
    shortLine: "Extra slot test",
    description: "Verifies the hub takes any number of modes.",
    href: "/play?mode=sandbox",
    preloadMode: "bot",
    requiresAuth: false,
    art: "clock",
    ctaLabel: "Open Sandbox",
    options: { kind: "bot" },
  },
];

describe("play-hub config and helpers", () => {
  it("aliases ?mode=friend to online and supports extra modes", () => {
    expect(normalizeHubModeParam("friend")).toBe("online");
    expect(normalizeHubModeParam("bot")).toBe("bot");
    expect(normalizeHubModeParam("local")).toBe("local");
    expect(normalizeHubModeParam("puzzles")).toBe("puzzles");
    expect(normalizeHubModeParam("sandbox")).toBeNull();
    expect(normalizeHubModeParam("sandbox", FIVE_MODES)).toBe("sandbox");
  });

  it("applies precedence: ?mode= > #hash > stored > bot", () => {
    expect(
      resolveHubInitialMode({ modeParam: "friend", hash: "#local", storedId: "bot" }),
    ).toBe("online");
    expect(resolveHubInitialMode({ hash: "#local", storedId: "bot" })).toBe("local");
    expect(resolveHubInitialMode({ storedId: "online" })).toBe("online");
    expect(resolveHubInitialMode({})).toBe("bot");
  });

  it("formats 6 uppercase letterpress room-code tiles", () => {
    expect(toRoomCodeTiles("ab12")).toEqual(["A", "B", "1", "2", "·", "·"]);
    expect(toRoomCodeTiles("nx4c9kzz")).toEqual(["N", "X", "4", "C", "9", "K"]);
    expect(toRoomCodeTiles("")).toEqual(["N", "X", "4", "C", "9", "K"]);
  });
});
