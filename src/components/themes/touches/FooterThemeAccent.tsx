"use client";

import { useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { useReduceMotionPreference } from "@/components/motion/MotionProvider";
import { FrostSnowdrift } from "@/components/themes/frost/FrostSnowdrift";
import { useTheme } from "@/components/themes/ThemeProvider";
import { SolsticeShoreline } from "../solstice/SolsticeShoreline";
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
  const pathname = usePathname();
  const domReduced = useSyncExternalStore(NOOP_SUB, getDomReduced, () => false);

  const reduced = Boolean(reduceMotion || reduceEffects || domReduced);
  if (!isMounted) return null;
  if (themeId === "frost") {
    return <FrostSnowdrift still={reduced || Boolean(pathname?.startsWith("/play"))} />;
  }
  if (themeId === "summer") return <SolsticeShoreline />;
  if (themeId !== "monsoon") return null;
  return <MonsoonWaterStrip reducedMotion={reduced} />;
}
