"use client";

import React from "react";
import { PieceIcon } from "./pieces";
import { formatCaptureAriaLabel, type CaptureSummary, type CapturedGroup } from "@/lib/captured";

interface CapturedPiecesProps {
  sideName: string;
  captured: CapturedGroup[];
  advantage: number;
  compact?: boolean;
  className?: string;
}

/**
 * Compact captured-piece row using the shared WebP `PieceIcon`.
 * Always stays on a single non-wrapping line so mobile viewports (>=320px) never overflow.
 */
export function CapturedPieces({
  sideName,
  captured,
  advantage,
  compact = false,
  className = "",
}: CapturedPiecesProps) {
  if (captured.length === 0 && advantage <= 0) {
    return null;
  }

  const totalIcons = captured.reduce((sum, g) => sum + g.count, 0);
  const useGroupedCount = compact ? totalIcons > 4 : totalIcons > 8;
  const iconSize = compact ? 14 : 16;
  const ariaLabel = formatCaptureAriaLabel(sideName, captured, advantage);

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`summer-captured-tray relative mt-0.5 inline-flex items-center gap-1.5 max-w-full flex-nowrap overflow-hidden min-w-0 leading-none ${className}`}
    >
      {totalIcons > 0 && (
        <span
          key={totalIcons}
          aria-hidden="true"
          className="summer-capture-ripple"
        />
      )}
      {captured.length > 0 && (
        <div className="inline-flex items-center gap-1 min-w-0 overflow-hidden flex-nowrap">
          {captured.map((group) => {
            const grouped = useGroupedCount || group.count > 4;
            if (grouped) {
              return (
                <span
                  key={group.pieceCode}
                  className="inline-flex items-center shrink-0"
                >
                  <PieceIcon piece={group.pieceCode} size={iconSize} alt="" />
                  {group.count > 1 && (
                    <span className="text-[10px] font-black text-amber-200/85 leading-none -ml-0.5 tabular-nums">
                      ×{group.count}
                    </span>
                  )}
                </span>
              );
            }

            return (
              <span
                key={group.pieceCode}
                className="inline-flex items-center -space-x-1.5 shrink-0"
              >
                {Array.from({ length: group.count }).map((_, idx) => (
                  <PieceIcon
                    key={`${group.pieceCode}-${idx}`}
                    piece={group.pieceCode}
                    size={iconSize}
                    alt=""
                  />
                ))}
              </span>
            );
          })}
        </div>
      )}

      {advantage > 0 && (
        <span className="camp-badge camp-badge-yellow !text-[10px] !py-0 !px-1.5 !leading-4 shrink-0 tabular-nums">
          +{advantage}
        </span>
      )}
    </div>
  );
}

/**
 * Convenience wrapper selecting either White's or Black's slice of a `CaptureSummary`.
 * Renders `null` when that side has no captures and no material lead.
 */
export function SideCapturedPieces({
  summary,
  side,
  compact = false,
}: {
  summary: CaptureSummary;
  side: "white" | "black";
  compact?: boolean;
}) {
  return (
    <CapturedPieces
      sideName={side === "white" ? "White" : "Black"}
      captured={side === "white" ? summary.whiteCaptured : summary.blackCaptured}
      advantage={side === "white" ? summary.whiteAdvantage : summary.blackAdvantage}
      compact={compact}
    />
  );
}
