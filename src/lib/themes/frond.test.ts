import { describe, expect, it } from "vitest";
import { frond } from "./frond";

describe("SUMMER-3 procedural palm frond generator", () => {
  it("produces deterministic SVG path data for identical seeds and distinct paths for different seeds", () => {
    const a1 = frond("summer-frond-1");
    const a2 = frond("summer-frond-1");
    const b = frond("summer-frond-2");

    expect(a1).toBe(a2);
    expect(a1).not.toBe(b);
    expect(a1).toContain("M");
    expect(a1).toContain("Q");
    expect(a1).toContain("Z");
    expect(a1).not.toContain("NaN");
  });

  it("clamps leaflet counts cleanly and keeps path command count bounded", () => {
    const tiny = frond("low", { leaflets: 1 });
    const huge = frond("high", { leaflets: 999, length: 999, droop: 999, width: 9 });

    const tinyBlades = tiny.match(/Z/g)?.length ?? 0;
    const hugeBlades = huge.match(/Z/g)?.length ?? 0;

    expect(tinyBlades).toBe(8); // min 4 paired leaflets * 2 sides
    expect(hugeBlades).toBe(28); // max 14 paired leaflets * 2 sides
    expect(huge).not.toContain("NaN");
    expect(huge).not.toContain("Infinity");
  });
});
