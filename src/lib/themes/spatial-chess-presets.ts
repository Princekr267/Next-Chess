import type { ScriptedChessMove } from "./summer-island-config";

export type SpatialWeatherKind = "dust" | "snow" | "rain";
export type SpatialSurfaceKind = "desk" | "ice" | "puddle";
export type SpatialThemeId = "classic" | "frost" | "monsoon";

export interface SpatialChapterCopy {
  id: string;
  label: string;
  headline: string;
  emphasis?: string;
  lead: string;
  ctaLabel?: string;
  ctaHref?: string;
}

export interface SpatialThemePreset {
  id: SpatialThemeId;
  surface: SpatialSurfaceKind;
  weather: SpatialWeatherKind;
  /** CSS sky/room backdrop gradient endpoints interpolated across P = 0..1 */
  bgStart: readonly [string, string, string];
  bgEnd: readonly [string, string, string];
  colors: {
    plinthTop: number;
    plinthSide: number;
    brassTrim: number;
    boardFrame: number;
    boardFrameHex: string;
    boardCoordHex: string;
    boardLightHex: string;
    boardDarkHex: string;
    pieceLight: number;
    pieceDark: number;
    feltLight: number;
    feltDark: number;
    surfaceDeep: number;
    surfaceEdge: number;
    surfaceGlint: number;
    lightStart: number;
    lightEnd: number;
    rimStart: number;
    rimEnd: number;
    hemiSkyStart: number;
    hemiSkyEnd: number;
    hemiGround: number;
    particleTint: number;
    rippleColor: number;
  };
  /** Camera positions for chapter 0 (overview), 1 (tactical close-up), 2 (heroic low angle) */
  cameraPositions: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ];
  cameraTargets: readonly [
    readonly [number, number, number],
    readonly [number, number, number],
    readonly [number, number, number],
  ];
  exposure: number;
  lightIntensities: { hemi: number; key: number; rim: number };
  moves: readonly ScriptedChessMove[];
  chapters: readonly [SpatialChapterCopy, SpatialChapterCopy, SpatialChapterCopy];
}

