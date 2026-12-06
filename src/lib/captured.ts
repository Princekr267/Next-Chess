import type { Move } from "chess.js";
import type { PieceCode } from "@/components/chess/pieces";

export type CapturablePieceType = "q" | "r" | "b" | "n" | "p";

export interface CapturedGroup {
  type: CapturablePieceType;
  count: number;
  pieceCode: PieceCode;
}

export interface CaptureSummary {
  /** Enemy (black) pieces captured by White, ordered Q, R, B, N, P. */
  whiteCaptured: CapturedGroup[];
  /** Enemy (white) pieces captured by Black, ordered Q, R, B, N, P. */
  blackCaptured: CapturedGroup[];
  /** Sum of White pieces currently on the board (P=1, N=3, B=3, R=5, Q=9). */
  whiteMaterial: number;
  /** Sum of Black pieces currently on the board (P=1, N=3, B=3, R=5, Q=9). */
  blackMaterial: number;
  /** Positive when White is ahead, negative when Black is ahead, 0 when equal. */
  materialDiff: number;
  whiteAdvantage: number;
  blackAdvantage: number;
}

const PIECE_VALUES: Record<CapturablePieceType, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

const CAPTURE_ORDER: readonly CapturablePieceType[] = ["q", "r", "b", "n", "p"];

const STARTING_COUNTS: Record<CapturablePieceType, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const PIECE_NAMES: Record<CapturablePieceType, { singular: string; plural: string }> = {
  q: { singular: "queen", plural: "queens" },
  r: { singular: "rook", plural: "rooks" },
  b: { singular: "bishop", plural: "bishops" },
  n: { singular: "knight", plural: "knights" },
  p: { singular: "pawn", plural: "pawns" },
};

function emptyCounts(): Record<CapturablePieceType, number> {
  return { q: 0, r: 0, b: 0, n: 0, p: 0 };
}

function isCapturablePieceType(v: unknown): v is CapturablePieceType {
  return v === "q" || v === "r" || v === "b" || v === "n" || v === "p";
}

function fenPlyCount(fen: string): number {
  const parts = fen.trim().split(/\s+/);
  const fullmove = parseInt(parts[5] ?? "1", 10) || 1;
  const turn = parts[1] === "b" ? 1 : 0;
  return Math.max(0, (fullmove - 1) * 2 + turn);
}

/**
 * Counts White and Black non-king pieces currently on the board from a FEN string.
 */
export function parseBoardMaterial(fen: string): {
  whiteCounts: Record<CapturablePieceType, number>;
  blackCounts: Record<CapturablePieceType, number>;
  whiteMaterial: number;
  blackMaterial: number;
} {
  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();
  const placement = fen.trim().split(/\s+/)[0] ?? "";

  for (const ch of placement) {
    if (ch === "/" || (ch >= "1" && ch <= "8")) continue;
    const lower = ch.toLowerCase();
    if (lower === "q" || lower === "r" || lower === "b" || lower === "n" || lower === "p") {
      if (ch === lower) {
        blackCounts[lower] += 1;
      } else {
        whiteCounts[lower] += 1;
      }
    }
  }

  let whiteMaterial = 0;
  let blackMaterial = 0;
  for (const type of CAPTURE_ORDER) {
    whiteMaterial += whiteCounts[type] * PIECE_VALUES[type];
    blackMaterial += blackCounts[type] * PIECE_VALUES[type];
  }

  return { whiteCounts, blackCounts, whiteMaterial, blackMaterial };
}

function toCapturedGroups(
  counts: Record<CapturablePieceType, number>,
  capturedColor: "w" | "b",
): CapturedGroup[] {
  const groups: CapturedGroup[] = [];
  for (const type of CAPTURE_ORDER) {
    const count = counts[type];
    if (count > 0) {
      groups.push({
        type,
        count,
        pieceCode: `${capturedColor}${type.toUpperCase()}` as PieceCode,
      });
    }
  }
  return groups;
}

/**
 * Fallback capture estimation from FEN alone when full move history is unavailable
 * (e.g. after reloading a room midpoint without client history). Adjusts pawn losses
 * for extra promoted pieces currently on the board.
 */
export function estimateCapturedCountsFromBoard(
  boardCounts: Record<CapturablePieceType, number>,
): Record<CapturablePieceType, number> {
  const missing = emptyCounts();
  let extraPromoted = 0;

  for (const type of ["q", "r", "b", "n"] as const) {
    const diff = STARTING_COUNTS[type] - boardCounts[type];
    if (diff >= 0) {
      missing[type] = diff;
    } else {
      extraPromoted += -diff;
    }
  }

  missing.p = Math.max(0, STARTING_COUNTS.p - boardCounts.p - extraPromoted);
  return missing;
}

/**
 * Pure capture & material summary computed solely from the current FEN and optional
 * `game.history({ verbose: true })`. Never stores incremental state so undo/takeback stay exact.
 */
export function computeCaptureSummary(
  fen: string,
  verboseHistory?: readonly Pick<Move, "color" | "captured">[],
): CaptureSummary {
  const { whiteCounts, blackCounts, whiteMaterial, blackMaterial } = parseBoardMaterial(fen);
  const materialDiff = whiteMaterial - blackMaterial;

  let whiteCapturedCounts: Record<CapturablePieceType, number>;
  let blackCapturedCounts: Record<CapturablePieceType, number>;

  const hasCompleteHistory =
    Array.isArray(verboseHistory) && verboseHistory.length === fenPlyCount(fen);

  if (hasCompleteHistory) {
    whiteCapturedCounts = emptyCounts();
    blackCapturedCounts = emptyCounts();
    for (const move of verboseHistory) {
      const cap: unknown = move.captured;
      if (isCapturablePieceType(cap)) {
        if (move.color === "w") {
          whiteCapturedCounts[cap] += 1;
        } else {
          blackCapturedCounts[cap] += 1;
        }
      }
    }
  } else {
    whiteCapturedCounts = estimateCapturedCountsFromBoard(blackCounts);
    blackCapturedCounts = estimateCapturedCountsFromBoard(whiteCounts);
  }

  return {
    whiteCaptured: toCapturedGroups(whiteCapturedCounts, "b"),
    blackCaptured: toCapturedGroups(blackCapturedCounts, "w"),
    whiteMaterial,
    blackMaterial,
    materialDiff,
    whiteAdvantage: materialDiff > 0 ? materialDiff : 0,
    blackAdvantage: materialDiff < 0 ? -materialDiff : 0,
  };
}

/**
 * Accessible description such as `"White captures: 1 queen, 2 pawns, +11 material"`.
 */
export function formatCaptureAriaLabel(
  sideName: string,
  captured: readonly CapturedGroup[],
  advantage: number,
): string {
  const parts = captured.map((group) => {
    const names = PIECE_NAMES[group.type];
    return `${group.count} ${group.count === 1 ? names.singular : names.plural}`;
  });
  if (advantage > 0) {
    parts.push(`+${advantage} material`);
  }
  if (parts.length === 0) {
    return `${sideName}: no captures`;
  }
  return `${sideName} captures: ${parts.join(", ")}`;
}
