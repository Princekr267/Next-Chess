import { LANDING_BOT_TIERS } from "@/lib/landing-content";
import { clamp01, segmentProgress } from "@/lib/scroll/math";

/** Angle bounds of the 5-notch brass chess clock dial (degrees). */
export const CLOCK_NOTCH_ANGLES = [-60, -30, 0, 30, 60] as const;

export const CLOCK_DIAL_NOTCHES = LANDING_BOT_TIERS.map((tier, idx) => ({
  ...tier,
  angleDeg: CLOCK_NOTCH_ANGLES[idx] ?? 0,
}));

/**
 * Pure needle angle (degrees) for the Hearth wooden clock dial from story progress `P`.
 * Sweeps across the 5 `DIFFICULTY_CONFIGS` notches during Chapter 2 (`0.30 <= P <= 0.70`).
 */
export function needleAngleFromProgress(p: number): number {
  const local = segmentProgress(p, 0.3, 0.7);
  return CLOCK_NOTCH_ANGLES[0] + local * (CLOCK_NOTCH_ANGLES[4] - CLOCK_NOTCH_ANGLES[0]);
}

/** Nearest notch index (0..4) for the current clock needle progress. */
export function activeClockNotchIndex(p: number): number {
  const local = segmentProgress(p, 0.3, 0.7);
  return Math.min(4, Math.max(0, Math.round(local * 4)));
}

/** Board rotation degrees (0..180) demonstrating face-to-face pass & play during P 0.70..0.82. */
export function boardFlipDegrees(p: number): number {
  return segmentProgress(p, 0.7, 0.82) * 180;
}

export const EXAMPLE_ROOM_CODE = "H7K4M2";

/**
 * Staggered letterpress `rotateX` flip progress (0 = edge-on hidden, 1 = face-up)
 * for each of the 6 example room-code tiles across P 0.80..0.96.
 */
export function tileFlipProgress(p: number, tileIndex: number, totalTiles = 6): number {
  const spanStart = 0.8;
  const spanEnd = 0.96;
  const windowSize = 0.05;
  const step = totalTiles > 1 ? (spanEnd - spanStart - windowSize) / (totalTiles - 1) : 0;
  const start = spanStart + Math.max(0, tileIndex) * step;
  return segmentProgress(p, start, start + windowSize);
}

/** Public-domain Paul Morphy vs. Duke Karl of Brunswick & Count Isouard (Paris, 1858). */
export const OPERA_GAME_META = {
  title: "The Opera Game",
  players: "Paul Morphy vs. Duke of Brunswick & Count Isouard",
  year: "1858 · Paris",
  result: "1–0 (Checkmate in 17)",
} as const;

export const OPERA_GAME_PGN =
  "1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8#";

export interface OperaGameFrame {
  ply: number;
  move: string;
  fen: string;
}

