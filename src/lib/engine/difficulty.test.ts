import { describe, it, expect } from "vitest";
import {
  DIFFICULTY_CONFIGS,
  SKILL_LEVEL_RANGE,
  UCI_ELO_RANGE,
  toUciOptionCommands,
  type DifficultyId,
} from "./difficulty";

const ALL_LEVELS: DifficultyId[] = [
  "beginner",
  "easy",
  "medium",
  "hard",
  "expert",
  "full",
];

describe("DIFFICULTY_CONFIGS", () => {
  it("defines every required difficulty level with valid Stockfish option bounds", () => {
    for (const level of ALL_LEVELS) {
      const config = DIFFICULTY_CONFIGS[level];
      expect(config).toBeDefined();
      expect(config.label.length).toBeGreaterThan(0);

      // Skill Level must be an integer within Stockfish 19 Lite's 0..20 range.
      expect(Number.isInteger(config.skillLevel)).toBe(true);
      expect(config.skillLevel).toBeGreaterThanOrEqual(SKILL_LEVEL_RANGE.min);
      expect(config.skillLevel).toBeLessThanOrEqual(SKILL_LEVEL_RANGE.max);

      // If UCI_LimitStrength is enabled, UCI_Elo must be within 1320..3190.
      if (config.limitStrength) {
        expect(config.uciElo).toBeDefined();
        expect(config.uciElo).toBeGreaterThanOrEqual(UCI_ELO_RANGE.min);
        expect(config.uciElo).toBeLessThanOrEqual(UCI_ELO_RANGE.max);
      }

      // Search limit must be a positive depth or movetime.
      if (config.searchLimit.type === "depth") {
        expect(config.searchLimit.depth).toBeGreaterThan(0);
      } else {
        expect(config.searchLimit.movetimeMs).toBeGreaterThan(0);
      }
    }
  });

  it("uses Skill Level + shallow depth for beginner because UCI_Elo bottoms out at 1320", () => {
    const beginner = DIFFICULTY_CONFIGS.beginner;
    expect(beginner.limitStrength).toBe(false);
    expect(beginner.skillLevel).toBe(0);
    expect(beginner.searchLimit.type).toBe("depth");
  });
});

describe("toUciOptionCommands", () => {
  it("emits Skill Level and disables UCI_LimitStrength for beginner and full", () => {
    expect(toUciOptionCommands("beginner")).toEqual([
      "setoption name UCI_LimitStrength value false",
      "setoption name Skill Level value 0",
    ]);

    expect(toUciOptionCommands("full")).toEqual([
      "setoption name UCI_LimitStrength value false",
      "setoption name Skill Level value 20",
    ]);
  });

  it("emits UCI_LimitStrength true and UCI_Elo for Elo-capped levels", () => {
    const mediumCommands = toUciOptionCommands("medium");
    expect(mediumCommands).toEqual([
      "setoption name UCI_LimitStrength value true",
      "setoption name Skill Level value 20",
      `setoption name UCI_Elo value ${DIFFICULTY_CONFIGS.medium.uciElo}`,
    ]);
  });
});
