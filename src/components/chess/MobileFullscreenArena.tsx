"use client";

import React, { useEffect, useState } from "react";
import { Minimize2, MoreHorizontal, X } from "lucide-react";

export interface MobileFullscreenAction {
  key: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "yellow" | "danger";
  /** Keep the More menu open after click (e.g. for two-tap confirmation buttons). */
  keepMenuOpen?: boolean;
  title?: string;
}

export const MOBILE_FULLSCREEN_WRAPPER_CLASS =
  "fixed inset-0 z-[100] bg-[#1c1208] px-2.5 py-2.5 flex flex-col justify-between items-center w-full h-[100svh] overflow-hidden select-none touch-none";

export const MOBILE_FULLSCREEN_WRAPPER_STYLE: React.CSSProperties = {
  backgroundImage:
    "radial-gradient(ellipse at center, rgba(67, 52, 30, 0.45) 0%, rgba(24, 14, 6, 0.96) 100%)",
};

interface MobileFullscreenArenaProps {
  turnLabel: string;
  turnTone: "white" | "black";
  isCheck?: boolean;
  onExitFullscreen: () => void;
  topPlayer: React.ReactNode;
  board: React.ReactNode;
  bottomPlayer: React.ReactNode;
  primaryActions: [MobileFullscreenAction, MobileFullscreenAction];
  menuActions: MobileFullscreenAction[];
  children?: React.ReactNode;
}

function toneClass(tone: MobileFullscreenAction["tone"]): string {
  if (tone === "danger") return "camp-btn-red bg-rose-600 text-white animate-pulse";
  if (tone === "yellow") return "camp-btn-yellow";
  return "camp-btn-slate";
}

/**
 * Distraction-free, symmetrical mobile fullscreen inner layout shared across game modes.
 * Kept inside the caller's persistent `<div ref={gameWrapperRef}>` root so native
 * browser `requestFullscreen()` elements are never unmounted across mode transitions.
 */
export function MobileFullscreenArena({
  turnLabel,
  turnTone,
  isCheck = false,
  onExitFullscreen,
  topPlayer,
  board,
  bottomPlayer,
  primaryActions,
  menuActions,
  children,
}: MobileFullscreenArenaProps) {
  const [menuOpen, setMenuOpen] = useState(false);

  // Close menu with Escape if open
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  return (
    <>
      {/* Top: Symmetric Utility Strip + Full-Width Opponent Card */}
      <div className="w-full max-w-[min(96vw,520px)] flex flex-col gap-1.5 shrink-0">
        <div className="w-full flex items-center justify-between gap-2 px-0.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`camp-badge !text-[11px] !px-2.5 !py-0.5 whitespace-nowrap ${
                turnTone === "white" ? "camp-badge-yellow" : "camp-badge-slate"
              }`}
            >
              ♟ {turnLabel}
            </span>
            {isCheck && (
              <span className="camp-badge camp-badge-red !text-[10px] !px-2 !py-0.5 animate-bounce whitespace-nowrap">
                Check!
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onExitFullscreen}
            className="camp-btn camp-btn-white !p-2 !text-xs font-black text-stone-900 shrink-0"
            title="Exit Fullscreen"
            aria-label="Exit Fullscreen"
          >
            <Minimize2 className="w-4 h-4" />
          </button>
        </div>

        <div className="w-full">{topPlayer}</div>
      </div>

      {/* Middle: Dead-Center Chess Board */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center py-1.5">
        {board}
      </div>

      {/* Bottom: Matching Full-Width Player Card + Symmetrical 3-Button Bar */}
      <div className="w-full max-w-[min(96vw,520px)] flex flex-col gap-1.5 shrink-0 relative">
        <div className="w-full">{bottomPlayer}</div>

        {/* Floating Actions Menu */}
        {menuOpen && (
          <>
            <div
              className="fixed inset-0 z-40 bg-black/45 backdrop-blur-[1px]"
              onClick={() => setMenuOpen(false)}
              aria-hidden="true"
            />
            <div
              role="menu"
              aria-label="More game actions"
              className="absolute bottom-12 right-0 z-50 w-56 rounded-2xl p-2.5 bg-[#2a1d10] border border-amber-700/40 flex flex-col gap-1.5 clay-fade-in"
              style={{
                boxShadow:
                  "0 14px 32px rgba(14,8,2,0.75), inset 1px 1px 3px rgba(255,215,140,0.12)",
              }}
            >
              <div className="flex items-center justify-between px-1.5 pb-1 border-b border-amber-900/40">
                <span className="text-[10px] font-black uppercase tracking-wider text-amber-200/70">
                  Game Controls
                </span>
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="text-amber-200/70 hover:text-white p-0.5 rounded-md"
                  aria-label="Close menu"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {menuActions.map((action) => (
                <button
                  key={action.key}
                  type="button"
                  role="menuitem"
                  disabled={action.disabled}
                  title={action.title}
                  onClick={() => {
                    action.onClick();
                    if (!action.keepMenuOpen) {
                      setMenuOpen(false);
                    }
                  }}
                  className={`camp-btn w-full !py-2 !px-3 !text-xs font-black flex items-center justify-start gap-2.5 whitespace-nowrap disabled:opacity-40 ${toneClass(
                    action.tone,
                  )}`}
                >
                  <span className="shrink-0">{action.icon}</span>
                  <span>{action.label}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {/* Symmetrical 3-Column Dock */}
        <div className="grid grid-cols-3 gap-2 w-full">
          {primaryActions.map((action) => (
            <button
              key={action.key}
              type="button"
              disabled={action.disabled}
              title={action.title}
              onClick={action.onClick}
              className={`camp-btn w-full !py-2 !px-2 !text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40 ${toneClass(
                action.tone,
              )}`}
            >
              <span className="shrink-0">{action.icon}</span>
              <span className="truncate">{action.label}</span>
            </button>
          ))}

          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            className={`camp-btn w-full !py-2 !px-2 !text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap ${
              menuOpen ? "camp-btn-yellow" : "camp-btn-slate"
            }`}
            title="More options"
          >
            <MoreHorizontal className="w-4 h-4 shrink-0" />
            <span>More</span>
          </button>
        </div>
      </div>

      {children}
    </>
  );
}
