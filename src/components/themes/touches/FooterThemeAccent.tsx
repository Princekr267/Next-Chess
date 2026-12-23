"use client";

import { useSyncExternalStore } from "react";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { useTheme } from "@/components/themes/ThemeProvider";
import { MonsoonWaterStrip } from "./MonsoonTouches";

const NOOP_SUB = () => () => {};
function getDomReduced(): boolean {
  if (typeof window === "undefined") return false;
  const root = document.documentElement;
  return (
    root.dataset.reduceMotion === "true" ||
    root.dataset.reduceEffects === "true" ||
    (typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  );
}

/**
 * Theme-scoped footer touch kept inside `src/components/themes/` so no theme
 * branching leaks into `src/components/footer.tsx`.
 */
export function FooterThemeAccent() {
  const { isMounted, themeId, reduceEffects } = useTheme();
  const { reduceMotion } = useReduceMotionPreference();
  const domReduced = useSyncExternalStore(NOOP_SUB, getDomReduced, () => false);

  if (!isMounted || themeId !== "monsoon") return null;

  const reduced = Boolean(reduceMotion || reduceEffects || domReduced);
  return <MonsoonWaterStrip variant="footer" reducedMotion={reduced} />;
}
