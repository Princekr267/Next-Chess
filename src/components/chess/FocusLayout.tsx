"use client";

import React, { useEffect, useRef, useState } from "react";
import { Minimize2, MoreHorizontal, X } from "lucide-react";
import { isTypingTarget } from "./useFocusMode";
import { OVERLAY_Z_CLASSES, registerOpenModalOverlay } from "@/lib/overlay";
import { WinterCornerFrostOverlay } from "@/components/festive/FestiveLayer";
import { useFestiveState } from "@/components/festive/useFestiveState";

export interface FocusActionItem {
  key: string;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  tone?: "default" | "yellow" | "danger";
  shortcut?: string;
  tooltip?: string;
  keepMenuOpen?: boolean;
}

export const FOCUS_WRAPPER_CLASS =
  `focus-stage fixed inset-0 ${OVERLAY_Z_CLASSES.focus} w-full h-[100dvh] bg-[var(--surface-well)] overflow-hidden overscroll-none touch-manipulation select-none`;

export const FOCUS_WRAPPER_STYLE: React.CSSProperties = {};

interface FocusLayoutProps {
  onExit: () => void;
  isMobile: boolean;
  isLandscape: boolean;
  boardSizePx: number;
  isGameOver?: boolean;
  isCheck?: boolean;
  hasEssentialOverlay?: boolean;
  statusChip?: React.ReactNode;
  topPlayer: React.ReactNode;
  board: React.ReactNode;
  bottomPlayer: React.ReactNode;
  /** Optional mobile portrait split-strip renderer that embeds FocusLayout's More button directly in the bottom strip. */
  renderMobileBottomStrip?: (moreTrigger: React.ReactNode) => React.ReactNode;
  /** Up to 3 main actions rendered in the slim dock / floating rail. */
  toolbarActions: FocusActionItem[];
  /** Secondary actions opened inside the More menu popover. */
  menuActions: FocusActionItem[];
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  drawer?: React.ReactNode;
  /** Essential modals/banners (takeback dialog, draw offer, game over, abandon notice, promotion) that never fade/hide. */
  overlays?: React.ReactNode;
  onShortcutHint?: () => void;
  onShortcutUndo?: () => void;
}

const RAIL_IDLE_FADE_MS = 3000;

function toneClass(tone: FocusActionItem["tone"]): string {
  if (tone === "danger") return "camp-btn-red";
  if (tone === "yellow") return "camp-btn-yellow";
  return "camp-btn-slate";
}

/**
 * Shared distraction-free Focus layout across Bot, Local, and Online Friend modes.
 * Supports mobile portrait (`100dvh` stack), mobile landscape (left board + right controls rail),
 * desktop centered board with auto-fading floating icon rail, and always-visible essential overlays.
 */