/** Precomputed, verified FEN frames for every ply (0..33) — zero engine needed. */
export const OPERA_GAME_FRAMES: readonly OperaGameFrame[] = [
  { ply: 0, move: "", fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1" },
  { ply: 1, move: "e4", fen: "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1" },
  { ply: 2, move: "e5", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2" },
  { ply: 3, move: "Nf3", fen: "rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2" },
  { ply: 4, move: "d6", fen: "rnbqkbnr/ppp2ppp/3p4/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3" },
  { ply: 5, move: "d4", fen: "rnbqkbnr/ppp2ppp/3p4/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 3" },
  { ply: 6, move: "Bg4", fen: "rn1qkbnr/ppp2ppp/3p4/4p3/3PP1b1/5N2/PPP2PPP/RNBQKB1R w KQkq - 1 4" },
  { ply: 7, move: "dxe5", fen: "rn1qkbnr/ppp2ppp/3p4/4P3/4P1b1/5N2/PPP2PPP/RNBQKB1R b KQkq - 0 4" },
  { ply: 8, move: "Bxf3", fen: "rn1qkbnr/ppp2ppp/3p4/4P3/4P3/5b2/PPP2PPP/RNBQKB1R w KQkq - 0 5" },
  { ply: 9, move: "Qxf3", fen: "rn1qkbnr/ppp2ppp/3p4/4P3/4P3/5Q2/PPP2PPP/RNB1KB1R b KQkq - 0 5" },
  { ply: 10, move: "dxe5", fen: "rn1qkbnr/ppp2ppp/8/4p3/4P3/5Q2/PPP2PPP/RNB1KB1R w KQkq - 0 6" },
  { ply: 11, move: "Bc4", fen: "rn1qkbnr/ppp2ppp/8/4p3/2B1P3/5Q2/PPP2PPP/RNB1K2R b KQkq - 1 6" },
  { ply: 12, move: "Nf6", fen: "rn1qkb1r/ppp2ppp/5n2/4p3/2B1P3/5Q2/PPP2PPP/RNB1K2R w KQkq - 2 7" },
  { ply: 13, move: "Qb3", fen: "rn1qkb1r/ppp2ppp/5n2/4p3/2B1P3/1Q6/PPP2PPP/RNB1K2R b KQkq - 3 7" },
  { ply: 14, move: "Qe7", fen: "rn2kb1r/ppp1qppp/5n2/4p3/2B1P3/1Q6/PPP2PPP/RNB1K2R w KQkq - 4 8" },
  { ply: 15, move: "Nc3", fen: "rn2kb1r/ppp1qppp/5n2/4p3/2B1P3/1QN5/PPP2PPP/R1B1K2R b KQkq - 5 8" },
  { ply: 16, move: "c6", fen: "rn2kb1r/pp2qppp/2p2n2/4p3/2B1P3/1QN5/PPP2PPP/R1B1K2R w KQkq - 0 9" },
  { ply: 17, move: "Bg5", fen: "rn2kb1r/pp2qppp/2p2n2/4p1B1/2B1P3/1QN5/PPP2PPP/R3K2R b KQkq - 1 9" },
  { ply: 18, move: "b5", fen: "rn2kb1r/p3qppp/2p2n2/1p2p1B1/2B1P3/1QN5/PPP2PPP/R3K2R w KQkq - 0 10" },
  { ply: 19, move: "Nxb5", fen: "rn2kb1r/p3qppp/2p2n2/1N2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 10" },
  { ply: 20, move: "cxb5", fen: "rn2kb1r/p3qppp/5n2/1p2p1B1/2B1P3/1Q6/PPP2PPP/R3K2R w KQkq - 0 11" },
  { ply: 21, move: "Bxb5+", fen: "rn2kb1r/p3qppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/R3K2R b KQkq - 0 11" },
  { ply: 22, move: "Nbd7", fen: "r3kb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/R3K2R w KQkq - 1 12" },
  { ply: 23, move: "O-O-O", fen: "r3kb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R b kq - 2 12" },
  { ply: 24, move: "Rd8", fen: "3rkb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R w k - 3 13" },
  { ply: 25, move: "Rxd7", fen: "3rkb1r/p2Rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2K4R b k - 0 13" },
  { ply: 26, move: "Rxd7", fen: "4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2K4R w k - 0 14" },
  { ply: 27, move: "Rd1", fen: "4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 1 14" },
  { ply: 28, move: "Qe6", fen: "4kb1r/p2r1ppp/4qn2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 2 15" },
  { ply: 29, move: "Bxd7+", fen: "4kb1r/p2B1ppp/4qn2/4p1B1/4P3/1Q6/PPP2PPP/2KR4 b k - 0 15" },
  { ply: 30, move: "Nxd7", fen: "4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16" },
  { ply: 31, move: "Qb8+", fen: "1Q2kb1r/p2n1ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 b k - 1 16" },
  { ply: 32, move: "Nxb8", fen: "1n2kb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2KR4 w k - 0 17" },
  { ply: 33, move: "Rd8#", fen: "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17" },
];

/** Maps scroll progress `p` (0..1) inside the scorebook section to an Opera Game ply index. */
export function scorebookRevealIndex(
  p: number,
  totalPlies = OPERA_GAME_FRAMES.length - 1,
): number {
  return Math.round(clamp01(p) * Math.max(0, totalPlies));
}
