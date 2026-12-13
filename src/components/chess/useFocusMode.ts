"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { computeFocusBoardSize } from "@/lib/focus-layout";
import { acquireBodyScrollLock, hasOpenModalOverlay } from "@/lib/overlay";

type FsElement = HTMLElement & {
  webkitRequestFullscreen?: () => Promise<void>;
  mozRequestFullScreen?: () => Promise<void>;
  msRequestFullscreen?: () => Promise<void>;
};

type FsDocument = Document & {
  webkitFullscreenElement?: Element | null;
  mozFullScreenElement?: Element | null;
  msFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void>;
  mozCancelFullScreen?: () => Promise<void>;
  msExitFullscreen?: () => Promise<void>;
};

type WakeLockSentinelLike = {
  release: () => Promise<void>;
};

type NavigatorWithWakeLock = Navigator & {
  wakeLock?: {
    request: (type: "screen") => Promise<WakeLockSentinelLike>;
  };
};

function getNativeFullscreenElement(): Element | null {
  if (typeof document === "undefined") return null;
  const fsDoc = document as FsDocument;
  return (
    document.fullscreenElement ||
    fsDoc.webkitFullscreenElement ||
    fsDoc.mozFullScreenElement ||
    fsDoc.msFullscreenElement ||
    null
  );
}

async function exitNativeFullscreenIfActive(): Promise<void> {
  if (typeof document === "undefined") return;
  if (!getNativeFullscreenElement()) return;
  const fsDoc = document as FsDocument;
  try {
    if (document.exitFullscreen) {
      await document.exitFullscreen();
    } else if (fsDoc.webkitExitFullscreen) {
      await fsDoc.webkitExitFullscreen();
    } else if (fsDoc.mozCancelFullScreen) {
      await fsDoc.mozCancelFullScreen();
    } else if (fsDoc.msExitFullscreen) {
      await fsDoc.msExitFullscreen();
    }
  } catch {
    // Ignore errors from already-exited or unsupported browsers
  }
}

export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

export interface ViewportMetrics {
  width: number;
  height: number;
  isMobile: boolean;
  isLandscape: boolean;
}

function measureViewport(): ViewportMetrics {
  if (typeof window === "undefined") {
    return { width: 1024, height: 768, isMobile: false, isLandscape: true };
  }
  const width = window.innerWidth;
  const height = window.innerHeight;
  const isLandscape = width > height;
  // Treat narrow phones AND short phone landscape viewports (<520px tall under 960px wide) as mobile
  const isMobile = width < 768 || (isLandscape && height < 520 && width < 960);
  return { width, height, isMobile, isLandscape };
}

/**
 * Manages Focus mode entry/exit, native Fullscreen API with CSS fixed fallback,
 * `fullscreenchange` sync, `F` / `Esc` shortcuts, route-change & unmount cleanup,
 * `body` scroll lock restoration, Screen Wake Lock, and responsive board sizing.
 */