export function FocusLayout({
  onExit,
  isMobile,
  isLandscape,
  boardSizePx,
  isGameOver = false,
  isCheck = false,
  hasEssentialOverlay = false,
  statusChip,
  topPlayer,
  board,
  bottomPlayer,
  renderMobileBottomStrip,
  toolbarActions,
  menuActions,
  drawerOpen,
  onToggleDrawer,
  drawer,
  overlays,
  onShortcutHint,
  onShortcutUndo,
}: FocusLayoutProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [railVisible, setRailVisible] = useState(true);
  const { isMounted: isWinterMounted, isActive: isWinterActive } = useFestiveState();
  const focusFrostBackdrop =
    isWinterMounted && isWinterActive ? (
      <WinterCornerFrostOverlay idPrefix="focus" testId="focus-winter-frost-backdrop" />
    ) : null;
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const moreButtonRef = useRef<HTMLButtonElement>(null);

  const visibleRail =
    railVisible || menuOpen || drawerOpen || isGameOver || hasEssentialOverlay;

  // Desktop pointer inactivity auto-fade (3s); never runs while menu/drawer/game-over is active
  useEffect(() => {
    const clearIdleTimer = () => {
      if (idleTimerRef.current !== null) {
        clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };

    if (isMobile || menuOpen || drawerOpen || isGameOver || hasEssentialOverlay) {
      clearIdleTimer();
      queueMicrotask(() => setRailVisible(true));
      return clearIdleTimer;
    }

    const isPointerDevice =
      typeof window !== "undefined" &&
      (window.matchMedia?.("(pointer: fine)")?.matches ?? true);
    if (!isPointerDevice) return clearIdleTimer;

    const armTimer = () => {
      clearIdleTimer();
      idleTimerRef.current = setTimeout(() => {
        setRailVisible(false);
      }, RAIL_IDLE_FADE_MS);
    };

    const wakeRail = () => {
      setRailVisible(true);
      armTimer();
    };

    armTimer();
    window.addEventListener("pointermove", wakeRail, { passive: true });
    window.addEventListener("pointerdown", wakeRail, { passive: true });
    window.addEventListener("keydown", wakeRail);

    return () => {
      clearIdleTimer();
      window.removeEventListener("pointermove", wakeRail);
      window.removeEventListener("pointerdown", wakeRail);
      window.removeEventListener("keydown", wakeRail);
    };
  }, [drawerOpen, hasEssentialOverlay, isGameOver, isMobile, menuOpen]);

  // Focus-mode shortcuts: M (move drawer), H (hint), U (undo/takeback)
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || isTypingTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === "m") {
        e.preventDefault();
        onToggleDrawer();
      } else if (key === "h" && onShortcutHint) {
        e.preventDefault();
        onShortcutHint();
      } else if (key === "u" && onShortcutUndo) {
        e.preventDefault();
        onShortcutUndo();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onShortcutHint, onShortcutUndo, onToggleDrawer]);

  // Keep Escape closing More menu before Focus mode can exit, and restore More button focus
  useEffect(() => {
    if (!menuOpen) return;
    const unregister = registerOpenModalOverlay();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        setMenuOpen(false);
        moreButtonRef.current?.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      unregister();
    };
  }, [menuOpen]);

  const slimActions = toolbarActions.slice(0, 3);
  const stripWidthStyle: React.CSSProperties = {
    width: `${boardSizePx}px`,
    maxWidth: "100%",
  };

  const renderMoreMenu = (positionClass: string) =>
    menuOpen && (
      <>
        <div
          className="focus-backdrop fixed inset-0 z-20 bg-[var(--surface-backdrop)]"
          onClick={() => {
            setMenuOpen(false);
            moreButtonRef.current?.focus();
          }}
          aria-hidden="true"
        />
        <div
          role="menu"
          aria-label="More game actions"
          className={`${positionClass} focus-panel z-30 w-60 rounded-2xl p-2.5 bg-[var(--surface-panel-dark-elevated)] border border-[var(--base-dark-border)]/50 flex flex-col gap-1.5 clay-fade-in motion-reduce:animate-none`}
        >
          <div className="focus-panel-header flex items-center justify-between px-1.5 pb-1 border-b border-[var(--base-dark-border)]/35">
            <span className="focus-panel-title text-xs font-black uppercase tracking-wider text-[var(--ink-dark-muted)]">
              Game Controls
            </span>
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                moreButtonRef.current?.focus();
              }}
              className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[var(--ink-dark-muted)] hover:text-[var(--ink-light)] rounded-lg"
              aria-label="Close menu"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {menuActions.map((action) => (
            <button
              key={action.key}
              type="button"
              role="menuitem"
              disabled={action.disabled}
              title={action.tooltip ?? action.label}
              onClick={() => {
                if (!action.keepMenuOpen) {
                  moreButtonRef.current?.focus();
                  setMenuOpen(false);
                }
                action.onClick();
              }}
              className={`camp-btn min-h-[44px] w-full !py-2 !px-3 !text-xs font-black flex items-center justify-between gap-2 whitespace-nowrap disabled:opacity-40 ${toneClass(
                action.tone,
              )}`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <span className="shrink-0" aria-hidden="true">{action.icon}</span>
                <span className="truncate">{action.label}</span>
              </span>
              {action.shortcut && (
                <kbd className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/20 text-current shrink-0">
                  {action.shortcut}
                </kbd>
              )}
            </button>
          ))}
        </div>
      </>
    );

  // ── 1. MOBILE LANDSCAPE: Board Left, Controls Rail Right ──────────────────
  if (isMobile && isLandscape) {
    return (
      <div
        data-focus-layout="mobile-landscape"
        className="relative w-full h-full flex flex-row items-center justify-center gap-3 pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))] pt-[max(0.25rem,env(safe-area-inset-top))] pb-[max(0.25rem,env(safe-area-inset-bottom))]"
      >
        {focusFrostBackdrop}
        <div className="relative z-[1] flex flex-col items-center justify-center gap-1 min-w-0">
          <div style={stripWidthStyle}>{topPlayer}</div>
          <div className="flex items-center justify-center">{board}</div>
          <div style={stripWidthStyle}>{bottomPlayer}</div>
        </div>

        <aside
          aria-label="Focus controls rail"
          className="relative z-[1] w-28 shrink-0 h-full max-h-[calc(100dvh-12px)] flex flex-col justify-between gap-1.5 py-1"
        >
          <div className="flex flex-col items-stretch gap-1.5">
            <button
              type="button"
              onClick={onExit}
              title="Exit Focus (Esc)"
              aria-label="Exit Focus mode"
              className="camp-btn camp-btn-white min-h-[44px] w-full !px-2 !py-1.5 !text-xs font-black flex items-center justify-center gap-1"
            >
              <Minimize2 className="w-3.5 h-3.5 shrink-0" />
              <span>Exit</span>
            </button>
            {isCheck && (
              <span className="camp-badge camp-badge-red !text-xs justify-center">
                Check!
              </span>
            )}
            {statusChip && <div className="w-full">{statusChip}</div>}
          </div>

          <div className="flex flex-col gap-1.5">
            {slimActions.map((action) => (
              <button
                key={action.key}
                type="button"
                disabled={action.disabled}
                title={action.tooltip ?? action.label}
                onClick={action.onClick}
                className={`camp-btn min-h-[44px] w-full !py-1.5 !px-2 !text-xs font-black flex items-center justify-center gap-1 disabled:opacity-40 ${toneClass(
                  action.tone,
                )}`}
              >
                <span className="shrink-0" aria-hidden="true">{action.icon}</span>
                <span className="truncate">{action.label}</span>
              </button>
            ))}

            <button
              ref={moreButtonRef}
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-expanded={menuOpen}
              className={`camp-btn min-h-[44px] w-full !py-1.5 !px-2 !text-xs font-black flex items-center justify-center gap-1 ${
                menuOpen ? "camp-btn-yellow" : "camp-btn-slate"
              }`}
              title="More actions"
            >
              <MoreHorizontal className="w-4 h-4 shrink-0" />
              <span>More</span>
            </button>
          </div>

          {renderMoreMenu("absolute bottom-12 right-0")}
        </aside>

        {drawerOpen && drawer && (
          <div className={`fixed inset-y-3 right-3 ${OVERLAY_Z_CLASSES.overlay} w-72 max-w-[85vw]`}>{drawer}</div>
        )}
        {overlays && (
          <div className={`fixed inset-0 ${OVERLAY_Z_CLASSES.overlay} pointer-events-none [&>*]:pointer-events-auto`}>
            {overlays}
          </div>
        )}
      </div>
    );
  }

  // ── 2. MOBILE PORTRAIT: Symmetrical 100dvh Stack ──────────────────────────
  if (isMobile) {
    const mobileMoreTrigger = (
      <button
        ref={moreButtonRef}
        type="button"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-label="More options"
        className={`camp-btn min-h-[44px] min-w-[44px] !py-1.5 !px-2 !text-xs font-black flex items-center justify-center gap-1 whitespace-nowrap ${
          menuOpen ? "camp-btn-yellow" : "camp-btn-slate"
        }`}
        title="More options"
      >
        <MoreHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
        {!renderMobileBottomStrip && <span>More</span>}
      </button>
    );

    return (
      <div
        data-focus-layout="mobile-portrait"
        className="relative w-full h-full flex flex-col items-center justify-between gap-1.5 pt-[max(0.375rem,env(safe-area-inset-top))] pb-[max(0.5rem,env(safe-area-inset-bottom))] pl-[max(0.5rem,env(safe-area-inset-left))] pr-[max(0.5rem,env(safe-area-inset-right))]"
      >
        {focusFrostBackdrop}
        {/* Top strip: minimal Check/Online status + Exit + Top Player Strip */}
        <div className="relative z-[1] w-full flex flex-col items-center gap-1.5 shrink-0">
          <div
            style={stripWidthStyle}
            className="flex items-center justify-between gap-2 min-w-0"
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              {statusChip}
              {isCheck && (
                <span className="camp-badge camp-badge-red !text-xs !px-2.5 !py-0.5 whitespace-nowrap">
                  Check!
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={onExit}
              title="Exit Focus (Esc)"
              aria-label="Exit Focus mode"
              className="camp-btn camp-btn-white min-h-[44px] min-w-[44px] !py-1.5 !px-3 !text-xs font-black shrink-0 flex items-center gap-1.5"
            >
              <Minimize2 className="w-4 h-4 shrink-0" />
              <span>Exit</span>
            </button>
          </div>

          <div style={stripWidthStyle}>{topPlayer}</div>
        </div>

        {/* Center Board */}
        <div className="relative z-[1] flex-1 min-h-0 w-full flex items-center justify-center">
          {board}
        </div>

        {/* Bottom Player Strip (+ Slim Toolbar unless embedded in bottom strip) */}
        <div style={stripWidthStyle} className="relative z-[1] flex flex-col gap-1.5 shrink-0">
          {renderMobileBottomStrip ? (
            <>
              {renderMoreMenu("absolute bottom-14 right-0")}
              {renderMobileBottomStrip(mobileMoreTrigger)}
            </>
          ) : (
            <>
              {bottomPlayer}

              {renderMoreMenu("absolute bottom-14 right-0")}

              <div
                className="grid gap-2 w-full"
                style={{
                  gridTemplateColumns: `repeat(${slimActions.length + 1}, minmax(0, 1fr))`,
                }}
              >
                {slimActions.map((action) => (
                  <button
                    key={action.key}
                    type="button"
                    disabled={action.disabled}
                    title={action.tooltip ?? action.label}
                    onClick={action.onClick}
                    className={`camp-btn min-h-[44px] min-w-0 !py-2 !px-2 !text-xs font-black flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-40 ${toneClass(
                      action.tone,
                    )}`}
                  >
                    <span className="shrink-0" aria-hidden="true">{action.icon}</span>
                    <span className="truncate">{action.label}</span>
                  </button>
                ))}

                {mobileMoreTrigger}
              </div>
            </>
          )}
        </div>

        {drawerOpen && drawer}
        {overlays}
      </div>
    );
  }

  // ── 3. DESKTOP FOCUS MODE: Centered Board + Auto-Fading Floating Icon Rail ─
  return (
    <div
      data-focus-layout="desktop"
      className="w-full h-full flex items-center justify-center p-4 relative"
    >
      {focusFrostBackdrop}
      {/* Equal outer rows keep the board centred whatever the player cards do. */}
      <div className="relative z-[1] grid h-full max-w-full grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] justify-items-center gap-2.5">
        <div style={stripWidthStyle} className="self-end">{topPlayer}</div>
        <div className="relative flex items-center justify-center">
          {/* Beside the board, never above it: a row there would push the board down. */}
          <div
            data-testid="focus-status-gutter"
            role="status"
            style={{ maxWidth: `calc((100vw - ${boardSizePx}px) / 2 - 24px)` }}
            className="absolute right-full top-0 mr-3 flex w-max flex-col items-end gap-2 [&_*]:!whitespace-normal"
          >
            {isCheck && (
              <span className="camp-badge camp-badge-red !text-xs !px-3 !py-1">Check!</span>
            )}
            {statusChip}
          </div>
          {board}
        </div>
        <div style={stripWidthStyle} className="self-start">{bottomPlayer}</div>
      </div>

      {/* Floating Right Icon Rail (auto-fades after ~3s idle, reappears on pointer move/focus) */}
      <aside
        aria-label="Focus controls rail"
        data-rail-visible={visibleRail ? "true" : "false"}
        className={`focus-panel fixed right-4 top-1/2 -translate-y-1/2 z-10 rounded-2xl p-2 bg-[var(--surface-panel-dark)]/95 border border-[var(--base-dark-border)]/45 flex flex-col items-center gap-2 transition-opacity duration-200 motion-reduce:transition-none focus-within:opacity-100 ${
          visibleRail ? "opacity-100" : "opacity-0 pointer-events-none"
        }`}
      >
        {slimActions.map((action) => (
          <button
            key={action.key}
            type="button"
            disabled={action.disabled}
            onClick={action.onClick}
            title={
              action.tooltip ??
              (action.shortcut ? `${action.label} (${action.shortcut})` : action.label)
            }
            aria-label={
              action.shortcut ? `${action.label} (${action.shortcut})` : action.label
            }
            className={`group relative camp-btn min-w-[44px] min-h-[44px] !p-2.5 flex items-center justify-center disabled:opacity-40 ${toneClass(
              action.tone,
            )}`}
          >
            {action.icon}
            <span
              role="tooltip"
              className="focus-tooltip pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 motion-reduce:transition-none absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-[var(--surface-panel-dark-elevated)] text-[var(--ink-light)] text-xs font-bold whitespace-nowrap shadow-md border border-[var(--base-dark-border)]/50"
            >
              {action.label}
              {action.shortcut ? ` (${action.shortcut})` : ""}
            </span>
          </button>
        ))}

        <button
          ref={moreButtonRef}
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-expanded={menuOpen}
          aria-label="More options"
          title="More options"
          className={`group relative camp-btn min-w-[44px] min-h-[44px] !p-2.5 flex items-center justify-center ${
            menuOpen ? "camp-btn-yellow" : "camp-btn-slate"
          }`}
        >
          <MoreHorizontal className="w-4 h-4" />
          <span
            role="tooltip"
            className="focus-tooltip pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 motion-reduce:transition-none absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-[var(--surface-panel-dark-elevated)] text-[var(--ink-light)] text-xs font-bold whitespace-nowrap shadow-md border border-[var(--base-dark-border)]/50"
          >
            More
          </span>
        </button>

        <div className="focus-panel-header w-8 h-px bg-[var(--base-dark-border)]/40 my-0.5" aria-hidden="true" />

        <button
          type="button"
          onClick={onExit}
          aria-label="Exit Focus mode (Esc)"
          title="Exit Focus (Esc)"
          className="group relative camp-btn camp-btn-white min-w-[44px] min-h-[44px] !p-2.5 flex items-center justify-center"
        >
          <Minimize2 className="w-4 h-4" />
          <span
            role="tooltip"
            className="focus-tooltip pointer-events-none opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity duration-150 motion-reduce:transition-none absolute right-full mr-2.5 px-2.5 py-1 rounded-lg bg-[var(--surface-panel-dark-elevated)] text-[var(--ink-light)] text-xs font-bold whitespace-nowrap shadow-md border border-[var(--base-dark-border)]/50"
          >
            Exit Focus (Esc)
          </span>
        </button>

        {renderMoreMenu("absolute right-16 bottom-0")}
      </aside>

      {drawerOpen && drawer && (
        <div className={`fixed right-20 top-1/2 -translate-y-1/2 ${OVERLAY_Z_CLASSES.overlay} w-80 max-h-[82dvh] flex flex-col`}>
          {drawer}
        </div>
      )}

      {overlays}
    </div>
  );
}
