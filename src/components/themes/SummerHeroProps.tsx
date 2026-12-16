"use client";

import React from "react";

/**
 * Home-only Hero Artifact props for SUMMER ("Sundial Terrace"):
 * 1) Brass Gnomon at the sunlit terrace edge whose shadow rotates & elongates with --sun-dx / --sun-slen
 * 2) Glass of lemonade casting a sun-tracked warm caustic refraction ellipse
 * Rendered strictly in soft-clay inline SVG (< 4 KB) with reserved width/height and zero hex literals.
 */
export function SummerHeroProps() {
  return (
    <div
      aria-hidden="true"
      data-testid="summer-hero-props"
      className="pointer-events-none absolute inset-0 z-20 hidden sm:block"
    >
      {/* Brass Sundial Gnomon at lower-left terrace edge */}
      <svg
        width="76"
        height="84"
        viewBox="0 0 76 84"
        className="absolute -bottom-3 -left-7 drop-shadow-sm"
      >
        {/* Gnomon Base */}
        <ellipse
          cx="38"
          cy="60"
          rx="18"
          ry="7"
          fill="var(--surface-canvas-top)"
          stroke="var(--board-grid-border)"
          strokeWidth="1.5"
        />
        {/* Sun-driven Gnomon Shadow Arm */}
        <polygon
          points="36,60 40,60 46,28 38,24"
          fill="var(--board-grid-border)"
          fillOpacity="0.34"
          className="summer-gnomon-shadow"
        />
        {/* Brass Triangular Gnomon Blade */}
        <path
          d="M 38 18 L 38 59 L 51 59 Z"
          fill="var(--accent-brand)"
          stroke="var(--ink-dark)"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path
          d="M 38 18 L 38 59"
          stroke="var(--surface-canvas-top)"
          strokeOpacity="0.65"
          strokeWidth="1.4"
        />
      </svg>

      {/* Lemonade Glass at upper-right terrace corner casting coloured sun caustic */}
      <svg
        width="68"
        height="78"
        viewBox="0 0 68 78"
        className="absolute -top-4 -right-6 drop-shadow-sm"
      >
        {/* Coloured Caustic Cast by Glass */}
        <ellipse
          cx="34"
          cy="60"
          rx="19"
          ry="7"
          fill="var(--accent-brand)"
          className="summer-lemonade-caustic"
        />
        {/* Pale Aquamarine Glass Body */}
        <path
          d="M 21 20 L 24 56 Q 34 61 44 56 L 47 20 Z"
          fill="var(--surface-canvas-top)"
          fillOpacity="0.88"
          stroke="var(--board-grid-border)"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Lemonade Liquid Level */}
        <path
          d="M 23 32 Q 34 35 45 32 L 43 54 Q 34 58 25 54 Z"
          fill="var(--accent-brand)"
          fillOpacity="0.32"
        />
        {/* Glass Rim & Citrus Slice Edge */}
        <ellipse
          cx="34"
          cy="20"
          rx="13"
          ry="3.8"
          fill="var(--surface-well)"
          stroke="var(--board-grid-border)"
          strokeWidth="1.4"
        />
        <circle
          cx="43"
          cy="21"
          r="5"
          fill="var(--surface-canvas-top)"
          stroke="var(--accent-brand)"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}
