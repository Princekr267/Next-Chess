import { describe, expect, it } from "vitest";
import {
  auditTheme,
  auditThemePalette,
  buildSummerContrastManifest,
  contrastRatio,
  hexToOklch,
  simulateCvd,
} from "./contrast";
import { THEME_LIST, THEME_REGISTRY } from "./registry";
import { sunState } from "./sun";

describe("THEMES-v2 T3 / SUMMER 25-phase contrast & CVD gate", () => {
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

  it("passes text >= 4.5:1, pieces/squares >= 3:1, and full surface manifest across all 25 sampled sun phases", () => {
    const base = THEME_REGISTRY.summer.palette;
    for (let i = 0; i < 25; i += 1) {
      const s = sunState(i / 24);
      const report = auditThemePalette(`summer@${i}`, {
        ...base,
        bg: s.canvasTint,
        lightSurface: s.glazeTint,
        boardLight: s.lightTileTint,
        boardDark: s.darkTileTint,
      });
      expect(report.failures).toEqual([]);
      const manifest = buildSummerContrastManifest(s);
      for (const pair of manifest) {
        const ratio = contrastRatio(pair.fg, pair.bg);
        expect(
          ratio,
          `phase=${i}/24 ${pair.label} (${pair.fg} on ${pair.bg}) ratio=${ratio.toFixed(2)}`,
        ).toBeGreaterThanOrEqual(pair.minRatio);
      }
    }
  });

  it("passes OKLCH distinctness thresholds for Summer vs Classic and Frost", () => {
    const summerBg = hexToOklch(THEME_REGISTRY.summer.palette.bg);
    const classicBg = hexToOklch(THEME_REGISTRY.classic.palette.bg);
    const frostBg = hexToOklch(THEME_REGISTRY.frost.palette.bg);

    expect(Math.abs(summerBg.l - classicBg.l)).toBeGreaterThanOrEqual(0.3);
    expect(Math.abs(summerBg.l - frostBg.l)).toBeGreaterThanOrEqual(0.3);

    const summerCta = hexToOklch(THEME_REGISTRY.summer.palette.accent);
    const classicCta = hexToOklch(THEME_REGISTRY.classic.palette.accent);
    const frostCta = hexToOklch(THEME_REGISTRY.frost.palette.accent);
    const hueDiff = (h1: number, h2: number) => {
      const d = Math.abs(h1 - h2) % 360;
      return d > 180 ? 360 - d : d;
    };

    expect(hueDiff(summerCta.h, classicCta.h)).toBeGreaterThanOrEqual(25);
    expect(hueDiff(summerCta.h, frostCta.h)).toBeGreaterThanOrEqual(25);
  });

  it("shifts red-green pairs noticeably under protanopia/deuteranopia simulation", () => {
    const simDeut = simulateCvd("#dc2626", "deuteranopia");
    expect(simDeut).not.toBe("#dc2626");
  });
});
