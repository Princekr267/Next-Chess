import { describe, expect, it } from "vitest";
import {
  normalizeHubModeParam,
  PLAY_MODES,
  resolveHubInitialMode,
  toRoomCodeTiles,
  type PlayModeConfig,
} from "./play-hub";

const FOUR_MODES: readonly PlayModeConfig[] = [
  ...PLAY_MODES,
  {
    id: "puzzle",
    hash: "puzzle",
    title: "Puzzles",
    shortLine: "Daily tactics",
    description: "Timed tactical motifs.",
    href: "/play?mode=puzzle",
    preloadMode: "bot",
    requiresAuth: false,
    art: "clock",
    ctaLabel: "Start Puzzles",
    options: { kind: "bot" },
  },
];

describe("play-hub config and helpers", () => {
  it("aliases ?mode=friend to online and supports 3 and 4 modes", () => {
    expect(normalizeHubModeParam("friend")).toBe("online");
    expect(normalizeHubModeParam("bot")).toBe("bot");
    expect(normalizeHubModeParam("local")).toBe("local");
    expect(normalizeHubModeParam("puzzle")).toBeNull();
    expect(normalizeHubModeParam("puzzle", FOUR_MODES)).toBe("puzzle");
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
