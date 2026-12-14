"use client";

import { useMemo } from "react";
import { crystal } from "@/lib/crystal";

export interface CrystalProps {
  seed?: string | number;
  arms?: number;
  depth?: 1 | 2 | 3;
  size?: number;
  strokeWidth?: number;
  /** Slow rotation for seasonal loading spinners (honours prefers-reduced-motion). */
  spin?: boolean;
  label?: string;
  className?: string;
}

/**
 * Crisp inline geometric SVG crystal generated deterministically with 6-fold symmetry.
 * Intended sparingly (max 3 per screen): empty states, result card, loading spinner.
 */
export function Crystal({
  seed = "next-chess",
  arms = 6,
  depth = 2,
  size = 28,
  strokeWidth = 2.2,
  spin = false,
  label,
  className = "",
}: CrystalProps) {
  const pathData = useMemo(() => crystal(seed, { arms, depth }), [seed, arms, depth]);

  return (
    <svg
      viewBox="-50 -50 100 100"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={`${spin ? "ice-crystal-spin" : ""} ${className}`.trim()}
    >
      <path d={pathData} />
    </svg>
  );
}
