"use client";

import { useState, type ReactNode } from "react";
import * as m from "motion/react-m";
import { useHasMountedApp } from "@/components/motion/useHasMountedApp";
import { MOTION_DURATIONS, MOTION_EASE } from "@/lib/motion";

/**
 * Enter-only page transition for App Router segment navigations.
 * Initial SSR / first paint skips the enter animation (`initial={false}`) so
 * above-the-fold content is immediately visible before hydration.
 */
export default function Template({ children }: { children: ReactNode }) {
  const appMounted = useHasMountedApp();
  const [animateEnter] = useState(() => appMounted);

  if (!animateEnter) {
    return <div>{children}</div>;
  }

  return (
    <m.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: MOTION_DURATIONS.normal, ease: MOTION_EASE.standard }}
      transformTemplate={(_, generated) =>
        generated === "none" ||
        generated === "translateY(0px)" ||
        generated === "translateY(0px) translateZ(0)"
          ? "none"
          : generated
      }
    >
      {children}
    </m.div>
  );
}

