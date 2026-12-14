import React from "react";
import { Chess, Square } from "chess.js";
import type { HintRevealMode } from "@/lib/game-settings";

export interface BuildSquareStylesOptions {
  showLegalMoves?: boolean;
  lastMove?: { from: string; to: string } | null;
  hintMove?: { from: string; to: string } | null;
  hintReveal?: HintRevealMode;
}

export const darkSquareStyle: React.CSSProperties = {
  backgroundColor: "var(--board-sq-dark, #4a3828)",
  backgroundImage:
    "linear-gradient(145deg, var(--board-sq-dark-accent, rgba(88, 66, 50, 0.3)) 0%, transparent 70%)",
  boxShadow: "inset 0 0 0 1px rgba(0, 0, 0, 0.15)",
};

export const lightSquareStyle: React.CSSProperties = {
  backgroundColor: "var(--board-sq-light, #e8dcc8)",
  backgroundImage:
    "linear-gradient(145deg, var(--board-sq-light-accent, rgba(255, 255, 255, 0.28)) 0%, transparent 75%)",
  boxShadow: "inset 0 0 0 1px rgba(190, 168, 138, 0.16)",
};

export const dropSquareStyle: React.CSSProperties = {
  boxShadow:
    "inset 0 0 0 3px var(--board-drop-ring, #d97724), inset 0 0 10px rgba(201, 138, 44, 0.35)",
};

export function getDarkNotationStyle(isMobile: boolean): React.CSSProperties {
  return {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    color: "var(--board-notation-dark, rgba(223, 210, 188, 0.65))",
    fontWeight: 700,
    fontSize: isMobile ? "9px" : "11px",
    fontFamily: "inherit",
    userSelect: "none",
  };
}

export function getLightNotationStyle(isMobile: boolean): React.CSSProperties {
  return {
    position: "absolute",
    top: 0,
    left: 0,
    width: "100%",
    height: "100%",
    pointerEvents: "none",
    color: "var(--board-notation-light, rgba(58, 43, 34, 0.75))",
    fontWeight: 700,
    fontSize: isMobile ? "9px" : "11px",
    fontFamily: "inherit",
    userSelect: "none",
  };
}

export function buildSquareStyles(
  selectedSquare: Square | null,
  game: Chess,
  pendingPromotion?: { from: string; to: string } | null,
  options: BuildSquareStylesOptions = {}
): Record<string, React.CSSProperties> {
  const {
    showLegalMoves = true,
    lastMove = null,
    hintMove = null,
    hintReveal = "move",
  } = options;
  const styles: Record<string, React.CSSProperties> = {};

  if (lastMove) {
    const lastMoveStyle: React.CSSProperties = {
      backgroundColor: "var(--board-last-move, rgba(245, 158, 11, 0.24))",
      boxShadow: "var(--board-last-move-ring, none)",
    };
    styles[lastMove.from] = lastMoveStyle;
    styles[lastMove.to] = lastMoveStyle;
  }

  if (pendingPromotion) {
    styles[pendingPromotion.from] = {
      backgroundColor: "rgba(245, 158, 11, 0.45)",
      boxShadow: "inset 0 0 0 2px #f59e0b",
    };
    styles[pendingPromotion.to] = {
      backgroundColor: "rgba(234, 179, 8, 0.55)",
      boxShadow: "inset 0 0 0 3px #fbbf24, 0 0 12px rgba(251, 191, 36, 0.6)",
    };
    return styles;
  }

  if (selectedSquare) {
    styles[selectedSquare] = {
      backgroundColor: "var(--board-selected, rgba(30, 144, 255, 0.4))",
      boxShadow: "var(--board-selected-ring, none)",
    };

    if (showLegalMoves) {
      const legalMoves = game.moves({
        square: selectedSquare,
        verbose: true,
      });

      for (const move of legalMoves) {
        const isCapture = move.captured != null;

        styles[move.to] = {
          background: isCapture
            ? "var(--board-legal-capture, radial-gradient(circle, transparent 55%, rgba(220, 20, 60, 0.55) 55%))"
            : "var(--board-legal-dot, radial-gradient(circle, rgba(0, 0, 0, 0.3) 20%, transparent 20%))",
          borderRadius: "50%",
        };
      }
    }
  }

  if (hintMove) {
    styles[hintMove.from] = {
      backgroundColor: "rgba(16, 185, 129, 0.45)",
      boxShadow: "inset 0 0 0 2px #10b981",
    };
    if (hintReveal === "move") {
      styles[hintMove.to] = {
        backgroundColor: "rgba(16, 185, 129, 0.6)",
        boxShadow: "inset 0 0 0 3px #34d399",
      };
    }
  }

  return styles;
}
