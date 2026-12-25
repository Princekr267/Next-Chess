import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { SPATIAL_THEME_PRESETS } from "./spatial-chess-presets";
import { interpolatePresetBg } from "./spatial-chess-scene";

describe("spatial 3D chess presets", () => {
  it("defines complete presets with legal scripted openings for Hearth, Frost, and Verdant", () => {
    for (const id of ["classic", "frost", "monsoon"] as const) {
      const preset = SPATIAL_THEME_PRESETS[id];
      expect(preset.chapters).toHaveLength(3);
      expect(preset.moves.length).toBeGreaterThanOrEqual(4);

      const game = new Chess();
      for (const mv of preset.moves) {
        const applied = game.move({ from: mv.from, to: mv.to });
        expect(applied).not.toBeNull();
      }

      const [a, b, c] = interpolatePresetBg(preset, 0.5);
      expect(a).toMatch(/^#[0-9a-f]{6}$/i);
      expect(b).toMatch(/^#[0-9a-f]{6}$/i);
      expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});
