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

/** Water drop + expanding concentric ripple ring loader for Summer states. */
export function SunDropLoader({
  size = 36,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      data-testid="summer-drop-loader"
      className={`summer-drop-loader shrink-0 ${className}`}
    >
      <ellipse
        cx="20"
        cy="28"
        rx="13"
        ry="5.5"
        fill="none"
        stroke="var(--pool-teal)"
        strokeWidth="1.5"
        className="summer-drop-ring-a"
      />
      <ellipse
        cx="20"
        cy="28"
        rx="8"
        ry="3.4"
        fill="none"
        stroke="var(--lagoon-aqua)"
        strokeWidth="1.5"
        className="summer-drop-ring-b"
      />
      <path
        d="M20 7 C23.5 13, 25.5 16.5, 25.5 19.5 A5.5 5.5 0 1 1 14.5 19.5 C14.5 16.5, 16.5 13, 20 7 Z"
        fill="var(--coral-action)"
        className="summer-drop-bead"
      />
    </svg>
  );
}
