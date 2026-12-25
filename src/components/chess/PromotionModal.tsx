"use client";

import React, { useEffect } from "react";
import { X } from "lucide-react";
import { PieceIcon, type PieceCode } from "./pieces";
import { OverlayDialog } from "@/components/ui/OverlayPortal";

export type PromotionPiece = "q" | "r" | "b" | "n";

interface PromotionModalProps {
  isOpen: boolean;
  color: "w" | "b";
  fromSquare: string;
  toSquare: string;
  onSelectPiece: (piece: PromotionPiece) => void;
  onCancel: () => void;
}

interface PieceOption {
  type: PromotionPiece;
  label: string;
  hotkey: string;
  points: string;
  getPieceCode: (color: "w" | "b") => PieceCode;
  description: string;
}

const PROMOTION_OPTIONS: PieceOption[] = [
  {
    type: "q",
    label: "Queen",
    hotkey: "Q",
    points: "9 pts",
    getPieceCode: (c) => (c === "w" ? "wQ" : "bQ"),
    description: "Most powerful piece",
  },
  {
    type: "n",
    label: "Knight",
    hotkey: "N",
    points: "3 pts",
    getPieceCode: (c) => (c === "w" ? "wN" : "bN"),
    description: "Jumps over pieces",
  },
  {
    type: "r",
    label: "Rook",
    hotkey: "R",
    points: "5 pts",
    getPieceCode: (c) => (c === "w" ? "wR" : "bR"),
    description: "Ranks & files powerhouse",
  },
  {
    type: "b",
    label: "Bishop",
    hotkey: "B",
    points: "3 pts",
    getPieceCode: (c) => (c === "w" ? "wB" : "bB"),
    description: "Long-range diagonal attacker",
  },
];

export function PromotionModal({
  isOpen,
  color,
  fromSquare,
  toSquare,
  onSelectPiece,
  onCancel,
}: PromotionModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    function handleKeyDown(e: KeyboardEvent) {
      const key = e.key.toLowerCase();
      if (key === "q" || key === "1") {
        e.preventDefault();
        onSelectPiece("q");
      } else if (key === "n" || key === "2") {
        e.preventDefault();
        onSelectPiece("n");
      } else if (key === "r" || key === "3") {
        e.preventDefault();
        onSelectPiece("r");
      } else if (key === "b" || key === "4") {
        e.preventDefault();
        onSelectPiece("b");
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onSelectPiece]);

  if (!isOpen) return null;

  const colorLabel = color === "w" ? "White" : "Black";

  return (
    <OverlayDialog
      isOpen={isOpen}
      onClose={onCancel}
      ariaLabel="Select Promotion Piece"
      layoutClassName="open:flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4 animate-in fade-in duration-150 motion-reduce:animate-none"
    >
      <div
        className="camp-card-canvas relative w-full max-w-md p-5 sm:p-6 text-center animate-in zoom-in-95 duration-150 motion-reduce:animate-none rounded-2xl"
        style={{
          boxShadow:
            "0 20px 50px rgba(0,0,0,0.7), inset -4px -4px 12px rgba(0,0,0,0.12), inset 4px 4px 12px rgba(255,255,255,0.7)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onCancel}
          className="clay-chip absolute top-3 right-3 flex h-11 w-11 items-center justify-center"
          title="Cancel Promotion (Esc)"
          aria-label="Cancel promotion"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex items-center justify-center gap-2 mb-1.5">
          <span
            className={`camp-badge text-[11px] px-2.5 py-0.5 ${
              color === "w" ? "camp-badge-yellow" : "camp-badge-slate"
            }`}
          >
            ♟ Pawn Promotion
          </span>
        </div>

        <h3 className="text-lg sm:text-xl font-black text-[var(--mk-ink)] tracking-tight">
          Select Promotion Piece
        </h3>
        <p className="text-xs text-[var(--mk-ink-soft)] mb-4 font-medium">
          {colorLabel} pawn advances{" "}
          <strong className="text-[var(--mk-ink)] font-bold uppercase">
            {fromSquare} → {toSquare}
          </strong>
          . Choose your new piece:
        </p>

        {/* Piece Selection Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3 mb-4">
          {PROMOTION_OPTIONS.map((option) => (
            <button
              key={option.type}
              type="button"
              onClick={() => onSelectPiece(option.type)}
              className="clay-chip relative flex flex-col items-center justify-between p-3 text-center select-none cursor-pointer hover:brightness-105"
            >
              {/* Hotkey Indicator */}
              <span className="absolute top-1.5 right-1.5 camp-badge !px-1.5 !py-0 text-[10px]">
                {option.hotkey}
              </span>

              {/* Piece Image */}
              <div className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center my-1">
                <PieceIcon
                  piece={option.getPieceCode(color)}
                  size="100%"
                  alt={`${colorLabel} ${option.label}`}
                  className="drop-shadow-md"
                />
              </div>

              {/* Label & Value */}
              <div className="w-full mt-1">
                <div className="text-xs sm:text-sm font-black text-[var(--mk-ink)]">
                  {option.label}
                </div>
                <div className="text-[10px] font-bold text-[var(--mk-ink-soft)]">
                  {option.points}
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Footer / Cancel */}
        <div className="flex items-center justify-between pt-2 border-t border-amber-900/10 text-xs">
          <span className="text-[11px] text-gray-500 hidden sm:inline">
            Tip: Press <kbd className="px-1 py-0.5 rounded bg-gray-200 text-gray-800 font-mono text-[10px]">Q</kbd>, <kbd className="px-1 py-0.5 rounded bg-gray-200 text-gray-800 font-mono text-[10px]">N</kbd>, <kbd className="px-1 py-0.5 rounded bg-gray-200 text-gray-800 font-mono text-[10px]">R</kbd>, <kbd className="px-1 py-0.5 rounded bg-gray-200 text-gray-800 font-mono text-[10px]">B</kbd>
          </span>
          <button
            type="button"
            onClick={onCancel}
            className="camp-btn camp-btn-slate text-xs py-1.5 px-3 font-black shadow-[1px_1px_0px_rgba(var(--shadow-hue),0.75)] ml-auto"
          >
            Cancel Move (Esc)
          </button>
        </div>
      </div>
    </OverlayDialog>
  );
}
