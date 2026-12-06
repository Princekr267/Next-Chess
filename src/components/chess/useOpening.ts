"use client";

import { useEffect, useMemo, useState } from "react";
import {
  OPENING_MAX_LOOKUP_PLY,
  STANDARD_START_EPD,
  getOpening,
  loadOpenings,
  resolveOpeningFromMoves,
  toOpeningKey,
  type OpeningInfo,
  type OpeningsMap,
} from "@/lib/openings";

/**
 * Tracks the current chess opening from the move sequence (or mid-game FEN fallback).
 * - Dynamically imports `openings.json` only after the first move (`sanMoves.length > 0` or non-start FEN).
 * - Stops recomputing once ply passes `OPENING_MAX_LOOKUP_PLY` (keeps the last known opening).
 * - Automatically restores prior opening names on undo / takeback.
 */
export function useOpening(fen: string, sanMoves: readonly string[]): OpeningInfo | null {
  const [book, setBook] = useState<OpeningsMap | null>(null);

  const hasNonStartPosition = useMemo(() => {
    if (sanMoves.length > 0) return true;
    if (!fen) return false;
    return toOpeningKey(fen) !== STANDARD_START_EPD;
  }, [fen, sanMoves.length]);

  useEffect(() => {
    if (!hasNonStartPosition || book) return;
    let cancelled = false;
    loadOpenings()
      .then((loaded) => {
        if (!cancelled) setBook(loaded);
      })
      .catch(() => {
        // Opening name is non-critical display metadata; fail silently.
      });
    return () => {
      cancelled = true;
    };
  }, [hasNonStartPosition, book]);

  // Freeze prefix key at OPENING_MAX_LOOKUP_PLY so moves 41+ do zero lookup work.
  const openingPrefixKey = useMemo(
    () => sanMoves.slice(0, OPENING_MAX_LOOKUP_PLY).join("\u0001"),
    [sanMoves],
  );

  return useMemo(() => {
    if (!book || !hasNonStartPosition) return null;
    if (openingPrefixKey.length > 0) {
      return resolveOpeningFromMoves(openingPrefixKey.split("\u0001"), book);
    }
    return getOpening(fen, book);
  }, [book, hasNonStartPosition, openingPrefixKey, fen]);
}
