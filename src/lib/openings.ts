import { Chess } from "chess.js";

export interface OpeningInfo {
  eco: string;
  name: string;
}

export type OpeningsMap = Record<string, OpeningInfo>;

export const OPENING_MAX_LOOKUP_PLY = 40;
export const STANDARD_START_EPD = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -";

let cachedOpenings: OpeningsMap | null = null;
let pendingOpeningsPromise: Promise<OpeningsMap> | null = null;

/**
 * Extracts the first 4 space-separated FEN fields (piece placement, active color,
 * castling availability, en-passant target) used to key transposition-invariant openings.
 */
export function toOpeningKey(fen: string): string {
  return fen.trim().split(/\s+/).slice(0, 4).join(" ");
}

/**
 * Lazily code-splits and loads `src/data/openings.json` via dynamic import.
 * Intended to be triggered only after the first move is played.
 */
export async function loadOpenings(): Promise<OpeningsMap> {
  if (cachedOpenings) return cachedOpenings;
  if (!pendingOpeningsPromise) {
    pendingOpeningsPromise = import("@/data/openings.json")
      .then((mod) => {
        const data = (mod.default ?? mod) as OpeningsMap;
        cachedOpenings = data;
        return data;
      })
      .catch((err) => {
        pendingOpeningsPromise = null;
        throw err;
      });
  }
  return pendingOpeningsPromise;
}

/**
 * Pure lookup for a single FEN position against the loaded opening book.
 * Never returns an opening for the starting position.
 */
export function getOpening(fen: string, book?: OpeningsMap | null): OpeningInfo | null {
  const source = book ?? cachedOpenings;
  if (!source || !fen) return null;
  const key = toOpeningKey(fen);
  if (!key || key === STANDARD_START_EPD) return null;
  return source[key] ?? null;
}

/**
 * Walks up to `OPENING_MAX_LOOKUP_PLY` SAN moves from the start position and returns
 * the deepest known opening along the line, retaining the last known opening after
 * leaving theory and restoring prior names automatically when moves are undone.
 */
export function resolveOpeningFromMoves(
  sanMoves: readonly string[],
  book?: OpeningsMap | null,
): OpeningInfo | null {
  const source = book ?? cachedOpenings;
  if (!source || sanMoves.length === 0) return null;

  const limit = Math.min(sanMoves.length, OPENING_MAX_LOOKUP_PLY);
  const chess = new Chess();
  let lastKnown: OpeningInfo | null = null;

  for (let i = 0; i < limit; i += 1) {
    try {
      chess.move(sanMoves[i]);
    } catch {
      break;
    }
    const found = getOpening(chess.fen(), source);
    if (found) {
      lastKnown = found;
    }
  }

  return lastKnown;
}
