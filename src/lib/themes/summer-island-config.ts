/**
 * Pure color tokens, sky gradient interpolation helpers, and scripted legal
 * opening sequence for the Summer full-bleed 3D Staunton chess hero.
 * Kept under `src/lib/themes/` so component files stay free of raw hex literals
 * (enforced by `no-hex-in-components.test.ts`).
 */

export const SUMMER_SKY_MORNING = [
  "#78d1d4",
  "#b4e4df",
  "#f9ebd2",
  "#f7d7a8",
] as const;

export const SUMMER_SKY_GOLDEN = [
  "#7ec5cc",
  "#eed1b1",
  "#f9c394",
  "#ee9d82",
] as const;

export const SUMMER_CHESS_COLORS = {
  // Architectural travertine / limestone pedestal
  plinthTop: 0xf1e3c9,
  plinthSide: 0xd9bf9a,
  brassTrim: 0xc9a25e,
  // Board frame & inlaid squares (warm sand + deep coastal slate-teal)
  boardFrame: 0x4e3524,
  boardFrameHex: "#4e3524",
  boardCoordHex: "#e6cfa8",
  boardLightHex: "#f3e6ce",
  boardDarkHex: "#245d68",
  // Staunton pieces: satin alabaster ivory vs deep coastal slate-teal
  pieceIvory: 0xf7f1e5,
  pieceTeal: 0x133c47,
  pieceFeltIvory: 0x265c66,
  pieceFeltTeal: 0x8fa8aa,
  // Calm architectural reflecting pool apron beneath pedestal
  waterDeep: 0x0d7686,
  waterShallow: 0x4ec4c8,
  waterGlint: 0xfff5d6,
  // Lighting (morning -> golden hour)
  lightMorning: 0xfff1d8,
  lightGolden: 0xffb672,
  rimMorning: 0xcdeef0,
  rimGolden: 0xffd2a8,
  hemiSkyMorning: 0xdaf2f3,
  hemiSkyGolden: 0xffd5ac,
  hemiGround: 0xe6c394,
  // Atmospheric dust motes & move landing ring
  moteTint: 0xfff3d1,
  rippleBrass: 0xe2bc72,
} as const;

export interface ScriptedChessMove {
  from: string; // algebraic square, e.g. "e2"
  to: string;   // algebraic square, e.g. "e4"
  piece: "p" | "n" | "b" | "r" | "q" | "k";
  side: "w" | "b";
}

/** Classic Italian Game opening played smoothly during Chapter 2 (board close-up). */
export const SCRIPTED_OPENING_MOVES: readonly ScriptedChessMove[] = [
  { from: "e2", to: "e4", piece: "p", side: "w" },
  { from: "e7", to: "e5", piece: "p", side: "b" },
  { from: "g1", to: "f3", piece: "n", side: "w" },
  { from: "b8", to: "c6", piece: "n", side: "b" },
  { from: "f1", to: "c4", piece: "b", side: "w" },
  { from: "f8", to: "c5", piece: "b", side: "b" },
] as const;

/** Converts algebraic square (e.g. "e4") to 0-indexed [file, rank] where a1 = [0, 0]. */
export function algebraicToCoords(sq: string): [number, number] {
  const file = sq.charCodeAt(0) - 97;
  const rank = parseInt(sq[1], 10) - 1;
  return [file, rank];
}

function parseHexChannel(hex: string, offset: number): number {
  return parseInt(hex.slice(offset, offset + 2), 16);
}

export function mixHexColors(a: string, b: string, t: number): string {
  const u = Math.min(1, Math.max(0, t));
  const ar = parseHexChannel(a, 1);
  const ag = parseHexChannel(a, 3);
  const ab = parseHexChannel(a, 5);
  const br = parseHexChannel(b, 1);
  const bg = parseHexChannel(b, 3);
  const bb = parseHexChannel(b, 5);

  const r = Math.round(ar + (br - ar) * u);
  const g = Math.round(ag + (bg - ag) * u);
  const bl = Math.round(ab + (bb - ab) * u);

  return (
    "#" +
    [r, g, bl].map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")
  );
}

/** Returns the 4 interpolated sky gradient stops at scroll progress `p` (0..1). */
export function interpolateSummerSky(p: number): [string, string, string, string] {
  return [
    mixHexColors(SUMMER_SKY_MORNING[0], SUMMER_SKY_GOLDEN[0], p),
    mixHexColors(SUMMER_SKY_MORNING[1], SUMMER_SKY_GOLDEN[1], p),
    mixHexColors(SUMMER_SKY_MORNING[2], SUMMER_SKY_GOLDEN[2], p),
    mixHexColors(SUMMER_SKY_MORNING[3], SUMMER_SKY_GOLDEN[3], p),
  ];
}

export function chapterIndexFromProgress(p: number): 0 | 1 | 2 {
  if (p < 0.3) return 0;
  if (p < 0.7) return 1;
  return 2;
}