export const SPATIAL_THEME_PRESETS: Record<SpatialThemeId, SpatialThemePreset> = {
  classic: {
    id: "classic",
    surface: "desk",
    weather: "dust",
    bgStart: ["#2e1f12", "#20150c", "#120b06"],
    bgEnd: ["#26170b", "#180f08", "#0d0804"],
    colors: {
      plinthTop: 0x3b2616,
      plinthSide: 0x22150b,
      brassTrim: 0xcfa04c,
      boardFrame: 0x2a180d,
      boardFrameHex: "#2a180d",
      boardCoordHex: "#e6c785",
      boardLightHex: "#dfcaa4",
      boardDarkHex: "#4e2d18",
      pieceLight: 0xf1e4ca,
      pieceDark: 0x23160f,
      feltLight: 0x5c241f,
      feltDark: 0x9c7b43,
      surfaceDeep: 0x1a1009,
      surfaceEdge: 0x422a16,
      surfaceGlint: 0xf0c975,
      lightStart: 0xffd596,
      lightEnd: 0xffad59,
      rimStart: 0xd9a86c,
      rimEnd: 0xb8763e,
      hemiSkyStart: 0xffe4bc,
      hemiSkyEnd: 0xf5be82,
      hemiGround: 0x2c1b0e,
      particleTint: 0xffdf9e,
      rippleColor: 0xe6bc6a,
    },
    cameraPositions: [
      [0.4, 5.5, 11.2],
      [-2.8, 3.3, 5.6],
      [4.5, 2.35, 5.3],
    ],
    cameraTargets: [
      [0, 0.55, 0],
      [0.1, 0.65, -0.1],
      [0.1, 0.65, 0.1],
    ],
    exposure: 1.08,
    lightIntensities: { hemi: 1.15, key: 4.4, rim: 1.45 },
    // Morphy's Opera Game opening (Paris, 1858)
    moves: [
      { from: "e2", to: "e4", piece: "p", side: "w" },
      { from: "e7", to: "e5", piece: "p", side: "b" },
      { from: "g1", to: "f3", piece: "n", side: "w" },
      { from: "d7", to: "d6", piece: "p", side: "b" },
      { from: "d2", to: "d4", piece: "p", side: "w" },
      { from: "c8", to: "g4", piece: "b", side: "b" },
    ],
    chapters: [
      {
        id: "hearth-0",
        label: "The study desk",
        headline: "Make the first",
        emphasis: "Move.",
        lead: "A private walnut study lit by one brass lamp. Scroll to settle in or play below.",
        ctaLabel: "Spar vs Bot",
        ctaHref: "/play?mode=bot",
      },
      {
        id: "hearth-1",
        label: "The brass clock",
        headline: "Five calibrated Stockfish tiers.",
        lead: "An offline Web Worker engine inside your browser, from Beginner warmups to Expert endgame precision.",
        ctaLabel: "Choose difficulty",
        ctaHref: "/play?mode=bot",
      },
      {
        id: "hearth-2",
        label: "Scorebook & duels",
        headline: "Share a room code across the table.",
        lead: "Invite friends with a private 6-character code, or pass one board face-to-face and review every move in History.",
        ctaLabel: "Play a friend",
        ctaHref: "/play?mode=friend",
      },
    ],
  },
  frost: {
    id: "frost",
    surface: "ice",
    weather: "snow",
    bgStart: ["#263948", "#182632", "#0d151c"],
    bgEnd: ["#1c2d3b", "#13202a", "#091016"],
    colors: {
      plinthTop: 0xcfe0ec,
      plinthSide: 0x4b6a7d,
      brassTrim: 0xe6d4a3,
      boardFrame: 0x1d2c38,
      boardFrameHex: "#1d2c38",
      boardCoordHex: "#dce8f0",
      boardLightHex: "#e6eff5",
      boardDarkHex: "#315366",
      pieceLight: 0xf4f9fc,
      pieceDark: 0x182a36,
      feltLight: 0x4c829e,
      feltDark: 0xd0e2ed,
      surfaceDeep: 0x1d3444,
      surfaceEdge: 0x8bb6cc,
      surfaceGlint: 0xf5e4b0,
      lightStart: 0xe8f3fa,
      lightEnd: 0xffe4b8,
      rimStart: 0x9fd0e6,
      rimEnd: 0xf5d69a,
      hemiSkyStart: 0xd7eaf5,
      hemiSkyEnd: 0xc6deeb,
      hemiGround: 0x263947,
      particleTint: 0xf2f8fc,
      rippleColor: 0xf5e4b0,
    },
    cameraPositions: [
      [-0.28, 4.86, 10.35],
      [2.7, 3.1, 5.8],
      [-4.6, 2.35, 5.4],
    ],
    cameraTargets: [
      [0, 0.6, 0],
      [0, 0.68, -0.1],
      [-0.1, 0.62, 0.12],
    ],
    exposure: 1.02,
    lightIntensities: { hemi: 1.65, key: 3.5, rim: 1.85 },
    // Ruy Lopez opening
    moves: [
      { from: "e2", to: "e4", piece: "p", side: "w" },
      { from: "e7", to: "e5", piece: "p", side: "b" },
      { from: "g1", to: "f3", piece: "n", side: "w" },
      { from: "b8", to: "c6", piece: "n", side: "b" },
      { from: "f1", to: "b5", piece: "b", side: "w" },
      { from: "a7", to: "a6", piece: "p", side: "b" },
    ],
    chapters: [
      {
        id: "frost-0",
        label: "Winter window",
        headline: "Quiet glass. Clear",
        emphasis: "Position.",
        lead: "Cold slate outside, one warm amber light on the board. Scroll through the frost or start a live game below.",
        ctaLabel: "Play Stockfish",
        ctaHref: "/play?mode=bot",
      },
      {
        id: "frost-1",
        label: "Ice calibration",
        headline: "Every layer sharpens the game.",
        lead: "Five honest browser Stockfish tiers paired with instant move replay and turning-point analysis.",
        ctaLabel: "Challenge bot",
        ctaHref: "/play?mode=bot",
      },
      {
        id: "frost-2",
        label: "Two panes joined",
        headline: "Invite a challenger from across the room.",
        lead: "Create a private 6-character room with live clocks, takeback offers, and fair-play Elo tracking.",
        ctaLabel: "Duel a friend",
        ctaHref: "/play?mode=friend",
      },
    ],
  },
  monsoon: {
    id: "monsoon",
    surface: "puddle",
    weather: "rain",
    bgStart: ["#172d21", "#0f2017", "#08120c"],
    bgEnd: ["#1c2f22", "#112217", "#09130d"],
    colors: {
      plinthTop: 0x243b2d,
      plinthSide: 0x122219,
      brassTrim: 0xcfa442,
      boardFrame: 0x102017,
      boardFrameHex: "#102017",
      boardCoordHex: "#e0b95e",
      boardLightHex: "#d8e3d6",
      boardDarkHex: "#1f4933",
      pieceLight: 0xedf2eb,
      pieceDark: 0x11241a,
      feltLight: 0xc59b38,
      feltDark: 0x7ea089,
      surfaceDeep: 0x0b1710,
      surfaceEdge: 0x274d38,
      surfaceGlint: 0xe6be63,
      lightStart: 0xffe0a3,
      lightEnd: 0xffc66d,
      rimStart: 0x99cbb2,
      rimEnd: 0xd9a845,
      hemiSkyStart: 0x9bc4ac,
      hemiSkyEnd: 0xd9bd8a,
      hemiGround: 0x12241a,
      particleTint: 0xdae8df,
      rippleColor: 0xe0b95e,
    },
    cameraPositions: [
      [0.0, 5.1, 11.2],
      [-2.5, 2.95, 5.6],
      [4.7, 2.25, 5.2],
    ],
    cameraTargets: [
      [0, 0.55, 0],
      [0.05, 0.66, -0.1],
      [0.12, 0.62, 0.1],
    ],
    exposure: 1.06,
    lightIntensities: { hemi: 1.35, key: 3.9, rim: 1.65 },
    // Sicilian Defense opening
    moves: [
      { from: "e2", to: "e4", piece: "p", side: "w" },
      { from: "c7", to: "c5", piece: "p", side: "b" },
      { from: "g1", to: "f3", piece: "n", side: "w" },
      { from: "d7", to: "d6", piece: "p", side: "b" },
      { from: "d2", to: "d4", piece: "p", side: "w" },
      { from: "e7", to: "e6", piece: "p", side: "b" },
    ],
    chapters: [
      {
        id: "monsoon-0",
        label: "Rain on glass",
        headline: "Calm in the evening",
        emphasis: "Rain.",
        lead: "Wet leaves, warm lantern light, and rain on dark stone. Scroll to watch the storm open.",
        ctaLabel: "Spar vs Bot",
        ctaHref: "/play?mode=bot",
      },
      {
        id: "monsoon-1",
        label: "Downpour",
        headline: "Quiet focus through sharp tactics.",
        lead: "Play locally on one device or test yourself against five calibrated Stockfish strengths.",
        ctaLabel: "Play local",
        ctaHref: "/play?mode=local",
      },
      {
        id: "monsoon-2",
        label: "Golden clearing",
        headline: "Review every ripple in History.",
        lead: "Step through saved PGNs, inspect opening names, and trace turning points after every duel.",
        ctaLabel: "Duel a friend",
        ctaHref: "/play?mode=friend",
      },
    ],
  },
};
