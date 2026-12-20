import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import {
  activeClockNotchIndex,
  boardFlipDegrees,
  CLOCK_NOTCH_ANGLES,
  needleAngleFromProgress,
  OPERA_GAME_FRAMES,
  OPERA_GAME_PGN,
  scorebookRevealIndex,
  tileFlipProgress,
} from "./hearth-story";

describe("hearth story math and Opera Game legality", () => {
  it("sweeps the clock dial needle accurately across all 5 notch boundaries", () => {
    expect(needleAngleFromProgress(0)).toBe(CLOCK_NOTCH_ANGLES[0]);
    expect(needleAngleFromProgress(0.3)).toBe(CLOCK_NOTCH_ANGLES[0]);
    expect(needleAngleFromProgress(0.4)).toBeCloseTo(CLOCK_NOTCH_ANGLES[1]);
    expect(needleAngleFromProgress(0.5)).toBeCloseTo(CLOCK_NOTCH_ANGLES[2]);
    expect(needleAngleFromProgress(0.6)).toBeCloseTo(CLOCK_NOTCH_ANGLES[3]);
    expect(needleAngleFromProgress(0.7)).toBe(CLOCK_NOTCH_ANGLES[4]);
    expect(needleAngleFromProgress(1)).toBe(CLOCK_NOTCH_ANGLES[4]);

    expect(activeClockNotchIndex(0.3)).toBe(0);
    expect(activeClockNotchIndex(0.5)).toBe(2);
    expect(activeClockNotchIndex(0.7)).toBe(4);
  });

  it("rotates the board 0..180 deg and staggers all 6 letterpress room-code tiles", () => {
    expect(boardFlipDegrees(0.65)).toBe(0);
    expect(boardFlipDegrees(0.76)).toBeCloseTo(90);
    expect(boardFlipDegrees(0.85)).toBe(180);

    expect(tileFlipProgress(0.75, 0)).toBe(0);
    expect(tileFlipProgress(0.83, 0)).toBeGreaterThan(tileFlipProgress(0.83, 5));
    for (let i = 0; i < 6; i += 1) {
      expect(tileFlipProgress(1, i)).toBe(1);
    }
  });

  it("maps scroll progress cleanly to scorebook reveal ply index", () => {
    expect(scorebookRevealIndex(-0.1)).toBe(0);
    expect(scorebookRevealIndex(0)).toBe(0);
    expect(scorebookRevealIndex(0.5)).toBe(17);
    expect(scorebookRevealIndex(1)).toBe(33);
    expect(scorebookRevealIndex(1.5)).toBe(33);
  });

  it("verifies every move in Morphy's Opera Game PGN is legal and matches precomputed FENs", () => {
    const parser = new Chess();
    parser.loadPgn(OPERA_GAME_PGN);
    const history = parser.history();
    expect(history).toHaveLength(33);
    expect(parser.isCheckmate()).toBe(true);

    const replay = new Chess();
    expect(replay.fen()).toBe(OPERA_GAME_FRAMES[0]!.fen);
    history.forEach((san, i) => {
      const moved = replay.move(san);
      expect(moved).not.toBeNull();
      expect(moved!.san).toBe(OPERA_GAME_FRAMES[i + 1]!.move);
      expect(replay.fen()).toBe(OPERA_GAME_FRAMES[i + 1]!.fen);
    });
  });
});
