"use client";

import { useEffect, type RefObject } from "react";

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  const nodes = container.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  );
  return Array.from(nodes).filter((el) => el.offsetParent !== null || el.tagName === "BUTTON");
}

export interface UseDialogA11yOptions {
  isOpen: boolean;
  onClose: () => void;
  dialogRef: RefObject<HTMLElement | null>;
  initialFocusRef?: RefObject<HTMLElement | null>;
  canClose?: boolean;
  restoreFocus?: boolean;
}

/**
 * Shared accessible dialog hook:
 * - Moves initial focus inside the dialog when opened
 * - Closes on Escape (when `canClose` is true)
 * - Traps Tab / Shift+Tab inside focusable descendants
 * - Restores focus to the previously focused element on close/unmount
 */
export function useDialogA11y({
  isOpen,
  onClose,
  dialogRef,
  initialFocusRef,
  canClose = true,
  restoreFocus = true,
}: UseDialogA11yOptions): void {
  useEffect(() => {
    if (!isOpen) return;

    const previousFocused =
      restoreFocus && typeof document !== "undefined"
        ? (document.activeElement as HTMLElement | null)
        : null;

    const focusTimer = setTimeout(() => {
      if (initialFocusRef?.current) {
        initialFocusRef.current.focus();
      } else {
        const focusables = getFocusableElements(dialogRef.current);
        focusables[0]?.focus();
      }
    }, 0);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (!canClose) return;
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === "Tab") {
        const focusables = getFocusableElements(dialogRef.current);
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || !dialogRef.current?.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (active === last || !dialogRef.current?.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      document.removeEventListener("keydown", handleKeyDown);
      if (restoreFocus && previousFocused && typeof previousFocused.focus === "function") {
        previousFocused.focus();
      }
    };
  }, [isOpen, onClose, dialogRef, initialFocusRef, canClose, restoreFocus]);
}
