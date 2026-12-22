import React from "react";
import type { ModeArtKind } from "@/lib/modes";

interface ModeArtProps {
  kind: ModeArtKind;
  faceToFace?: boolean;
  difficultyIndex?: number;
}

/**
 * Theme-material inline SVG object illustrations for `/modes`.
 * Uses CSS variables only (zero hex literals, zero JS theme branching, zero emojis):
 * - Hearth: carved desk clock, folded walnut board, sealed letter
 * - Frost: frosted pane with ice edge & subtle snow ridge (via CSS)
 * - Monsoon: rain-glass pane with warm streetlamp glow (via CSS)
 * - Solstice: glazed ceramic tile (via CSS)
 */
export function ModeArt({
  kind,
  faceToFace = false,
  difficultyIndex = 2,
}: ModeArtProps) {
  const needleAngle = -110 + Math.max(0, Math.min(4, difficultyIndex)) * 55;

  return (
    <div className="mode-art-frame snow-cap snow-cap-panel" data-art={kind} aria-hidden="true">
      {/* Subtle theme atmospheric layers controlled purely via CSS `[data-theme]` */}
      <span className="mode-art-atmosphere" />

      {kind === "clock" && (
        <svg viewBox="0 0 320 152" className="mode-art-svg" fill="none">
          {/* Desk shadow */}
          <ellipse cx="160" cy="128" rx="96" ry="12" fill="var(--mode-art-shadow)" />
          {/* Sculpted clock case */}
          <rect x="86" y="34" width="148" height="92" rx="18" fill="var(--mode-art-body)" stroke="var(--mode-art-edge)" strokeWidth="2.5" />
          {/* Twin brass / ceramic plungers */}
          <rect x="108" y="20" width="32" height="14" rx="5" fill="var(--mode-art-accent)" />
          <rect x="180" y="20" width="32" height="14" rx="5" fill="var(--mode-art-muted)" />
          {/* Left dial (difficulty gauge) */}
          <circle cx="132" cy="80" r="31" fill="var(--mode-art-face)" stroke="var(--mode-art-edge)" strokeWidth="2" />
          <line x1="132" y1="54" x2="132" y2="59" stroke="var(--mode-art-ink)" strokeWidth="2" strokeLinecap="round" />
          <line x1="108" y1="80" x2="113" y2="80" stroke="var(--mode-art-ink)" strokeWidth="2" strokeLinecap="round" />
          <line x1="151" y1="80" x2="156" y2="80" stroke="var(--mode-art-ink)" strokeWidth="2" strokeLinecap="round" />
          <g
            style={{
              transform: `rotate(${needleAngle}deg)`,
              transformOrigin: "132px 80px",
              transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className="mode-art-needle"
          >
            <line x1="132" y1="80" x2="132" y2="57" stroke="var(--mode-art-accent)" strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle cx="132" cy="80" r="4" fill="var(--mode-art-ink)" />
          {/* Right miniature board grid dial */}
          <rect x="176" y="54" width="46" height="52" rx="8" fill="var(--mode-art-face)" stroke="var(--mode-art-edge)" strokeWidth="1.5" />
          <rect x="183" y="62" width="16" height="16" rx="2" fill="var(--mode-art-sq-dark)" />
          <rect x="199" y="62" width="16" height="16" rx="2" fill="var(--mode-art-sq-light)" />
          <rect x="183" y="78" width="16" height="16" rx="2" fill="var(--mode-art-sq-light)" />
          <rect x="199" y="78" width="16" height="16" rx="2" fill="var(--mode-art-sq-dark)" />
          {/* Specular corner highlight */}
          <path d="M98 44 H210" stroke="var(--mode-art-glint)" strokeWidth="2" strokeLinecap="round" opacity="0.55" />
        </svg>
      )}

      {kind === "board" && (
        <svg viewBox="0 0 320 152" className="mode-art-svg" fill="none">
          <ellipse cx="160" cy="126" rx="108" ry="12" fill="var(--mode-art-shadow)" />
          {/* Folded wooden/ceramic board */}
          <g className="mode-art-board" data-rotated={faceToFace ? "true" : "false"}>
            <rect x="74" y="34" width="172" height="84" rx="12" fill="var(--mode-art-body)" stroke="var(--mode-art-edge)" strokeWidth="2.5" />
            {/* Center fold crease */}
            <line x1="160" y1="34" x2="160" y2="118" stroke="var(--mode-art-edge)" strokeWidth="2" />
            {/* Left half 2x2 squares */}
            <rect x="88" y="46" width="32" height="30" rx="2" fill="var(--mode-art-sq-light)" />
            <rect x="120" y="46" width="32" height="30" rx="2" fill="var(--mode-art-sq-dark)" />
            <rect x="88" y="76" width="32" height="30" rx="2" fill="var(--mode-art-sq-dark)" />
            <rect x="120" y="76" width="32" height="30" rx="2" fill="var(--mode-art-sq-light)" />
            {/* Right half 2x2 squares */}
            <rect x="168" y="46" width="32" height="30" rx="2" fill="var(--mode-art-sq-light)" />
            <rect x="200" y="46" width="32" height="30" rx="2" fill="var(--mode-art-sq-dark)" />
            <rect x="168" y="76" width="32" height="30" rx="2" fill="var(--mode-art-sq-dark)" />
            <rect x="200" y="76" width="32" height="30" rx="2" fill="var(--mode-art-sq-light)" />
            {/* Brass corner hinge tabs */}
            <rect x="155" y="40" width="10" height="8" rx="2" fill="var(--mode-art-accent)" />
            <rect x="155" y="104" width="10" height="8" rx="2" fill="var(--mode-art-accent)" />
          </g>
          {/* Left pawn facing right */}
          <circle cx="104" cy="60" r="8" fill="var(--mode-art-face)" stroke="var(--mode-art-edge)" strokeWidth="1.5" />
          <path d="M93 90 L98 69 H110 L115 90 Z" fill="var(--mode-art-face)" stroke="var(--mode-art-edge)" strokeWidth="1.5" strokeLinejoin="round" />
          {/* Right pawn (rotates upside-down hint when face-to-face is ON) */}
          <g
            style={{
              transform: faceToFace ? "rotate(180deg)" : "rotate(0deg)",
              transformOrigin: "216px 76px",
              transition: "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)",
            }}
            className="mode-art-pawn-top"
          >
            <circle cx="216" cy="60" r="8" fill="var(--mode-art-accent)" stroke="var(--mode-art-edge)" strokeWidth="1.5" />
            <path d="M205 90 L210 69 H222 L227 90 Z" fill="var(--mode-art-accent)" stroke="var(--mode-art-edge)" strokeWidth="1.5" strokeLinejoin="round" />
          </g>
        </svg>
      )}

      {kind === "letter" && (
        <svg viewBox="0 0 320 152" className="mode-art-svg" fill="none">
          <ellipse cx="160" cy="126" rx="102" ry="11" fill="var(--mode-art-shadow)" />
          {/* Sealed correspondence envelope / glazed card */}
          <rect x="78" y="34" width="164" height="86" rx="12" fill="var(--mode-art-face)" stroke="var(--mode-art-edge)" strokeWidth="2.5" />
          {/* Top flap fold */}
          <path d="M82 38 L160 88 L238 38" stroke="var(--mode-art-edge)" strokeWidth="2" fill="var(--mode-art-body)" fillOpacity="0.24" strokeLinejoin="round" />
          {/* 6 subtle room-code tile marks */}
          {[0, 1, 2, 3, 4, 5].map((slot) => (
            <rect
              key={slot}
              x={106 + slot * 19}
              y={100}
              width="13"
              height="10"
              rx="2.5"
              fill="var(--mode-art-sq-dark)"
              opacity="0.32"
            />
          ))}
          {/* Wax / ceramic seal medallion */}
          <circle cx="160" cy="80" r="17" fill="var(--mode-art-accent)" stroke="var(--mode-art-edge)" strokeWidth="2" />
          <circle cx="160" cy="80" r="12" fill="none" stroke="var(--mode-art-glint)" strokeWidth="1.2" opacity="0.65" />
          {/* Tiny crown mark inside seal */}
          <path d="M153 84 L154 76 L160 80 L166 76 L167 84 Z" fill="var(--mode-art-ink)" />
        </svg>
      )}

      {kind === "emblem" && (
        <svg viewBox="0 0 320 152" className="mode-art-svg" fill="none">
          <ellipse cx="160" cy="124" rx="74" ry="11" fill="var(--mode-art-shadow)" />
          <rect x="112" y="28" width="96" height="92" rx="20" fill="var(--mode-art-body)" stroke="var(--mode-art-edge)" strokeWidth="2.5" />
          <circle cx="160" cy="56" r="12" fill="var(--mode-art-accent)" />
          <path d="M138 102 L147 72 H173 L182 102 Z" fill="var(--mode-art-face)" stroke="var(--mode-art-edge)" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}
