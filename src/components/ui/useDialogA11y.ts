"use client";

import { useEffect, useRef, type RefObject } from "react";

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
  // Keep mutable callback/flag refs outside the open-lifecycle effect so
  // parent re-renders with inline `onClose` or changing `canClose` never
  // re-run initial focus (which steals focus and snaps scroll back to top).
  const onCloseRef = useRef(onClose);
  const canCloseRef = useRef(canClose);
  const initialFocusRefLatest = useRef(initialFocusRef);
  const restoreFocusRef = useRef(restoreFocus);

  useEffect(() => {
    onCloseRef.current = onClose;
    canCloseRef.current = canClose;
    initialFocusRefLatest.current = initialFocusRef;
    restoreFocusRef.current = restoreFocus;
  }, [onClose, canClose, initialFocusRef, restoreFocus]);

  useEffect(() => {
    if (!isOpen) return;

    const previousFocused =
      restoreFocusRef.current && typeof document !== "undefined"
        ? (document.activeElement as HTMLElement | null)
        : null;

    const focusTimer = setTimeout(() => {
      const target = initialFocusRefLatest.current?.current;
      if (target) {
        target.focus();
      } else {
        const focusables = getFocusableElements(dialogRef.current);
        focusables[0]?.focus();
      }
    }, 0);

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        if (!canCloseRef.current) return;
        e.preventDefault();
        onCloseRef.current();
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
      if (
        restoreFocusRef.current &&
        previousFocused &&
        typeof previousFocused.focus === "function"
      ) {
        previousFocused.focus();
      }
    };
  }, [isOpen, dialogRef]);
}
