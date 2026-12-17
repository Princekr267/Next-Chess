import { describe, expect, it } from "vitest";
import { generateCornerFrostScenes } from "./frost-bg";

describe("Professional corner frost & weakened ice fracture generator", () => {
  it("produces deterministic, asymmetrical corner scenes across all four corners", () => {
    const a = generateCornerFrostScenes("test-frost-v3");
    const b = generateCornerFrostScenes("test-frost-v3");

    expect(a).toEqual(b);
    expect(Object.keys(a).sort()).toEqual(["bottomLeft", "bottomRight", "topLeft", "topRight"]);

    // Top-left and bottom-right remain asymmetric (not mirrored shapes or sizes)
    expect(a.topLeft.width).not.toBe(a.bottomRight.width);
    expect(a.topLeft.cracks[0].polygonD).not.toBe(a.bottomRight.cracks[0].polygonD);

    for (const corner of Object.values(a)) {
      expect(corner.crusts.length).toBeGreaterThanOrEqual(2);
      expect(corner.cracks.length).toBeGreaterThanOrEqual(1);
      for (const crack of corner.cracks) {
        expect(crack.polygonD).not.toContain("NaN");
        expect(crack.peakOpacity).toBeGreaterThan(0);
        expect(crack.peakOpacity).toBeLessThanOrEqual(0.65);
      }
      const shearPockets = corner.cracks.filter((c) => Boolean(c.shearPocketD));
      expect(shearPockets.length).toBeGreaterThanOrEqual(1);
    }
  });
});