export function useFocusMode(options?: {
  hasCapturedRow?: boolean;
  disabled?: boolean;
  twoRowStrips?: boolean;
}) {
  const { hasCapturedRow = false, disabled = false, twoRowStrips = false } = options ?? {};
  const pathname = usePathname();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const wakeLockRef = useRef<WakeLockSentinelLike | null>(null);
  const scrollLockReleaseRef = useRef<(() => void) | null>(null);

  const [isFocusMode, setIsFocusMode] = useState(false);
  const [viewport, setViewport] = useState<ViewportMetrics>(() => measureViewport());

  const releaseWakeLock = useCallback(() => {
    const sentinel = wakeLockRef.current;
    wakeLockRef.current = null;
    if (sentinel) {
      sentinel.release().catch(() => {});
    }
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (typeof navigator === "undefined") return;
    try {
      const nav = navigator as NavigatorWithWakeLock;
      if (nav.wakeLock?.request && !wakeLockRef.current) {
        wakeLockRef.current = await nav.wakeLock.request("screen");
      }
    } catch {
      // Wake Lock is best-effort and unsupported in many browsers/tabs
    }
  }, []);

  const exitFocusMode = useCallback(async () => {
    setIsFocusMode(false);
    releaseWakeLock();
    await exitNativeFullscreenIfActive();
  }, [releaseWakeLock]);

  const enterFocusMode = useCallback(async () => {
    if (disabled) return;
    const el = (wrapperRef.current || (typeof document !== "undefined" ? document.documentElement : null)) as FsElement | null;
    setIsFocusMode(true);
    void acquireWakeLock();
    try {
      if (el?.requestFullscreen) {
        await el.requestFullscreen();
      } else if (el?.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      } else if (el?.mozRequestFullScreen) {
        await el.mozRequestFullScreen();
      } else if (el?.msRequestFullscreen) {
        await el.msRequestFullscreen();
      }
    } catch {
      // Unsupported (e.g. iOS Safari) or blocked: keep CSS fixed inset-0 fallback active
    }
  }, [acquireWakeLock, disabled]);

  const toggleFocusMode = useCallback(() => {
    if (isFocusMode) {
      void exitFocusMode();
    } else {
      void enterFocusMode();
    }
  }, [enterFocusMode, exitFocusMode, isFocusMode]);

  // Measure viewport & handle mid-game rotation cleanly
  useEffect(() => {
    const syncViewport = () => {
      setViewport(measureViewport());
    };
    queueMicrotask(syncViewport);
    window.addEventListener("resize", syncViewport);
    window.addEventListener("orientationchange", syncViewport);
    return () => {
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("orientationchange", syncViewport);
    };
  }, []);

  // Sync with native browser fullscreenchange events
  useEffect(() => {
    function onFullscreenChange() {
      const active = Boolean(getNativeFullscreenElement());
      setIsFocusMode(active);
      if (!active) {
        releaseWakeLock();
      }
      setViewport(measureViewport());
    }

    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("webkitfullscreenchange", onFullscreenChange);
    document.addEventListener("mozfullscreenchange", onFullscreenChange);
    document.addEventListener("MSFullscreenChange", onFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", onFullscreenChange);
      document.removeEventListener("mozfullscreenchange", onFullscreenChange);
      document.removeEventListener("MSFullscreenChange", onFullscreenChange);
    };
  }, [releaseWakeLock]);

  // Re-acquire Wake Lock if tab regains visibility while still in Focus mode
  useEffect(() => {
    if (!isFocusMode) return;
    function onVisibilityChange() {
      if (document.visibilityState === "visible") {
        void acquireWakeLock();
      }
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, [acquireWakeLock, isFocusMode]);

  // Global F (toggle) & Esc (exit) keyboard shortcuts
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (disabled) return;
      if (e.key === "Escape" && isFocusMode) {
        if (e.defaultPrevented || hasOpenModalOverlay()) {
          return;
        }
        e.preventDefault();
        void exitFocusMode();
        return;
      }
      if (
        (e.key === "f" || e.key === "F") &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isTypingTarget(e.target)
      ) {
        e.preventDefault();
        toggleFocusMode();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [disabled, exitFocusMode, isFocusMode, toggleFocusMode]);

  // Manage body scroll lock cleanly & never leave scroll locked
  useEffect(() => {
    if (isFocusMode) {
      if (!scrollLockReleaseRef.current) {
        scrollLockReleaseRef.current = acquireBodyScrollLock();
      }
    } else if (scrollLockReleaseRef.current) {
      scrollLockReleaseRef.current();
      scrollLockReleaseRef.current = null;
    }
  }, [isFocusMode]);

  // Exit Focus mode on route change
  const initialPathRef = useRef(pathname);
  useEffect(() => {
    if (pathname !== initialPathRef.current) {
      initialPathRef.current = pathname;
      queueMicrotask(() => {
        void exitFocusMode();
      });
    }
  }, [exitFocusMode, pathname]);

  // Safety cleanup on unmount: restore scroll lock, release Wake Lock, exit native fullscreen
  useEffect(() => {
    return () => {
      if (scrollLockReleaseRef.current) {
        scrollLockReleaseRef.current();
        scrollLockReleaseRef.current = null;
      }
      releaseWakeLock();
      void exitNativeFullscreenIfActive();
    };
  }, [releaseWakeLock]);

  // Always reserve captured-row budget so Focus board size never jumps mid-game on capture/undo
  const boardSizePx = computeFocusBoardSize({
    viewportWidth: viewport.width,
    viewportHeight: viewport.height,
    isMobile: viewport.isMobile,
    isLandscape: viewport.isLandscape,
    hasCapturedRow: disabled ? hasCapturedRow : true,
    twoRowStrips,
  });

  return {
    wrapperRef,
    isFocusMode,
    isMobile: viewport.isMobile,
    isLandscape: viewport.isLandscape,
    boardSizePx,
    enterFocusMode,
    exitFocusMode,
    toggleFocusMode,
  };
}
