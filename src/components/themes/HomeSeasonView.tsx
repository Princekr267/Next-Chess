"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { useThemeOptional } from "./ThemeProvider";
import { HearthLanding } from "./landing/hearth/HearthLanding";

const DynamicSummerHomeExperience = dynamic(
  () =>
    import("@/components/season/summer/SummerHomeExperience").then(
      (mod) => mod.SummerHomeExperience,
    ),
  {
    ssr: false,
    loading: () => (
      <div
        className="w-full min-h-[100svh] bg-[var(--sand-dune)]"
        aria-hidden="true"
      />
    ),
  },
);

const DynamicFrostLanding = dynamic(
  () =>
    import("./landing/frost/FrostLanding").then((mod) => mod.FrostLanding),
  {
    loading: () => (
      <div
        className="w-full min-h-[100svh] bg-[var(--clay-bg)]"
        aria-hidden="true"
      />
    ),
  },
);

const DynamicMonsoonLanding = dynamic(
  () =>
    import("./landing/monsoon/MonsoonLanding").then((mod) => mod.MonsoonLanding),
  {
    loading: () => (
      <div
        className="w-full min-h-[100svh] bg-[var(--clay-bg)]"
        aria-hidden="true"
      />
    ),
  },
);

/**
 * Renders the theme's landing experience.
 * - Hearth ("classic") renders the Study landing directly on SSR (instant LCP, playable hero board).
 * - Frost ("frost") lazy-loads the Winter Window landing chunk & CSS only when active.
 * - Monsoon ("monsoon") lazy-loads the Rain on Glass landing chunk & CSS only when active.
 * - Solstice ("summer") switches cleanly to the lazy-loaded 3D island experience.
 */
export function HomeSeasonView({ children }: { children: ReactNode }) {
  const theme = useThemeOptional();
  const activeId = theme?.isMounted ? theme.themeId : "classic";

  if (activeId === "summer") {
    return <DynamicSummerHomeExperience />;
  }

  if (activeId === "frost") {
    return <DynamicFrostLanding />;
  }

  if (activeId === "monsoon") {
    return <DynamicMonsoonLanding />;
  }

  if (activeId === "classic") {
    return <HearthLanding />;
  }

  return <>{children}</>;
}
