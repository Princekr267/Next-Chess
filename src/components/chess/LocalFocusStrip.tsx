"use client";

import React from "react";
import { History, Lightbulb, Undo2 } from "lucide-react";
import type { SideActionAvailability } from "@/lib/action-availability";
import type { PlayerColor } from "@/lib/online-room-rules";
import { PlayerCard } from "./PlayerCard";

export interface LocalFocusStripProps {
  side: PlayerColor;
  name: string;
  isYou?: boolean;
  isTurn: boolean;
  actionRowPosition: "above" | "below";
  rotate180?: boolean;
  capturedSlot?: React.ReactNode;
  availability: SideActionAvailability;
  undosLeft: number | null;
  hintsLeft: number | null;
  movesCount: number;
  isHintLoading?: boolean;
  onUndo: () => void;
  onHint: () => void;
  onMoves: () => void;
  onDisabledReason: (reason: string) => void;
  moreButton?: React.ReactNode;
  inputId: string;
}

function formatCountBadge(left: number | null): string {
  return left === null ? "∞" : String(Math.max(0, left));
}

function buildActionAriaLabel(params: {
  sideLabel: string;
  actionName: string;
  countText: string;
  enabled: boolean;
  reason: string | null;
}): string {
  const base = `${params.sideLabel}: ${params.actionName}, ${params.countText}`;
  if (params.enabled || !params.reason) return base;
  return `${base} — ${params.reason}`;
}

/**
 * Two-row Focus player strip for Local pass-and-play:
 * Row 1/inner: avatar, name, captured pieces, reserved-width TURN pill.
 * Row 2/outer: Undo, Hint, Moves (plus optional bottom-right More trigger) >= 44px, zero ellipsis.
 */
export function LocalFocusStrip({
  side,
  name,
  isYou = false,
  isTurn,
  actionRowPosition,
  rotate180 = false,
  capturedSlot,
  availability,
  undosLeft,
  hintsLeft,
  movesCount,
  isHintLoading = false,
  onUndo,
  onHint,
  onMoves,
  onDisabledReason,
  moreButton,
  inputId,
}: LocalFocusStripProps) {
  const sideLabel = side === "white" ? "White" : "Black";

  const undoCountBadge = formatCountBadge(undosLeft);
  const hintCountBadge = formatCountBadge(hintsLeft);
  const movesBadge = String(movesCount);

  const undoAria = buildActionAriaLabel({
    sideLabel,
    actionName: "Undo",
    countText: undosLeft === null ? "unlimited" : `${Math.max(0, undosLeft)} left`,
    enabled: availability.undo.enabled,
    reason: availability.undo.reason,
  });
  const hintAria = buildActionAriaLabel({
    sideLabel,
    actionName: isHintLoading ? "Thinking" : "Hint",
    countText: hintsLeft === null ? "unlimited" : `${Math.max(0, hintsLeft)} left`,
    enabled: availability.hint.enabled,
    reason: availability.hint.reason,
  });
  const movesAria = `${sideLabel}: Moves, ${movesCount} played`;

  const actionButtons = (
    <div
      data-strip-actions={side}
      className={`${
        actionRowPosition === "above" ? "grid md:hidden" : "grid"
      } gap-1.5 w-full ${
        moreButton ? "grid-cols-[repeat(3,minmax(0,1fr))_44px]" : "grid-cols-3"
      }`}
    >
      <button
        type="button"
        data-strip-action={`${side}-undo`}
        aria-disabled={!availability.undo.enabled}
        aria-label={undoAria}
        title={availability.undo.reason ?? "Undo back to your turn"}
        onClick={() => {
          if (!availability.undo.enabled) {
            onDisabledReason(availability.undo.reason ?? "Nothing to undo");
            return;
          }
          onUndo();
        }}
        className="camp-btn camp-btn-slate min-h-[44px] min-w-0 !py-1.5 !px-1.5 !text-[11px] font-black flex items-center justify-center gap-1 whitespace-nowrap"
      >
        <Undo2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="focus-strip-action-label">Undo</span>
        <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[10px] font-mono leading-none shrink-0">
          {undoCountBadge}
        </span>
      </button>

      <button
        type="button"
        data-strip-action={`${side}-hint`}
        aria-disabled={!availability.hint.enabled}
        aria-label={hintAria}
        title={availability.hint.reason ?? "Get engine hint"}
        onClick={() => {
          if (!availability.hint.enabled) {
            onDisabledReason(availability.hint.reason ?? "Hints unavailable");
            return;
          }
          onHint();
        }}
        className={`camp-btn ${
          availability.hint.enabled ? "camp-btn-yellow" : "camp-btn-slate"
        } min-h-[44px] min-w-0 !py-1.5 !px-1.5 !text-[11px] font-black flex items-center justify-center gap-1 whitespace-nowrap`}
      >
        <Lightbulb className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="focus-strip-action-label">
          {isHintLoading && isTurn ? "Wait" : "Hint"}
        </span>
        <span className="px-1.5 py-0.5 rounded-full bg-black/20 text-[10px] font-mono leading-none shrink-0">
          {hintCountBadge}
        </span>
      </button>

      <button
        type="button"
        data-strip-action={`${side}-moves`}
        aria-disabled={!availability.moves.enabled}
        aria-label={movesAria}
        title="Open move history"
        onClick={() => {
          if (!availability.moves.enabled) {
            onDisabledReason(availability.moves.reason ?? "Unavailable");
            return;
          }
          onMoves();
        }}
        className="camp-btn camp-btn-slate min-h-[44px] min-w-0 !py-1.5 !px-1.5 !text-[11px] font-black flex items-center justify-center gap-1 whitespace-nowrap"
      >
        <History className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="focus-strip-action-label">Moves</span>
        <span className="px-1.5 py-0.5 rounded-full bg-black/25 text-[10px] font-mono leading-none shrink-0">
          {movesBadge}
        </span>
      </button>

      {moreButton}
    </div>
  );

  const playerCard = (
    <PlayerCard
      color={side}
      name={name}
      isTurn={isTurn}
      isCompact
      isYou={isYou}
      capturedSlot={capturedSlot}
      reserveCapturedSpace
      inputId={inputId}
    />
  );

  const shouldRotate = rotate180 && actionRowPosition === "above";

  return (
    <div
      data-local-strip={side}
      data-face-to-face={shouldRotate ? "true" : "false"}
      className={`w-full flex flex-col gap-1 transition-transform duration-200 motion-reduce:transition-none ${
        shouldRotate ? "rotate-180 origin-center" : ""
      }`}
    >
      {actionRowPosition === "above" ? (
        <>
          {actionButtons}
          {playerCard}
        </>
      ) : (
        <>
          {playerCard}
          {actionButtons}
        </>
      )}
    </div>
  );
}
