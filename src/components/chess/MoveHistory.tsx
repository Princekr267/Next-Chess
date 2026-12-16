import React, { useEffect, useRef } from "react";
import { History, X } from "lucide-react";
import { Crystal } from "@/components/festive/Crystal";
import { useFestiveState } from "@/components/festive/useFestiveState";
import { SunTile } from "@/components/themes/SunTile";
import { useThemeOptional } from "@/components/themes/ThemeProvider";
import { OVERLAY_Z_CLASSES } from "@/lib/overlay";
import { OverlayDialog } from "@/components/ui/OverlayPortal";

interface MoveHistoryProps {
  moves: string[];
  isMobileDrawer?: boolean;
  /** Render the mobile drawer as an accessible OverlayPortal bottom sheet (used in Focus mode). */
  asBottomSheet?: boolean;
  onCloseDrawer?: () => void;
  className?: string;
  openingSlot?: React.ReactNode;
}

export const MoveHistory = React.memo(function MoveHistory({
  moves,
  isMobileDrawer = false,
  asBottomSheet = false,
  onCloseDrawer,
  className = "",
  openingSlot,
}: MoveHistoryProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const { isMounted, isActive } = useFestiveState();
  const themeCtx = useThemeOptional();
  const winterActive = isMounted && isActive;
  const summerActive = Boolean(themeCtx?.isMounted && themeCtx.themeId === "summer");

  const movePairs: { num: number; white: string; black?: string }[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    movePairs.push({
      num: Math.floor(i / 2) + 1,
      white: moves[i],
      black: moves[i + 1],
    });
  }

  // Auto-scroll to latest move
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [moves]);

  if (isMobileDrawer) {
    const drawerCard = (
      <div
        role="region"
        aria-label="Move history drawer"
        onClick={(e) => e.stopPropagation()}
        className={`${
          asBottomSheet
            ? "w-full max-w-lg rounded-t-2xl rounded-b-2xl max-h-[58dvh]"
            : `fixed inset-x-3 bottom-16 sm:static sm:inset-auto ${OVERLAY_Z_CLASSES.overlay} sm:z-auto rounded-2xl max-h-[55vh]`
        } bg-[var(--surface-panel-dark)]/95 p-4 flex flex-col border border-amber-900/40 clay-fade-in motion-reduce:animate-none`}
        style={{
          boxShadow:
            "0 12px 35px rgba(20,10,3,0.75), inset -4px -4px 10px rgba(28,18,6,0.5), inset 4px 4px 10px rgba(255,210,130,0.1)",
        }}
      >
        <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-amber-900/30">
          <span className="text-xs font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
            <History className="w-3.5 h-3.5" /> Move Log ({moves.length} moves)
          </span>
          {onCloseDrawer && (
            <button
              type="button"
              onClick={onCloseDrawer}
              aria-label="Close move drawer"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-amber-200/75 hover:text-white hover:bg-amber-900/30 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        {openingSlot && <div className="mb-2.5">{openingSlot}</div>}
        <div ref={scrollRef} className="summer-notation-well flex-1 overflow-y-auto pr-1 space-y-1.5 font-mono text-xs max-h-48">
          {movePairs.length === 0 ? (
            <div className="text-amber-200/40 text-xs italic py-6 text-center">
              No moves played yet
            </div>
          ) : (
            movePairs.map((pair, idx) => {
              const isLatest = idx === movePairs.length - 1;
              return (
                <div
                  key={pair.num}
                  data-newest={isLatest ? "true" : "false"}
                  className={`summer-notation-row flex items-center justify-between px-3 py-1.5 rounded-xl border ${
                    isLatest
                      ? "bg-[var(--clay-bg-surface)] border-amber-500/40 text-amber-100"
                      : "bg-[var(--surface-well-deep)]/80 border-amber-950 text-stone-300"
                  }`}
                >
                  <span className="text-amber-500/70 w-8 font-bold">{pair.num}.</span>
                  <span className="text-amber-300 font-semibold flex-1">{pair.white}</span>
                  <span className="text-stone-200 font-semibold flex-1 text-right">
                    {pair.black || "—"}
                  </span>
                </div>
              );
            })
          )}
        </div>
      </div>
    );

    if (asBottomSheet) {
      return (
        <OverlayDialog
          isOpen
          onClose={() => onCloseDrawer?.()}
          ariaLabel="Move history bottom sheet"
          layoutClassName="open:flex items-end justify-center bg-[var(--surface-backdrop)] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
        >
          {drawerCard}
        </OverlayDialog>
      );
    }

    return drawerCard;
  }

  return (
    <div
      className={`summer-notation-panel w-full rounded-2xl bg-[var(--surface-panel-dark)]/95 border border-[var(--surface-panel-border)]/60 p-3.5 flex flex-col flex-1 min-h-[160px] max-h-[300px] ${className}`}
      style={{
        boxShadow:
          "4px 4px 14px rgba(24,14,5,0.4), inset -3px -3px 8px rgba(24,14,5,0.3), inset 3px 3px 8px rgba(255,215,130,0.06)",
      }}
    >
      <div className="flex items-center justify-between pb-2 mb-2 border-b border-amber-900/30 text-[11px] font-black uppercase tracking-wider text-amber-200/70">
        <span className="flex items-center gap-1.5">
          <History className="w-3.5 h-3.5 text-amber-400" />
          Notation Log
        </span>
        <span className="bg-amber-900/40 border border-amber-800/30 text-amber-300 font-mono text-[10px] px-2 py-0.5 rounded-full">
          {moves.length} {moves.length === 1 ? "move" : "moves"}
        </span>
      </div>
      <div ref={scrollRef} className="summer-notation-well flex-1 overflow-y-auto p-1.5 space-y-1 font-mono text-xs">
        {movePairs.length === 0 ? (
          <div className="text-stone-400 text-xs italic py-8 text-center flex flex-col items-center gap-1.5">
            {summerActive ? (
              <SunTile size={24} className="text-[var(--accent-brand)]" />
            ) : winterActive ? (
              <Crystal seed="empty-moves" depth={1} size={24} className="text-[var(--ink-gold)]/80" />
            ) : (
              <span>♟</span>
            )}
            <span>
              {summerActive ? "Moves will show up here." : "Moves will appear as pieces move"}
            </span>
          </div>
        ) : (
          movePairs.map((pair, idx) => {
            const isLatest = idx === movePairs.length - 1;
            return (
              <div
                key={pair.num}
                data-newest={isLatest ? "true" : "false"}
                className={`summer-notation-row flex items-center justify-between px-3 py-1.5 rounded-xl border transition-colors ${
                  isLatest
                    ? "bg-[var(--clay-bg-surface)] border-amber-500/40 text-amber-100"
                    : "bg-[var(--surface-well-deep)]/70 border-amber-950/40 text-stone-300 hover:bg-[var(--surface-well)]"
                }`}
              >
                <span className="text-amber-500/60 w-8 font-bold">{pair.num}.</span>
                <span className="text-amber-300 font-semibold flex-1 tracking-wide">{pair.white}</span>
                <span className="text-stone-200 font-semibold flex-1 text-right tracking-wide">
                  {pair.black || "—"}
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});
