"use client";

import { useEffect } from "react";
import { useFestiveState } from "./useFestiveState";

/**
 * Hydration-safe root synchronizer for the winter theme (Dec 1 .. Jan 7).
 * Renders no visual DOM and updates documentElement dataset attributes only after mount
 * so seasonal CSS tokens and the Ice board apply with zero layout shift (CLS 0).
 */
export function FestiveLayer() {
  const { isMounted, isActive, isIceBoardActive } = useFestiveState();

  useEffect(() => {
    if (!isMounted) return;
    const root = document.documentElement;

    if (isActive) {
      root.dataset.winterTheme = "true";
    } else {
      delete root.dataset.winterTheme;
    }

    if (isIceBoardActive) {
      root.dataset.iceBoard = "true";
    } else {
      delete root.dataset.iceBoard;
    }

    return () => {
      delete root.dataset.winterTheme;
      delete root.dataset.iceBoard;
    };
  }, [isMounted, isActive, isIceBoardActive]);

  return null;
}
