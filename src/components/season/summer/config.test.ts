import { describe, expect, it } from "vitest";
import {
  chapterIndexFromProgress,
  interpolateSummerSky,
  SUMMER_SKY_GOLDEN,
  SUMMER_SKY_MORNING,
} from "@/lib/themes/summer-island-config";
import {
  matchesSeasonFeature,
  seasonFeatures,
  STORY_CHAPTERS,
} from "./config";

describe("Summer season feature config", () => {
  it("defines 3 real-route story chapters and 3 mapped feature cards with zero dead links", () => {
    expect(STORY_CHAPTERS).toHaveLength(3);
    expect(seasonFeatures).toHaveLength(3);

    const allowedPrefixes = ["/play?mode=", "/modes", "/friends", "/history"];
    for (const feature of seasonFeatures) {
      expect(feature.title.length).toBeGreaterThan(0);
      expect(feature.description.length).toBeGreaterThan(0);
      expect(feature.keywords.length).toBeGreaterThan(0);
      expect(allowedPrefixes.some((p) => feature.href.startsWith(p))).toBe(true);
    }

    for (const ch of STORY_CHAPTERS) {
      if (ch.ctaHref) {
        expect(allowedPrefixes.some((p) => ch.ctaHref!.startsWith(p))).toBe(true);
      }
    }
  });

  it("filters features accurately by keyword, title, and description", () => {
    const bots = seasonFeatures[0];
    const friends = seasonFeatures[1];
    const local = seasonFeatures[2];

    expect(matchesSeasonFeature(bots, "")).toBe(true);
    expect(matchesSeasonFeature(bots, "stockfish")).toBe(true);
    expect(matchesSeasonFeature(bots, "room")).toBe(false);
    expect(matchesSeasonFeature(friends, "ROOM")).toBe(true);
    expect(matchesSeasonFeature(local, "couch")).toBe(true);
    expect(matchesSeasonFeature(local, "nonexistent-xyz")).toBe(false);
  });

  it("maps scroll progress cleanly to chapters and morning/golden sky stops", () => {
    expect(chapterIndexFromProgress(0)).toBe(0);
    expect(chapterIndexFromProgress(0.29)).toBe(0);
    expect(chapterIndexFromProgress(0.3)).toBe(1);
    expect(chapterIndexFromProgress(0.69)).toBe(1);
    expect(chapterIndexFromProgress(0.7)).toBe(2);
    expect(chapterIndexFromProgress(1)).toBe(2);

    expect(interpolateSummerSky(0)).toEqual([...SUMMER_SKY_MORNING]);
    expect(interpolateSummerSky(1)).toEqual([...SUMMER_SKY_GOLDEN]);
    const mid = interpolateSummerSky(0.5);
    expect(mid).toHaveLength(4);
    for (const hex of mid) {
      expect(hex).toMatch(/^#[0-9a-f]{6}$/);
    }
  });
});
