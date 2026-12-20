/**
 * Pure starting-position snapshot & square metadata for the SSR `LandingBoard`.
 * Allows the hero chessboard to render instantly with zero CLS and zero JS bundle cost
 * before `chess.js` and `StockfishEngine` are lazily imported on user intent.
 */

export type PieceCode =
  | "wK" | "wQ" | "wR" | "wB" | "wN" | "wP"
  | "bK" | "bQ" | "bR" | "bB" | "bN" | "bP";

export const PIECE_GLYPHS: Readonly<Record<PieceCode, string>> = {
  wK: "\u265A\uFE0E",
  wQ: "\u265B\uFE0E",
  wR: "\u265C\uFE0E",
  wB: "\u265D\uFE0E",
  wN: "\u265E\uFE0E",
  wP: "\u265F\uFE0E",
  bK: "\u265A\uFE0E",
  bQ: "\u265B\uFE0E",
  bR: "\u265C\uFE0E",
  bB: "\u265D\uFE0E",
  bN: "\u265E\uFE0E",
  bP: "\u265F\uFE0E",
};

export const PIECE_NAMES: Readonly<Record<PieceCode, string>> = {
  wK: "White king",
  wQ: "White queen",
  wR: "White rook",
  wB: "White bishop",
  wN: "White knight",
  wP: "White pawn",
  bK: "Black king",
  bQ: "Black queen",
  bR: "Black rook",
  bB: "Black bishop",
  bN: "Black knight",
  bP: "Black pawn",
};

export const INITIAL_BOARD_MAP: Readonly<Record<string, PieceCode>> = {
  a8: "bR", b8: "bN", c8: "bB", d8: "bQ", e8: "bK", f8: "bB", g8: "bN", h8: "bR",
  a7: "bP", b7: "bP", c7: "bP", d7: "bP", e7: "bP", f7: "bP", g7: "bP", h7: "bP",
  a2: "wP", b2: "wP", c2: "wP", d2: "wP", e2: "wP", f2: "wP", g2: "wP", h2: "wP",
  a1: "wR", b1: "wN", c1: "wB", d1: "wQ", e1: "wK", f1: "wB", g1: "wN", h1: "wR",
};

export const BOARD_FILES = ["a", "b", "c", "d", "e", "f", "g", "h"] as const;
export const BOARD_RANKS = ["8", "7", "6", "5", "4", "3", "2", "1"] as const;

export const INITIAL_SQUARES: readonly string[] = BOARD_RANKS.flatMap((r) =>
  BOARD_FILES.map((f) => `${f}${r}`),
);

export function isLightSquare(square: string): boolean {
  const fileIdx = BOARD_FILES.indexOf(square[0] as (typeof BOARD_FILES)[number]);
  const rankNum = Number(square[1]);
  return (fileIdx + rankNum) % 2 === 1;
}

export function fenToBoardMap(fen: string): Record<string, PieceCode> {
  const out: Record<string, PieceCode> = {};
  const placement = fen.split(" ")[0] ?? "";
  const ranks = placement.split("/");
  ranks.forEach((row, rIdx) => {
    const rankNum = 8 - rIdx;
    let fileIdx = 0;
    for (const ch of row) {
      const digit = Number(ch);
      if (Number.isInteger(digit) && digit >= 1 && digit <= 8) {
        fileIdx += digit;
      } else {
        const isWhite = ch === ch.toUpperCase();
        const piece = `${isWhite ? "w" : "b"}${ch.toUpperCase()}` as PieceCode;
        const file = BOARD_FILES[fileIdx];
        if (file) {
          out[`${file}${rankNum}`] = piece;
        }
        fileIdx += 1;
      }
    }
  });
  return out;
}
