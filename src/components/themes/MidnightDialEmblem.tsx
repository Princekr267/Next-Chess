"use client";

import React from "react";

interface MidnightDialEmblemProps {
  size?: number;
  className?: string;
  strike?: boolean;
}

/**
 * Compact precision horological emblem for Midnight theme result seals
 * and dialogs (inline SVG < 1 KB, inherits CSS theme variables).
 */
export function MidnightDialEmblem({
  size = 26,
  className = "",
  strike = false,
}: MidnightDialEmblemProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      className={`shrink-0 ${strike ? "midnight-dial-strike" : ""} ${className}`}
    >
      <circle
        cx="20"
        cy="20"
        r="17"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <circle
        cx="20"
        cy="20"
        r="13.5"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="1"
        strokeDasharray="1.5 5.5"
      />
      <line
        x1="20"
        y1="20"
        x2="20"
        y2="9"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="20"
        y1="20"
        x2="27"
        y2="20"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="2" fill="currentColor" />
    </svg>
  );
}
