import { describe, expect, it } from "vitest";
import { generateWinterSpecks } from "./winter-specks";

describe("generateWinterSpecks sparse lower-screen distribution", () => {
  it("caps desktop specks at <= 24 and mobile specks at <= 10 deterministically", () => {
    const specks = generateWinterSpecks("test-seed", { count: 40, mobileCount: 18 });
    const mobile = specks.filter((s) => s.showOnMobile);

    expect(specks.length).toBeLessThanOrEqual(24);
    expect(mobile.length).toBeLessThanOrEqual(10);
    expect(generateWinterSpecks("test-seed", { count: 40, mobileCount: 18 })).toEqual(specks);
  });

  it("places ~70% of specks in the lower 35% of the screen with valid sizes, opacities, and durations", () => {
    const specks = generateWinterSpecks("next-chess-specks");
    const lowerCount = specks.filter((s) => s.topPct >= 65).length;
    const ratio = lowerCount / specks.length;

    expect(ratio).toBeGreaterThanOrEqual(0.65);
    expect(ratio).toBeLessThanOrEqual(0.8);

    for (const s of specks) {
      expect(s.sizePx).toBeGreaterThanOrEqual(1);
      expect(s.sizePx).toBeLessThanOrEqual(3);
      expect(s.opacity).toBeGreaterThanOrEqual(0.15);
      expect(s.opacity).toBeLessThanOrEqual(0.5);
      expect(s.durationSec).toBeGreaterThanOrEqual(14);
      expect(s.durationSec).toBeLessThanOrEqual(30);
    }
  });
});
