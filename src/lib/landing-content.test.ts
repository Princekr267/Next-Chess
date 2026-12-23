import { describe, expect, it } from "vitest";
import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";
import {
  LANDING_BOT_TIERS,
  LANDING_FEATURES,
  LANDING_THEME_HEADLINES,
} from "./landing-content";
import { THEME_LIST } from "./themes/registry";

describe("landing content config", () => {
  it("derives bot tiers directly from DIFFICULTY_CONFIGS with honest rating labels", () => {
    expect(LANDING_BOT_TIERS.map((t) => t.id)).toEqual([
      "beginner",
      "easy",
      "medium",
      "hard",
      "expert",
    ]);
    for (const tier of LANDING_BOT_TIERS) {
      const cfg = DIFFICULTY_CONFIGS[tier.id];
      expect(tier.label).toBe(cfg.label);
      expect(tier.ratingLabel).not.toBe("~");
      if (cfg.uciElo !== undefined) {
        expect(tier.ratingLabel).toBe(`~${cfg.uciElo}`);
      } else {
        expect(tier.ratingLabel).toContain(`Skill ${cfg.skillLevel}`);
      }
    }
  });

  it("maps live routes cleanly and marks unbuilt features disabled with coming soon", () => {
    const live = LANDING_FEATURES.filter((f) => !f.disabled);
    const disabled = LANDING_FEATURES.filter((f) => f.disabled);

    expect(live.length).toBeGreaterThanOrEqual(4);
    for (const item of live) {
      expect(item.href).toMatch(/^\//);
    }

    expect(disabled.length).toBeGreaterThanOrEqual(1);
    for (const item of disabled) {
      expect(item.href).toBeNull();
      expect(item.ctaLabel.toLowerCase()).toContain("coming soon");
    }
  });

  it("provides SSR headline copy for every live theme", () => {
    for (const theme of THEME_LIST) {
      const headline = LANDING_THEME_HEADLINES[theme.id];
      expect(headline.title.length).toBeGreaterThan(5);
      expect(headline.lead.length).toBeGreaterThan(10);
    }
  });
});
