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
  backgroundColor: "var(--board-sq-dark)",
  backgroundImage:
    "linear-gradient(145deg, var(--board-sq-dark-accent) 0%, transparent 70%)",
  boxShadow: "inset 0 0 0 1px var(--board-sq-dark-edge)",
};

export const lightSquareStyle: React.CSSProperties = {
  backgroundColor: "var(--board-sq-light)",
  backgroundImage:
    "linear-gradient(145deg, var(--board-sq-light-accent) 0%, transparent 75%)",
  boxShadow: "inset 0 0 0 1px var(--board-sq-light-edge)",
};

export const dropSquareStyle: React.CSSProperties = {
  boxShadow:
    "inset 0 0 0 3px var(--board-drop-ring), inset 0 0 10px var(--board-drop-glow)",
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
      boxShadow: "inset 0 0 0 2px var(--board-hint-piece)",
    };
    styles[pendingPromotion.to] = {
      backgroundColor: "rgba(234, 179, 8, 0.55)",
      boxShadow:
        "inset 0 0 0 3px var(--board-hint-from), 0 0 12px var(--board-hint-from-glow)",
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
      boxShadow: "inset 0 0 0 2px var(--board-legal-best)",
    };
    if (hintReveal === "move") {
      styles[hintMove.to] = {
        backgroundColor: "rgba(16, 185, 129, 0.6)",
        boxShadow: "inset 0 0 0 3px var(--board-legal-best-glow)",
      };
    }
  }

  return styles;
}
