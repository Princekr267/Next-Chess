"use client";

import React from "react";
import { getThemeDefinition } from "@/lib/themes/registry";
import type { ThemeId } from "@/lib/themes/types";

interface ThemeSceneThumbnailProps {
  themeId: ThemeId;
  /** When true, renders the Auto card split preview badge over the resolved season scene. */
  isAuto?: boolean;
  /** Optional size override (defaults to `w-full aspect-[4/3]`). */
  className?: string;
}

/**
 * Illustrated inline-SVG clay scene thumbnail for each theme card in ThemePickerModal.
 * - Zero hex literals (reads tokens strictly from `getThemeDefinition(id).palette`).
 * - Pure vector geometry (< 2 KB per scene), `aria-hidden` with visible card title.
 * - Subtle hover/focus transform transition, static under reduced motion.
 */
export function ThemeSceneThumbnail({
  themeId,
  isAuto = false,
  className = "w-full aspect-[4/3]",
}: ThemeSceneThumbnailProps) {
  const { palette } = getThemeDefinition(themeId);
  const clipId = `thumb-clip-${themeId}-${isAuto ? "auto" : "std"}`;
  const gradId = `thumb-glow-${themeId}-${isAuto ? "auto" : "std"}`;

  return (
    <div
      data-testid={`theme-mini-board-${themeId}`}
      data-theme-preview={themeId}
      data-auto-preview={isAuto ? "true" : undefined}
      aria-hidden="true"
      className={`relative ${className} rounded-xl overflow-hidden border transition-transform duration-150 motion-reduce:transition-none group-hover/thumb:-translate-y-0.5`}
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.accent,
        boxShadow: "inset 0 2px 6px rgba(var(--shadow-hue), 0.25)",
      }}
    >
      <svg
        viewBox="0 0 160 120"
        className="w-full h-full block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y="0" width="160" height="120" />
          </clipPath>
          <radialGradient id={gradId} cx="72%" cy="22%" r="60%">
            <stop offset="0%" stopColor={palette.highlightLastMove} stopOpacity="0.65" />
            <stop offset="55%" stopColor={palette.accent} stopOpacity="0.22" />
            <stop offset="100%" stopColor={palette.bg} stopOpacity="0" />
          </radialGradient>
        </defs>

        <g clipPath={`url(#${clipId})`}>
          {/* Base atmosphere wash */}
          <rect x="0" y="0" width="160" height="120" fill={palette.bg} />
          <rect x="0" y="0" width="160" height="120" fill={`url(#${gradId})`} />

          {themeId === "classic" && (
            /* Hearth: lamp-lit desk with carved knight and board edge */
            <g>
              {/* Warm study wall arch & window glow */}
              <rect x="14" y="12" width="44" height="54" rx="6" fill={palette.darkSurface} />
              <rect x="20" y="18" width="14" height="20" rx="2" fill={palette.boardLight} fillOpacity="0.22" />
              <rect x="38" y="18" width="14" height="20" rx="2" fill={palette.boardLight} fillOpacity="0.16" />
              {/* Desk lamp shade & warm cone */}
              <path d="M108 18 L128 18 L138 38 L98 38 Z" fill={palette.accent} />
              <path d="M118 38 L152 104 L82 104 Z" fill={palette.highlightLastMove} fillOpacity="0.18" />
              <rect x="116" y="0" width="4" height="18" fill={palette.boardDark} />
              {/* Desk surface */}
              <rect x="0" y="76" width="160" height="44" fill={palette.darkSurface} />
              {/* Angled carved board edge */}
              <polygon points="18,96 142,96 128,74 32,74" fill={palette.boardDark} />
              <polygon points="32,74 64,74 56,96 18,96" fill={palette.boardLight} fillOpacity="0.88" />
              <polygon points="64,74 96,74 96,96 56,96" fill={palette.boardDark} />
              <polygon points="96,74 128,74 142,96 96,96" fill={palette.boardLight} fillOpacity="0.88" />
              {/* Carved knight silhouette */}
              <path
                d="M72 86 C72 78, 70 70, 74 61 L69 57 C71 49, 77 44, 86 44 C92 44, 96 49, 95 55 C94 60, 88 63, 84 64 C88 68, 92 75, 92 86 Z"
                fill={palette.pieceWhite}
                stroke={palette.boardDark}
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <rect x="67" y="85" width="30" height="6" rx="3" fill={palette.pieceWhite} stroke={palette.boardDark} strokeWidth="1.5" />
            </g>
          )}

          {themeId === "frost" && (
            /* Frost: frosted window pane with ice crystals and snow-capped pawn */
            <g>
              {/* Soft winter sky */}
              <rect x="0" y="0" width="160" height="120" fill={palette.bg} />
              <circle cx="118" cy="34" r="26" fill={palette.inkLight} fillOpacity="0.12" />
              {/* Corner ice crystals */}
              <path d="M0 0 L42 0 L28 16 L12 36 L0 48 Z" fill={palette.inkLight} fillOpacity="0.22" />
              <path d="M160 0 L122 0 L138 18 L148 34 L160 44 Z" fill={palette.inkLight} fillOpacity="0.18" />
              {/* Window mullions */}
              <rect x="78" y="0" width="4" height="120" fill={palette.darkSurface} fillOpacity="0.85" />
              <rect x="0" y="58" width="160" height="4" fill={palette.darkSurface} fillOpacity="0.85" />
              {/* Snow sill */}
              <path d="M0 90 Q35 80 72 88 T160 84 L160 120 L0 120 Z" fill={palette.boardLight} />
              {/* Falling snow specks */}
              <circle cx="34" cy="32" r="2.2" fill={palette.inkLight} fillOpacity="0.7" />
              <circle cx="58" cy="18" r="1.6" fill={palette.inkLight} fillOpacity="0.55" />
              <circle cx="114" cy="48" r="2" fill={palette.inkLight} fillOpacity="0.65" />
              <circle cx="132" cy="70" r="1.8" fill={palette.inkLight} fillOpacity="0.5" />
              <circle cx="26" cy="72" r="1.5" fill={palette.inkLight} fillOpacity="0.5" />
              {/* Snow-capped pawn on sill */}
              <ellipse cx="80" cy="100" rx="18" ry="5" fill={palette.darkSurface} fillOpacity="0.35" />
              <path d="M68 99 C68 86, 73 79, 80 78 C87 79, 92 86, 92 99 Z" fill={palette.pieceWhite} stroke={palette.boardDark} strokeWidth="2" />
              <circle cx="80" cy="68" r="10" fill={palette.pieceWhite} stroke={palette.boardDark} strokeWidth="2" />
              {/* Snow cap atop pawn */}
              <path d="M70 66 Q80 55 90 66 Q85 63 80 65 Q75 63 70 66 Z" fill={palette.inkLight} />
            </g>
          )}

          {themeId === "summer" && (
            /* Solstice: clay island, sun disc, pool tiles, tiny palm */
            <g>
              {/* Coastal sky */}
              <rect x="0" y="0" width="160" height="72" fill={palette.boardLight} fillOpacity="0.35" />
              {/* Sun disc */}
              <circle cx="118" cy="32" r="19" fill={palette.highlightLastMove} fillOpacity="0.92" />
              <circle cx="118" cy="32" r="26" fill={palette.highlightLastMove} fillOpacity="0.22" />
              {/* Lagoon / pool tiles */}
              <rect x="0" y="68" width="160" height="52" fill={palette.boardDark} />
              <line x1="0" y1="84" x2="160" y2="84" stroke={palette.pieceWhite} strokeOpacity="0.22" strokeWidth="1.5" />
              <line x1="0" y1="100" x2="160" y2="100" stroke={palette.pieceWhite} strokeOpacity="0.18" strokeWidth="1.5" />
              <line x1="40" y1="68" x2="26" y2="120" stroke={palette.pieceWhite} strokeOpacity="0.18" strokeWidth="1.5" />
              <line x1="80" y1="68" x2="80" y2="120" stroke={palette.pieceWhite} strokeOpacity="0.18" strokeWidth="1.5" />
              <line x1="120" y1="68" x2="134" y2="120" stroke={palette.pieceWhite} strokeOpacity="0.18" strokeWidth="1.5" />
              {/* Clay sand island */}
              <ellipse cx="78" cy="82" rx="46" ry="15" fill={palette.boardLight} />
              <ellipse cx="78" cy="79" rx="34" ry="9" fill={palette.pieceWhite} fillOpacity="0.55" />
              {/* Mini inlaid tiles on island */}
              <polygon points="78,70 100,79 78,88 56,79" fill={palette.boardDark} fillOpacity="0.88" />
              <polygon points="78,70 89,74.5 78,79 67,74.5" fill={palette.boardLight} />
              <polygon points="78,79 89,83.5 78,88 67,83.5" fill={palette.boardLight} />
              {/* Tiny palm */}
              <path d="M52 78 Q49 58 55 44" stroke={palette.darkSurface} strokeWidth="4" strokeLinecap="round" fill="none" />
              <path d="M55 44 Q38 40 30 50" stroke={palette.boardDark} strokeWidth="4" strokeLinecap="round" fill="none" />
              <path d="M55 44 Q52 28 66 26" stroke={palette.boardDark} strokeWidth="4" strokeLinecap="round" fill="none" />
              <path d="M55 44 Q72 42 78 52" stroke={palette.boardDark} strokeWidth="3.5" strokeLinecap="round" fill="none" />
            </g>
          )}

          {themeId === "monsoon" && (
            /* Verdant: broad wet leaf, falling droplet, rain streaks, umbrella over pawn, warm streetlamp glow */
            <g>
              {/* Warm streetlamp glow */}
              <circle cx="122" cy="24" r="32" fill={palette.accent} fillOpacity="0.24" />
              <circle cx="122" cy="24" r="7" fill={palette.highlightLastMove} fillOpacity="0.92" />
              {/* Slanted rain streaks */}
              <g stroke={palette.inkLight} strokeOpacity="0.26" strokeWidth="1.4" strokeLinecap="round">
                <line x1="22" y1="8" x2="14" y2="30" />
                <line x1="56" y1="14" x2="48" y2="36" />
                <line x1="94" y1="6" x2="86" y2="28" />
                <line x1="140" y1="18" x2="132" y2="40" />
                <line x1="40" y1="54" x2="32" y2="76" />
                <line x1="112" y1="60" x2="104" y2="82" />
              </g>
              {/* Broad wet green leaf arching from bottom-left */}
              <path
                d="M-8 112 Q24 58 84 62 Q58 96 14 120 Z"
                fill={palette.boardDark}
                stroke={palette.boardLight}
                strokeOpacity="0.3"
                strokeWidth="1.5"
              />
              <path d="M4 106 Q38 80 76 65" stroke={palette.boardLight} strokeOpacity="0.28" strokeWidth="1.2" fill="none" />
              {/* Falling water droplet off leaf tip */}
              <path
                d="M84 74 C84 74 79 82 79 86 A5 5 0 0 0 89 86 C89 82 84 74 84 74 Z"
                fill={palette.inkLight}
                fillOpacity="0.72"
              />
              {/* Wet ground puddle */}
              <ellipse cx="108" cy="108" rx="44" ry="8" fill={palette.darkSurface} />
              <ellipse cx="84" cy="108" rx="12" ry="3" fill="none" stroke={palette.inkLight} strokeOpacity="0.32" strokeWidth="1.2" />
              {/* Pawn under a small umbrella */}
              <path d="M114 104 C114 95, 118 90, 123 89 C128 90, 132 95, 132 104 Z" fill={palette.pieceWhite} />
              <circle cx="123" cy="82" r="6.5" fill={palette.pieceWhite} />
              {/* Umbrella shaft & canopy */}
              <line x1="123" y1="54" x2="123" y2="75" stroke={palette.accent} strokeWidth="2" />
              <path d="M103 69 Q123 48 143 69 Z" fill={palette.accent} />
            </g>
          )}

          {/* Auto mode split-corner diagonal indicator */}
          {isAuto && (
            <g>
              <polygon points="0,0 44,0 0,44" fill={palette.inkLight} fillOpacity="0.18" />
              <line x1="0" y1="44" x2="44" y2="0" stroke={palette.inkLight} strokeOpacity="0.5" strokeWidth="1.5" />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
}
