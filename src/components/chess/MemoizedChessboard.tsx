"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { Chessboard } from "react-chessboard";
import type { Square } from "chess.js";
import { customPieces } from "./pieces";
import { darkSquareStyle, dropSquareStyle, lightSquareStyle } from "./board-styles";
import { BoardWithCoordinates } from "./BoardWithCoordinates";
import { CheckCrackOverlay } from "@/components/festive/CheckCrackOverlay";

export type PieceDropArgs = {
  piece: { isSparePiece: boolean; position: string; pieceType: string };
  sourceSquare: string;
  targetSquare: string | null;
};

export type SquareClickArgs = {
  square: string;
};

interface MemoizedChessboardProps {
  boardId: string;
  position: string;
  orientation: "white" | "black";
  squareStyles: Record<string, React.CSSProperties>;
  animationDurationInMs?: number;
  wrapperStyle?: React.CSSProperties;
  containerRef?: React.RefObject<HTMLDivElement | null>;
  /** Checked king square for seasonal check-crack SVG overlay (never re-renders Chessboard). */
  checkedKingSquare?: Square | null;
  checkTriggerKey?: string;
  onPieceDrop: (args: PieceDropArgs) => boolean;
  onSquareClick: (args: SquareClickArgs) => void;
}

const PureChessboard = React.memo(function PureChessboard({
  options,
}: {
  options: React.ComponentProps<typeof Chessboard>["options"];
}) {
  return <Chessboard options={options} />;
});

const STATIC_BOARD_STYLE: React.CSSProperties = {
  borderRadius: "8px",
  boxShadow: "inset 0 0 8px rgba(0,0,0,0.6), 0 4px 18px rgba(0,0,0,0.45)",
  overflow: "hidden",
  aspectRatio: "1 / 1",
  touchAction: "none",
};

/**
 * Memoized board wrapper that prevents unrelated settings or UI state changes
 * from re-rendering `<Chessboard>` while preserving fresh move/click closures.
 */
export const MemoizedChessboard = React.memo(function MemoizedChessboard({
  boardId,
  position,
  orientation,
  squareStyles,
  animationDurationInMs = 180,
  wrapperStyle,
  containerRef,
  checkedKingSquare = null,
  checkTriggerKey,
  onPieceDrop,
  onSquareClick,
}: MemoizedChessboardProps) {
  const dropHandlerRef = useRef(onPieceDrop);
  const clickHandlerRef = useRef(onSquareClick);

  useEffect(() => {
    dropHandlerRef.current = onPieceDrop;
    clickHandlerRef.current = onSquareClick;
  }, [onPieceDrop, onSquareClick]);

  const stableOnPieceDrop = useCallback(
    (args: PieceDropArgs) => dropHandlerRef.current(args),
    [],
  );

  const stableOnSquareClick = useCallback(
    (args: SquareClickArgs) => clickHandlerRef.current(args),
    [],
  );

  const mergedWrapperStyle = useMemo<React.CSSProperties>(
    () => ({ margin: "0 auto", ...wrapperStyle }),
    [wrapperStyle],
  );

  const options = useMemo(
    () => ({
      id: boardId,
      position,
      boardOrientation: orientation,
      onPieceDrop: stableOnPieceDrop,
      onSquareClick: stableOnSquareClick,
      squareStyles,
      pieces: customPieces,
      boardStyle: STATIC_BOARD_STYLE,
      darkSquareStyle,
      lightSquareStyle,
      dropSquareStyle,
      animationDurationInMs,
      showNotation: false,
    }),
    [
      animationDurationInMs,
      boardId,
      orientation,
      position,
      squareStyles,
      stableOnPieceDrop,
      stableOnSquareClick,
    ],
  );

  return (
    <div
      ref={containerRef}
      className="w-full shrink-0 touch-none select-none"
      style={mergedWrapperStyle}
    >
      <BoardWithCoordinates orientation={orientation}>
        <PureChessboard options={options} />
        <CheckCrackOverlay
          kingSquare={checkedKingSquare}
          orientation={orientation}
          triggerKey={checkTriggerKey}
        />
      </BoardWithCoordinates>
    </div>
  );
});
