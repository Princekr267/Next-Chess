"use client";

import React, { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import {
  OVERLAY_Z_CLASSES,
  acquireBackgroundInert,
  acquireBodyScrollLock,
  getOverlayContainer,
  registerOpenModalOverlay,
  subscribeModalOverlayOpened,
  subscribeOverlayContainer,
} from "@/lib/overlay";
import { useDialogA11y } from "@/components/ui/useDialogA11y";
import { isMotionAllowed } from "@/lib/motion";

/** Matches `veilOut` and `panelOut` in styles/motion.css. */
const CLOSE_MS = 180;

const subscribeServer = () => () => {};
const getServerSnapshot = () => null;

/**
 * Portals overlays, sheets, toasts, and banners into `getOverlayContainer()`
 * (`document.fullscreenElement ?? document.body`) and automatically re-parents
 * when `fullscreenchange` fires.
 */
export function OverlayPortal({ children }: { children: React.ReactNode }) {
  const container = useSyncExternalStore(
    typeof document === "undefined" ? subscribeServer : subscribeOverlayContainer,
    getOverlayContainer,
    getServerSnapshot,
  );

  if (!container) return null;
  return createPortal(children, container);
}

interface OverlayDialogProps {
  isOpen: boolean;
  onClose: () => void;
  canClose?: boolean;
  role?: "dialog" | "alertdialog";
  ariaLabel?: string;
  ariaLabelledBy?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  layoutClassName?: string;
  children: React.ReactNode;
}

/**
 * Shared accessible modal overlay portaled into `OverlayPortal`.
 * Uses native `<dialog>.showModal()` when available (rendering in the Top Layer
 * above any fullscreen element and letting `Escape` close only the dialog),
 * while pairing with ref-counted background `inert`, scroll lock, focus trap,
 * and focus return for jsdom / fallback environments.
 */
export function OverlayDialog({
  isOpen,
  onClose,
  canClose = true,
  role = "dialog",
  ariaLabel,
  ariaLabelledBy,
  initialFocusRef,
  layoutClassName = "open:flex items-end sm:items-center justify-center bg-[var(--surface-backdrop)] p-0 sm:p-4",
  children,
}: OverlayDialogProps) {
  const container = useSyncExternalStore(
    typeof document === "undefined" ? subscribeServer : subscribeOverlayContainer,
    getOverlayContainer,
    getServerSnapshot,
  );
  const internalRef = useRef<HTMLDialogElement>(null);

  // A closed dialog stays for one short exit. It is already inert, and focus is back on the page.
  const [wasOpen, setWasOpen] = useState(isOpen);
  const [isClosing, setIsClosing] = useState(false);
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    setIsClosing(!isOpen && isMotionAllowed());
  }

  const supportsShowModal =
    typeof HTMLDialogElement !== "undefined" &&
    typeof HTMLDialogElement.prototype.showModal === "function";

  // Capture previously focused trigger BEFORE showModal() moves focus into <dialog>,
  // then restore it AFTER releaseInert() clears inertness on close.
  useEffect(() => {
    if (!isOpen || !container) return;
    const dialog = internalRef.current;
    if (!dialog) return;

    const previousFocused =
      typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;

    const unregister = registerOpenModalOverlay();
    const releaseScroll = acquireBodyScrollLock();
    const releaseInert = acquireBackgroundInert(dialog);

    if (supportsShowModal && !dialog.open) {
      try {
        dialog.showModal();
      } catch {
        // Fallback if already open or unsupported
      }
    }

    return () => {
      if (supportsShowModal && dialog.open) {
        try {
          dialog.close();
        } catch {
          // Ignore close errors on unmount
        }
      }
      releaseInert();
      releaseScroll();
      unregister();
      if (previousFocused?.isConnected && typeof previousFocused.focus === "function") {
        previousFocused.focus();
      }
    };
  }, [isOpen, container, supportsShowModal]);

  // Declared after the effect above, so this runs once `close()` has cleared `open`.
  useEffect(() => {
    if (!isClosing) return;
    internalRef.current?.setAttribute("open", "");
    const timer = setTimeout(() => setIsClosing(false), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [isClosing]);

  // Enforce Tab trap, Escape handling, and initial focus inside dialog
  useDialogA11y({
    isOpen: Boolean(isOpen && container),
    onClose,
    dialogRef: internalRef,
    initialFocusRef,
    canClose,
    restoreFocus: false,
  });

  if ((!isOpen && !isClosing) || !container) return null;

  return createPortal(
    <dialog
      ref={internalRef}
      role={role}
      aria-modal={isClosing ? undefined : "true"}
      aria-hidden={isClosing || undefined}
      inert={isClosing}
      data-closing={isClosing ? "" : undefined}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      open={!supportsShowModal ? true : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (canClose) onClose();
      }}
      onClick={(e) => {
        if (e.target === internalRef.current && canClose) {
          onClose();
        }
      }}
      className={`overlay-dialog fixed inset-0 m-0 max-w-none max-h-none w-full h-full border-0 bg-transparent ${OVERLAY_Z_CLASSES.overlay} hidden ${layoutClassName}`}
    >
      {children}
    </dialog>,
    container,
  );
}

interface OverlayToastRegionProps {
  hasItems: boolean;
  className: string;
  ariaLive?: "polite" | "assertive";
  children: React.ReactNode;
}

/**
 * Portaled toast/banner layer (`--z-toast`) that promotes into the Top Layer
 * via `popover="manual"` when supported so urgent notifications remain visible
 * even while a `<dialog>.showModal()` overlay is open in fullscreen mode.
 */
export function OverlayToastRegion({
  hasItems,
  className,
  ariaLive = "polite",
  children,
}: OverlayToastRegionProps) {
  const container = useSyncExternalStore(
    typeof document === "undefined" ? subscribeServer : subscribeOverlayContainer,
    getOverlayContainer,
    getServerSnapshot,
  );
  const regionRef = useRef<HTMLDivElement>(null);

  const supportsPopover =
    typeof HTMLElement !== "undefined" &&
    typeof HTMLElement.prototype.showPopover === "function";

  useEffect(() => {
    const el = regionRef.current as (HTMLDivElement & {
      showPopover?: () => void;
      hidePopover?: () => void;
    }) | null;
    if (!el || !supportsPopover) return;

    const promote = () => {
      if (!el.isConnected) return;
      try {
        if (hasItems) {
          if (el.matches(":popover-open")) {
            el.hidePopover?.();
          }
          el.showPopover?.();
        } else if (el.matches(":popover-open")) {
          el.hidePopover?.();
        }
      } catch {
        // Ignore Top Layer state errors
      }
    };

    promote();
    const unsubModal = subscribeModalOverlayOpened(promote);
    return () => {
      unsubModal();
      try {
        if (el.matches(":popover-open")) {
          el.hidePopover?.();
        }
      } catch {
        // Ignore
      }
    };
  }, [hasItems, container, supportsPopover]);

  if (!container) return null;

  return createPortal(
    <div
      ref={regionRef}
      popover={supportsPopover ? "manual" : undefined}
      aria-live={ariaLive}
      className={`m-0 p-0 border-0 bg-transparent overflow-visible ${OVERLAY_Z_CLASSES.toast} ${className}`}
    >
      {children}
    </div>,
    container,
  );
}
