"use client";

import React, { useEffect, useRef } from "react";
import { Lock, X } from "lucide-react";
import type { GameSettings } from "@/lib/game-settings";
import { ReadOnlyAssistsItems, ReadOnlyHelpItems, RULES_FOCUS_RING } from "./GameRulesSections";

interface ReadOnlyRulesSheetProps {
  isOpen: boolean;
  mode: "bot" | "local" | "online";
  settings: GameSettings;
  subtitle?: string;
  hintsSummary: string;
  undoSummary: string;
  onClose: () => void;
}

export function ReadOnlyRulesSheet({
  isOpen,
  mode,
  settings,
  subtitle,
  hintsSummary,
  undoSummary,
  onClose,
}: ReadOnlyRulesSheetProps) {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const timer = setTimeout(() => closeBtnRef.current?.focus(), 0);

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      if (prevFocused && typeof prevFocused.focus === "function") {
        prevFocused.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-[125] flex items-end sm:items-center justify-center bg-[#1c1208]/75 p-0 sm:p-4 clay-fade-in motion-reduce:animate-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="readonly-rules-title"
        onClick={(e) => e.stopPropagation()}
        className="relative w-full min-w-0 sm:max-w-md rounded-t-3xl sm:rounded-3xl camp-card-canvas snow-cap snow-cap-dialog frost-corners"
      >
        <div className="relative z-[2] p-5 space-y-4 max-h-[85dvh] overflow-y-auto pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="clay-raised-sm ice-surface ice-dialog-header p-3.5 flex items-center justify-between gap-2.5 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 id="readonly-rules-title" className="text-base font-black text-[#2e2010]">
                Active Match Rules
              </h3>
              <span className="camp-badge camp-badge-slate !text-xs !py-0.5 !px-2.5 inline-flex items-center gap-1">
                <Lock className="w-3 h-3 shrink-0" /> Read-only
              </span>
            </div>
            {subtitle && (
              <p className="text-xs font-bold text-[#5c4630] mt-1 break-words">{subtitle}</p>
            )}
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close active rules sheet"
            className={`clay-stepper flex items-center justify-center shrink-0 ${RULES_FOCUS_RING}`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <dl className="grid grid-cols-1 sm:grid-cols-[repeat(2,minmax(0,1fr))] gap-3 min-w-0">
          <ReadOnlyHelpItems
            variant={mode}
            hints={settings.hints}
            undo={settings.undo}
            hintReveal={settings.hintReveal}
            hintsSummary={hintsSummary}
            undoSummary={undoSummary}
          />
          <ReadOnlyAssistsItems variant={mode} visualAssists={settings} />
        </dl>
        </div>
      </div>
    </div>
  );
}
