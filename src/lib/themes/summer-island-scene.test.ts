import { Chess } from "chess.js";
import { describe, expect, it } from "vitest";
import { SCRIPTED_OPENING_MOVES } from "./summer-island-config";
import { computeIslandCameraPose } from "./summer-island-scene";

describe("Summer centered 3D Staunton chessboard choreography", () => {
  it("holds centered overview until P = 0.08, glides to board close-up by 0.46, then golden-hour diagonal by 0.92", () => {
    const start = computeIslandCameraPose(0, 1);
    const holdEnd = computeIslandCameraPose(0.08, 1);
    expect(start).toEqual(holdEnd);
    expect(start.position[0]).toBeCloseTo(0);
    expect(start.position[1]).toBeCloseTo(5.2);
    expect(start.position[2]).toBeCloseTo(10.6);
    expect(start.target[0]).toBeCloseTo(0);
    expect(start.target[2]).toBeCloseTo(0);

    const mid = computeIslandCameraPose(0.5, 1);
    expect(mid.position[0]).toBeCloseTo(-2.6);
    expect(mid.position[1]).toBeCloseTo(3.1);
    expect(mid.position[2]).toBeCloseTo(5.4);

    // No jolt: the first and last steps of a move are tiny.
    const eased = computeIslandCameraPose(0.1, 1);
    expect(Math.abs(eased.position[2] - start.position[2])).toBeLessThan(0.02);
    expect(computeIslandCameraPose(0.92, 1)).toEqual(computeIslandCameraPose(1, 1));

    const end = computeIslandCameraPose(1, 1);
    expect(end.position[0]).toBeCloseTo(4.8);
    expect(end.position[1]).toBeCloseTo(2.35);
    expect(end.position[2]).toBeCloseTo(5.2);
  });

  it("pulls the camera straight back from the look-at target on narrow viewports", () => {
    const normal = computeIslandCameraPose(0, 1);
    const narrow = computeIslandCameraPose(0, 1.8);

    expect(narrow.target).toEqual(normal.target);
    expect(narrow.position[2]).toBeCloseTo(
      normal.target[2] + (normal.position[2] - normal.target[2]) * 1.8,
    );
  });

  it("plays a 100% legal chess opening sequence forward and undoes cleanly in reverse", () => {
    const chess = new Chess();
    for (const mv of SCRIPTED_OPENING_MOVES) {
      const played = chess.move({ from: mv.from, to: mv.to });
      expect(played, `Expected ${mv.from}->${mv.to} to be legal`).not.toBeNull();
      expect(played.piece).toBe(mv.piece);
      expect(played.color).toBe(mv.side);
    }

    for (let i = 0; i < SCRIPTED_OPENING_MOVES.length; i += 1) {
      expect(chess.undo()).not.toBeNull();
    }
    expect(chess.fen()).toBe(new Chess().fen());
  });
});
