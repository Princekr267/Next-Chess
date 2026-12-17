import type { ThemeContrastPalette, ThemeDefinition } from "./types";

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export type CvdType = "deuteranopia" | "protanopia" | "tritanopia";

export function parseHex(hex: string): Rgb {
  const clean = hex.trim().replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`Invalid 6-digit hex colour: "${hex}"`);
  }
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

function srgbChannelToLinear(c8: number): number {
  const s = c8 / 255;
  return s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function linearToSrgbChannel(lin: number): number {
  const clamped = Math.max(0, Math.min(1, lin));
  const s =
    clamped <= 0.0031308
      ? 12.92 * clamped
      : 1.055 * Math.pow(clamped, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

export function relativeLuminance(hex: string): number {
  const { r, g, b } = parseHex(hex);
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Converts `#rrggbb` sRGB hex to OKLCH `{ l, c, h }` for cross-theme distinctness checks. */
export function hexToOklch(hex: string): { l: number; c: number; h: number } {
  const { r, g, b } = parseHex(hex);
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);

  const l_ = Math.cbrt(0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl);
  const m_ = Math.cbrt(0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl);
  const s_ = Math.cbrt(0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl);

  const l = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
  const a = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
  const bVal = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;

  const c = Math.sqrt(a * a + bVal * bVal);
  const rawHue = (Math.atan2(bVal, a) * 180) / Math.PI;
  const h = ((rawHue % 360) + 360) % 360;
  return { l, c, h };
}

/**
 * Vienot, Brettel & Mollon (1999) linearized-RGB dichromatic simulation matrices
 * for protanopia, deuteranopia, and tritanopia.
 */
const CVD_MATRICES: Record<CvdType, readonly [number, number, number, number, number, number, number, number, number]> = {
  protanopia: [
    0.152286, 1.052583, -0.204868,
    0.114503, 0.786281, 0.099216,
    -0.003882, -0.048116, 1.051998,
  ],
  deuteranopia: [
    0.367322, 0.860646, -0.227968,
    0.280085, 0.672501, 0.047413,
    -0.01182, 0.04294, 0.968881,
  ],
  tritanopia: [
    1.255528, -0.076749, -0.178779,
    -0.078411, 0.930809, 0.147602,
    0.004733, 0.691367, 0.3039,
  ],
};

export function simulateCvd(hex: string, type: CvdType): string {
  const { r, g, b } = parseHex(hex);
  const rl = srgbChannelToLinear(r);
  const gl = srgbChannelToLinear(g);
  const bl = srgbChannelToLinear(b);
  const m = CVD_MATRICES[type];

  const simR = linearToSrgbChannel(m[0] * rl + m[1] * gl + m[2] * bl);
  const simG = linearToSrgbChannel(m[3] * rl + m[4] * gl + m[5] * bl);
  const simB = linearToSrgbChannel(m[6] * rl + m[7] * gl + m[8] * bl);

  return (
    "#" +
    [simR, simG, simB].map((v) => v.toString(16).padStart(2, "0")).join("")
  );
}

/**
 * Redmean perceptual sRGB distance (0..~765) for checking colour distinguishability
 * after dichromatic CVD simulation.
 */
export function perceptualColorDistance(hexA: string, hexB: string): number {
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  const rMean = (a.r + b.r) / 2;
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(
    (2 + rMean / 256) * dr * dr +
      4 * dg * dg +
      (2 + (255 - rMean) / 256) * db * db,
  );
}

export interface ContrastAuditReport {
  ok: boolean;
  failures: string[];
  metrics: {
    textOnBg: number;
    textOnDarkSurface: number;
    textOnLightSurface: number;
    boardContrast: number;
    whitePieceOnDarkSq: number;
    blackPieceOnLightSq: number;
    minHighlightDistDeuteranopia: number;
    minHighlightDistProtanopia: number;
    minHighlightDistTritanopia: number;
  };
}

export function auditThemePalette(
  themeId: string,
  p: ThemeContrastPalette,
): ContrastAuditReport {
  const failures: string[] = [];

  const bgIsLight = relativeLuminance(p.bg) > 0.5;
  const textOnBg = contrastRatio(bgIsLight ? p.inkDark : p.inkLight, p.bg);
  const textOnDarkSurface = contrastRatio(p.inkLight, p.darkSurface);
  const textOnLightSurface = contrastRatio(p.inkDark, p.lightSurface);
  const boardContrast = contrastRatio(p.boardLight, p.boardDark);
  const whitePieceOnDarkSq = contrastRatio(p.pieceWhite, p.boardDark);
  const blackPieceOnLightSq = contrastRatio(p.pieceBlack, p.boardLight);

  if (textOnBg < 4.5) {
    failures.push(
      `${themeId}: ${bgIsLight ? "inkDark" : "inkLight"}/bg ${textOnBg.toFixed(2)} < 4.5`,
    );
  }
  if (textOnDarkSurface < 4.5)
    failures.push(`${themeId}: inkLight/darkSurface ${textOnDarkSurface.toFixed(2)} < 4.5`);
  if (textOnLightSurface < 4.5)
    failures.push(`${themeId}: inkDark/lightSurface ${textOnLightSurface.toFixed(2)} < 4.5`);
  if (boardContrast < 3)
    failures.push(`${themeId}: boardLight/boardDark ${boardContrast.toFixed(2)} < 3.0`);
  if (whitePieceOnDarkSq < 3)
    failures.push(`${themeId}: pieceWhite/boardDark ${whitePieceOnDarkSq.toFixed(2)} < 3.0`);
  if (blackPieceOnLightSq < 3)
    failures.push(`${themeId}: pieceBlack/boardLight ${blackPieceOnLightSq.toFixed(2)} < 3.0`);

  const highlights = [
    ["lastMove", p.highlightLastMove],
    ["check", p.highlightCheck],
    ["legalDot", p.highlightLegalDot],
    ["selected", p.highlightSelected],
  ] as const;

  const minDistForCvd = (cvd: CvdType): number => {
    let minD = Infinity;
    for (let i = 0; i < highlights.length; i += 1) {
      for (let j = i + 1; j < highlights.length; j += 1) {
        const [n1, c1] = highlights[i];
        const [n2, c2] = highlights[j];
        const d = perceptualColorDistance(simulateCvd(c1, cvd), simulateCvd(c2, cvd));
        if (d < minD) minD = d;
        if (d < 45) {
          failures.push(`${themeId}: ${cvd} ${n1} vs ${n2} distance ${d.toFixed(1)} < 45`);
        }
      }
    }
    return minD;
  };

  const minHighlightDistDeuteranopia = minDistForCvd("deuteranopia");
  const minHighlightDistProtanopia = minDistForCvd("protanopia");
  const minHighlightDistTritanopia = minDistForCvd("tritanopia");

  return {
    ok: failures.length === 0,
    failures,
    metrics: {
      textOnBg,
      textOnDarkSurface,
      textOnLightSurface,
      boardContrast,
      whitePieceOnDarkSq,
      blackPieceOnLightSq,
      minHighlightDistDeuteranopia,
      minHighlightDistProtanopia,
      minHighlightDistTritanopia,
    },
  };
}

export function auditTheme(theme: ThemeDefinition): ContrastAuditReport {
  return auditThemePalette(theme.id, theme.palette);
}

export interface SurfaceTextPair {
  label: string;
  fg: string;
  bg: string;
  minRatio: number;
}

/**
 * Exhaustive manifest of every Summer-2 text/piece/highlight token against every
 * surface it sits on, evaluated for any dynamic sunState snapshot.
 */
export function buildSummerContrastManifest(state: {
  glazeTint: string;
  sandTint: string;
  lightTileTint: string;
  darkTileTint: string;
  skyStops: readonly [string, string];
  clockArcColor: string;
}): SurfaceTextPair[] {
  const ink = "#0B3040";
  const muted = "#1B4E5C";
  const labelInk = "#1B4E5C";
  const bisqueInk = "#8E3D1C";
  const whiteGlaze = "#FFFCF5";
  const poolTeal = "#0E7C86";
  const lagoonAqua = "#5CCFD0";
  const coral = "#FF6F59";
  const blackPiece = "#082430";
  const pieceShadowRim = "#8E3D1C";

  return [
    // Text on surfaces (>= 4.5:1)
    { label: "ink on glaze", fg: ink, bg: state.glazeTint, minRatio: 4.5 },
    { label: "muted on glaze", fg: muted, bg: state.glazeTint, minRatio: 4.5 },
    { label: "section label on glaze", fg: labelInk, bg: state.glazeTint, minRatio: 4.5 },
    { label: "bisque ink on glaze", fg: bisqueInk, bg: state.glazeTint, minRatio: 4.5 },
    { label: "ink on sand basin", fg: ink, bg: state.sandTint, minRatio: 4.5 },
    { label: "muted on sand basin", fg: muted, bg: state.sandTint, minRatio: 4.5 },
    { label: "bisque ink on sand basin", fg: bisqueInk, bg: state.sandTint, minRatio: 4.5 },
    { label: "ink on sky top", fg: ink, bg: state.skyStops[0], minRatio: 4.5 },
    { label: "ink on sky horizon", fg: ink, bg: state.skyStops[1], minRatio: 4.5 },
    { label: "ink on coral action", fg: ink, bg: coral, minRatio: 4.5 },
    { label: "ink on lagoon active tab", fg: ink, bg: lagoonAqua, minRatio: 4.5 },
    { label: "white glaze on deep pool", fg: whiteGlaze, bg: poolTeal, minRatio: 4.5 },
    { label: "footer ink on abyssal slate", fg: "#DFF6F6", bg: "#0B3040", minRatio: 4.5 },
    { label: "win stat on glaze", fg: "#0A635C", bg: state.glazeTint, minRatio: 4.5 },
    { label: "loss stat on glaze", fg: "#9E2A1B", bg: state.glazeTint, minRatio: 4.5 },
    { label: "coord ink on coping frame", fg: ink, bg: state.glazeTint, minRatio: 4.5 },
    { label: "coord on light tile", fg: ink, bg: state.lightTileTint, minRatio: 4.5 },
    { label: "coord on dark tile", fg: whiteGlaze, bg: state.darkTileTint, minRatio: 4.5 },
    { label: "clock arc on glaze", fg: state.clockArcColor, bg: state.glazeTint, minRatio: 2.5 },
    // Board & piece pairs (>= 3.0:1)
    { label: "light tile vs dark tile", fg: state.lightTileTint, bg: state.darkTileTint, minRatio: 3.0 },
    { label: "white piece on dark tile", fg: whiteGlaze, bg: state.darkTileTint, minRatio: 3.0 },
    { label: "black piece on dark tile", fg: blackPiece, bg: state.darkTileTint, minRatio: 3.0 },
    { label: "black piece on light tile", fg: blackPiece, bg: state.lightTileTint, minRatio: 3.0 },
    { label: "white piece halo on light tile", fg: pieceShadowRim, bg: state.lightTileTint, minRatio: 3.0 },
    { label: "legal dot on light tile", fg: ink, bg: state.lightTileTint, minRatio: 3.0 },
  ];
}
