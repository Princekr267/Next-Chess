import { Chess, type PieceSymbol, type Square } from "chess.js";
import type { PuzzleItem } from "./types";

export type HintLevel = 1 | 2 | 3;

export const HINT_COOLDOWN_SECONDS: Record<HintLevel, number> = {
  1: 0,
  2: 15,
  3: 20,
};

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: "pawn",
  n: "knight",
  b: "bishop",
  r: "rook",
  q: "queen",
  k: "king",
};

const THEME_CONCEPT_HINTS: Record<string, string> = {
  fork: "Look for a move that attacks two valuable enemy pieces simultaneously.",
  pin: "Look for a way to pin an enemy piece to a more valuable piece behind it.",
  skewer: "Attack a high-value piece so that when it moves, you win the piece behind it.",
  discoveredAttack:
    "Moving one piece can uncover a hidden attack from a rook, bishop, or queen behind it.",
  doubleCheck:
    "Look for a move that delivers check with two pieces at once — the king will be forced to move.",
  backRankMate:
    "Check if the opponent's king is trapped behind its own pawns on the back rank.",
  mateIn1: "There is an immediate checkmate available on this turn.",
  mateIn2: "Look for a forcing check or threat that leads to checkmate in two moves.",
  mateIn3: "Calculate a forcing sequence that ends in checkmate.",
  sacrifice:
    "Consider giving up material temporarily to break open the opponent's king or win more back.",
  deflection:
    "Look for a way to lure a key defending piece away from what it is protecting.",
  attraction:
    "Can you force an enemy piece (especially the king) onto a vulnerable square?",
  hangingPiece: "Scan the board for an undefended or poorly defended enemy piece.",
  trappedPiece: "Look for an enemy piece that has no safe squares to retreat to.",
  xRayAttack: "Look for an attack that works through another piece along a rank, file, or diagonal.",
  promotion: "Look at how your advanced pawn can promote or create a decisive threat.",
};

export interface PuzzleHintContent {
  level: HintLevel;
  title: string;
  text: string;
  highlightSquare?: Square;
}

export function buildPuzzleHint(
  level: HintLevel,
  puzzle: PuzzleItem,
  currentFen: string,
  nextSolutionUci: string,
): PuzzleHintContent {
  if (level === 1) {
    const matchedTheme = puzzle.themes.find((t) => Boolean(THEME_CONCEPT_HINTS[t]));
    const text = matchedTheme
      ? THEME_CONCEPT_HINTS[matchedTheme]
      : "Look for forcing moves first: checks, captures, and direct threats against undefended pieces.";
    return {
      level: 1,
      title: "Hint 1 · Conceptual",
      text,
    };
  }

  const from = nextSolutionUci.slice(0, 2) as Square;
  const to = nextSolutionUci.slice(2, 4) as Square;
  const promotion = nextSolutionUci.slice(4, 5) || undefined;

  const game = new Chess(currentFen);
  const piece = game.get(from);
  const pieceName = piece ? PIECE_NAMES[piece.type] : "piece";

  let isCapture = false;
  let isCheck = false;
  try {
    const move = game.move({ from, to, promotion });
    if (move) {
      isCapture = Boolean(move.captured);
      isCheck = move.san.includes("+") || move.san.includes("#");
    }
  } catch {
    // Ignore probe errors
  }

  if (level === 2) {
    const actionCue = isCheck
      ? "deliver a forcing check"
      : isCapture
        ? "make a decisive capture"
        : "create an immediate tactical threat";
    return {
      level: 2,
      title: "Hint 2 · Positional",
      text: `Pay attention to your ${pieceName}. Look for a square where it can ${actionCue}.`,
      highlightSquare: from,
    };
  }

  return {
    level: 3,
    title: "Hint 3 · Move-Level",
    text: `Move your ${pieceName} from ${from.toUpperCase()} to ${to.toUpperCase()}${promotion ? ` (promote to ${PIECE_NAMES[promotion as PieceSymbol] ?? "queen"})` : ""}.`,
    highlightSquare: from,
  };
}
