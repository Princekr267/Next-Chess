"use client";

import React from "react";

interface SunTileProps {
  size?: number;
  className?: string;
}

/** Minimal geometric glazed-ceramic tile medallion for Summer empty states. */
export function SunTile({ size = 24, className = "" }: SunTileProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect
        x="3"
        y="3"
        width="30"
        height="30"
        rx="6"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1.6"
      />
      <path
        d="M18 7 L21 15 L29 18 L21 21 L18 29 L15 21 L7 18 L15 15 Z"
        fill="currentColor"
        fillOpacity="0.85"
      />
    </svg>
  );
}
