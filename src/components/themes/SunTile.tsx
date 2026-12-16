"use client";

import React from "react";

interface SunTileProps {
  size?: number;
  className?: string;
}

/** Minimal geometric brass sundial gnomon glyph for Summer empty states (D8 fix). */
export function SunTile({ size = 24, className = "" }: SunTileProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Dial base plate */}
      <ellipse
        cx="18"
        cy="25"
        rx="13"
        ry="5.5"
        fill="currentColor"
        fillOpacity="0.14"
        stroke="currentColor"
        strokeOpacity="0.5"
        strokeWidth="1.5"
      />
      {/* Sun-angled gnomon cast shadow */}
      <path
        d="M15 24 L22 24 L9 27.5 Z"
        fill="currentColor"
        fillOpacity="0.34"
      />
      {/* Brass triangular gnomon */}
      <path
        d="M19 6 L24 24 L14.5 24 Z"
        fill="currentColor"
        fillOpacity="0.88"
      />
    </svg>
  );
}
