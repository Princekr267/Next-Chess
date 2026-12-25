import { useMemo } from "react";
import { Chess } from "chess.js";
import { PieceIcon } from "@/components/chess/pieces";
import { fenToBoardMap, INITIAL_SQUARES, isLightSquare } from "@/lib/landing-board";
import { getPlayerColorForPuzzle } from "@/lib/puzzles/catalog";
import type { PuzzleItem } from "@/lib/puzzles/types";

/** Small still board of the position to solve, seen from the solver's side. */
export function PuzzleThumb({ puzzle }: { puzzle: PuzzleItem }) {
  const pieces = useMemo(() => {
    const game = new Chess(puzzle.fen);
    try {
      const { setupMove: move } = puzzle;
      game.move({ from: move.slice(0, 2), to: move.slice(2, 4), promotion: move.slice(4, 5) || undefined });
    } catch {
      // The puzzle still opens without its first move.
    }
    return fenToBoardMap(game.fen());
  }, [puzzle]);
  const side = getPlayerColorForPuzzle(puzzle);
  const squares = side === "black" ? [...INITIAL_SQUARES].reverse() : INITIAL_SQUARES;

  return (
    <div
      role="img"
      aria-label={`Position to solve, ${side} to move`}
      className="grid aspect-square w-full grid-cols-8 overflow-hidden rounded-xl shadow-[0_12px_22px_-12px_var(--mk-cast)]"
    >
      {squares.map((square) => (
        <span
          key={square}
          className="flex aspect-square items-center justify-center"
          style={{ backgroundColor: isLightSquare(square) ? "var(--board-sq-light)" : "var(--board-sq-dark)" }}
        >
          {pieces[square] && <PieceIcon piece={pieces[square]} alt="" />}
        </span>
      ))}
    </div>
  );
}
