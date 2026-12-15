"use client";

import React from "react";

interface HearthEmblemProps {
  size?: number;
  className?: string;
}

/**
 * Stitched leather wax-seal / corner-lamp emblem for Hearth theme cards
 * and result seals (inline SVG < 1 KB, inherits CSS theme variables).
 */
export function HearthEmblem({ size = 26, className = "" }: HearthEmblemProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <rect
        x="4"
        y="4"
        width="32"
        height="32"
        rx="8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <rect
        x="8"
        y="8"
        width="24"
        height="24"
        rx="5"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.65"
        strokeWidth="1.2"
        strokeDasharray="3 2.5"
      />
      <path
        d="M20 12 L27 20 L20 28 L13 20 Z"
        fill="currentColor"
        fillOpacity="0.18"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="20" r="2.2" fill="currentColor" />
    </svg>
  );
}
