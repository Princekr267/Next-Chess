import { describe, expect, it } from "vitest";
import { auditTheme, contrastRatio, simulateCvd } from "./contrast";
import { THEME_LIST } from "./registry";

describe("THEMES-v2 T3 contrast & colour-vision-deficiency gate", () => {
  it("passes AA text (>= 4.5:1), piece/square (>= 3:1), and CVD highlight separation for every live theme", () => {
    const liveThemes = THEME_LIST.filter((t) => t.status === "live");
    expect(liveThemes.length).toBeGreaterThanOrEqual(2);

    for (const theme of liveThemes) {
      const report = auditTheme(theme);
      expect(report.failures).toEqual([]);
      expect(report.metrics.textOnBg).toBeGreaterThanOrEqual(4.5);
      expect(report.metrics.textOnDarkSurface).toBeGreaterThanOrEqual(4.5);
      expect(report.metrics.textOnLightSurface).toBeGreaterThanOrEqual(4.5);
      expect(report.metrics.boardContrast).toBeGreaterThanOrEqual(3);
      expect(report.metrics.whitePieceOnDarkSq).toBeGreaterThanOrEqual(3);
      expect(report.metrics.blackPieceOnLightSq).toBeGreaterThanOrEqual(3);
      expect(report.metrics.minHighlightDistDeuteranopia).toBeGreaterThanOrEqual(45);
      expect(report.metrics.minHighlightDistProtanopia).toBeGreaterThanOrEqual(45);
      expect(report.metrics.minHighlightDistTritanopia).toBeGreaterThanOrEqual(45);
    }
  });

  it("ensures Frost move dot and board notation contrasts meet >= 3:1", () => {
    const frost = THEME_LIST.find((t) => t.id === "frost")!.palette;
    expect(contrastRatio("#1f3544", frost.boardLight)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#dce8f0", frost.boardDark)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(frost.highlightLegalDot, frost.boardLight)).toBeGreaterThanOrEqual(3);
  });

  it("shifts red-green pairs noticeably under protanopia/deuteranopia simulation", () => {
    const simDeut = simulateCvd("#dc2626", "deuteranopia");
    expect(simDeut).not.toBe("#dc2626");
  });
});
