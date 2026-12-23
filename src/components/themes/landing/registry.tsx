import type { ComponentType } from "react";
import dynamic from "next/dynamic";
import type { ThemeId } from "@/lib/themes/types";

export interface LandingRegistryEntry {
  id: ThemeId;
  /** Lazily loaded landing component (JS + CSS chunk only fetched when active). */
  Component: ComponentType;
  /** CSS file tracked by `scripts/check-landing-budgets.mjs`. */
  cssPath: string;
}

const DynamicHearthLanding = dynamic(
  () => import("./hearth/HearthLanding").then((m) => m.HearthLanding),
  {
    loading: () => <div className="w-full min-h-[100svh] bg-[var(--clay-bg)]" aria-hidden="true" />,
  },
);

const DynamicFrostLanding = dynamic(
  () => import("./frost/FrostLanding").then((m) => m.FrostLanding),
  {
    loading: () => <div className="w-full min-h-[100svh] bg-[var(--clay-bg)]" aria-hidden="true" />,
  },
);

const DynamicMonsoonLanding = dynamic(
  () => import("./monsoon/MonsoonLanding").then((m) => m.MonsoonLanding),
  {
    loading: () => <div className="w-full min-h-[100svh] bg-[var(--clay-bg)]" aria-hidden="true" />,
  },
);

const DynamicSummerHomeExperience = dynamic(
  () => import("@/components/season/summer/SummerHomeExperience").then((m) => m.SummerHomeExperience),
  {
    ssr: false,
    loading: () => <div className="w-full min-h-[100svh] bg-[var(--sand-dune)]" aria-hidden="true" />,
  },
);

/** Typed per-theme landing registry covering all 4 live themes. */
export const LANDING_REGISTRY: Record<ThemeId, LandingRegistryEntry> = {
  classic: {
    id: "classic",
    Component: DynamicHearthLanding,
    cssPath: "src/components/themes/landing/hearth/hearth.css",
  },
  frost: {
    id: "frost",
    Component: DynamicFrostLanding,
    cssPath: "src/components/themes/landing/frost/frost.css",
  },
  summer: {
    id: "summer",
    Component: DynamicSummerHomeExperience,
    cssPath: "src/components/season/summer/summer.css",
  },
  monsoon: {
    id: "monsoon",
    Component: DynamicMonsoonLanding,
    cssPath: "src/components/themes/landing/monsoon/monsoon.css",
  },
};
