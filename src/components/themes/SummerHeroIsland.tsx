"use client";

import React, { useEffect, useState } from "react";
import { PieceIcon } from "@/components/chess/pieces";
import type { PieceCode } from "@/components/chess/pieces";

/**
 * Exact Italian Game after 1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 (64 squares, a8..h1).
 * Last move: f8 -> c5 (highlighted cleanly with --board-last-move).
 */
const ITALIAN_POSITION: readonly (PieceCode | null)[] = [
  // Rank 8
  "bR", null, "bB", "bQ", "bK", null, "bN", "bR",
  // Rank 7
  "bP", "bP", "bP", "bP", null, "bP", "bP", "bP",
  // Rank 6
  null, null, "bN", null, null, null, null, null,
  // Rank 5
  null, null, "bB", null, "bP", null, null, null,
  // Rank 4
  null, null, "wB", null, "wP", null, null, null,
  // Rank 3
  null, null, null, null, null, "wN", null, null,
  // Rank 2
  "wP", "wP", "wP", "wP", null, "wP", "wP", "wP",
  // Rank 1
  "wR", "wN", "wB", "wQ", "wK", null, null, "wR",
];

// Square indices for f8 (index 5) and c5 (index 26)
const LAST_MOVE_FROM = 5;
const LAST_MOVE_TO = 26;

/**
 * Hero artifact for SUMMER-2 ("Glazed Terracotta, Poolside Island").
 * Home page only; lazily mounted while Summer is active.
 * Zero hex literals (uses semantic tokens from summer.css).
 */
export function SummerHeroIsland() {
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    const syncVisibility = () => setIsHidden(document.hidden);
    if (document.hidden) queueMicrotask(syncVisibility);
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, []);

  return (
    <div
      data-testid="summer-hero-island"
      data-paused={isHidden ? "true" : "false"}
      className="summer-hero-stage relative w-full aspect-square max-w-[360px] sm:max-w-[440px] lg:max-w-[490px] mx-auto select-none"
    >
      {/* Sky backdrop + sun arc + disc + 2 slow clay clouds */}
      <div
        aria-hidden="true"
        className="summer-hero-sky absolute inset-0 rounded-[36px] overflow-hidden border border-[var(--glaze-white)]"
      >
        <svg
          viewBox="0 0 400 220"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-0 w-full h-[58%] pointer-events-none"
        >
          {/* Dashed solar arc behind the island */}
          <path
            d="M 36 168 Q 200 18 364 168"
            fill="none"
            stroke="var(--glaze-white)"
            strokeOpacity="0.45"
            strokeWidth="1.5"
            strokeDasharray="4 6"
          />
        </svg>

        {/* Sun disc tracking --sun-x / --sun-y behind the island */}
        <div className="summer-hero-sun-disc" />

        {/* Two drifting soft-clay clouds (90s horizontal transit, away from headline) */}
        <div className="summer-hero-cloud-a">
          <svg viewBox="0 0 96 36" width="84" height="32">
            <path
              d="M16 30 H78 A11 11 0 0 0 76 9 A16 16 0 0 0 46 6 A14 14 0 0 0 21 12 A9 9 0 0 0 16 30 Z"
              fill="var(--glaze-white)"
              fillOpacity="0.88"
            />
          </svg>
        </div>
        <div className="summer-hero-cloud-b">
          <svg viewBox="0 0 80 30" width="66" height="25">
            <path
              d="M14 25 H65 A9 9 0 0 0 63 8 A13 13 0 0 0 38 6 A10 10 0 0 0 14 25 Z"
              fill="var(--glaze-white)"
              fillOpacity="0.72"
            />
          </svg>
        </div>
      </div>

      {/* Island soft sun-cast water shadow beneath slab */}
      <div aria-hidden="true" className="summer-island-shadow" />

      {/* Rising Cut-Away Terracotta Island Slab */}
      <div className="summer-island-arrival relative z-10 w-full h-full flex items-center justify-center p-4 sm:p-6 pt-12 sm:pt-14">
        <div className="summer-island-slab relative w-full max-w-[330px] sm:max-w-[385px] aspect-square">
          {/* Cut-away geological strata skirt (front & right depth walls: Coping -> Sand -> Water -> Terracotta) */}
          <div aria-hidden="true" className="summer-island-strata">
            <span className="strata-coping" />
            <span className="strata-sand" />
            <span className="strata-water" />
            <span className="strata-bisque" />
          </div>

          {/* Sunlit Terrace Deck */}
          <div className="summer-island-deck relative w-full h-full rounded-[28px] p-2.5 sm:p-3.5 flex flex-col justify-between overflow-hidden">
            {/* Board + Pool Bay top deck row */}
            <div className="relative z-10 flex items-stretch gap-2 flex-1 min-h-0">
              {/* 8x8 Glazed Tile Chessboard: Italian Game 3...Bc5 */}
              <div
                aria-label="Preview board showing Italian Game position"
                className="summer-hero-board relative flex-1 grid grid-cols-8 grid-rows-8 rounded-[10px] overflow-hidden border-2 border-[var(--glaze-white)]"
              >
                {ITALIAN_POSITION.map((piece, idx) => {
                  const row = Math.floor(idx / 8);
                  const col = idx % 8;
                  const isLight = (row + col) % 2 === 0;
                  const isLastMove =
                    idx === LAST_MOVE_FROM || idx === LAST_MOVE_TO;
                  return (
                    <div
                      key={idx}
                      data-square={idx}
                      style={
                        isLastMove
                          ? { boxShadow: "var(--board-last-move-ring)" }
                          : undefined
                      }
                      className={`relative flex items-center justify-center ${
                        isLight
                          ? "bg-[var(--board-sq-light)]"
                          : "bg-[var(--board-sq-dark)]"
                      }`}
                    >
                      {piece && (
                        <span className="summer-billboard-piece relative z-10 flex items-center justify-center w-[88%] h-[88%]">
                          <PieceIcon piece={piece} size={28} alt="" />
                        </span>
                      )}
                    </div>
                  );
                })}

                {/* Palm tree shadow gently dappling ONLY the back corner of hero terrace board */}
                <div
                  aria-hidden="true"
                  className="summer-hero-palm-shadow pointer-events-none"
                />
              </div>

              {/* Integrated Pool Bay along the island edge + Inflatable Knight Float (#1 Hero Artifact) */}
              <div
                aria-hidden="true"
                className="summer-island-pool relative w-14 sm:w-16 rounded-[14px] overflow-hidden shrink-0 flex items-center justify-center"
              >
                <div className="summer-pool-wave-a" />
                <div className="summer-pool-wave-b" />

                {/* 1) INFLATABLE KNIGHT POOL FLOAT (glossy coral vinyl, +-1.2deg 7s bob, zero face) */}
                <svg
                  data-testid="summer-prop-knight-float"
                  viewBox="0 0 64 72"
                  width="54"
                  height="60"
                  className="summer-float-bob relative z-10"
                >
                  <defs>
                    <linearGradient id="smCoralVinyl" x1="15%" y1="10%" x2="85%" y2="90%">
                      <stop offset="0%" stopColor="var(--glaze-white)" stopOpacity="0.45" />
                      <stop offset="28%" stopColor="var(--accent-brand)" />
                      <stop offset="100%" stopColor="var(--bisque-edge)" />
                    </linearGradient>
                  </defs>
                  {/* Water cast ring shadow */}
                  <ellipse
                    cx="32"
                    cy="48"
                    rx="21"
                    ry="14"
                    fill="var(--ink-dark)"
                    fillOpacity="0.22"
                  />
                  {/* Ring tube */}
                  <ellipse
                    cx="32"
                    cy="42"
                    rx="22"
                    ry="15"
                    fill="url(#smCoralVinyl)"
                    stroke="var(--bisque-edge)"
                    strokeWidth="1.5"
                  />
                  <ellipse
                    cx="32"
                    cy="41"
                    rx="10"
                    ry="6.5"
                    fill="var(--pool-teal)"
                  />
                  {/* Sculpted chess knight neck & crest (vinyl sheen, no face) */}
                  <path
                    d="M25 38 C23 26, 26 15, 34 11 C39 9, 44 13, 44 18 L39 22 C37 25, 39 30, 39 37 Z"
                    fill="url(#smCoralVinyl)"
                    stroke="var(--bisque-edge)"
                    strokeWidth="1.2"
                    strokeLinejoin="round"
                  />
                  {/* Specular vinyl highlight */}
                  <path
                    d="M17 38 A14 8 0 0 1 30 31"
                    fill="none"
                    stroke="var(--glaze-white)"
                    strokeOpacity="0.72"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
            </div>

            {/* Sunlit Foreground SandApron Props: 4) Brass Gnomon, 2) Sandcastle Rook, 3) Palm Canopy */}
            <div
              aria-hidden="true"
              className="relative z-20 mt-2 flex items-end justify-between px-1 h-9 sm:h-11"
            >
              {/* 4) BRASS GNOMON SUNDIAL */}
              <svg
                data-testid="summer-prop-gnomon"
                viewBox="0 0 48 36"
                width="42"
                height="32"
                className="overflow-visible"
              >
                <defs>
                  <linearGradient id="smBrass" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--glaze-white)" />
                    <stop offset="45%" stopColor="var(--sand-dune)" />
                    <stop offset="100%" stopColor="var(--bisque-edge)" />
                  </linearGradient>
                </defs>
                <ellipse
                  cx="24"
                  cy="27"
                  rx="16"
                  ry="6"
                  fill="var(--glaze-white)"
                  stroke="var(--bisque-edge)"
                  strokeWidth="1.5"
                />
                <polygon
                  points="20,25 29,25 14,31"
                  fill="var(--ink-dark)"
                  fillOpacity="0.24"
                  className="summer-gnomon-shadow"
                />
                <polygon
                  points="26,5 30,25 19,25"
                  fill="url(#smBrass)"
                  stroke="var(--bisque-edge)"
                  strokeWidth="1"
                  strokeLinejoin="round"
                />
              </svg>

              {/* 2) SANDCASTLE ROOK */}
              <svg
                data-testid="summer-prop-sandcastle"
                viewBox="0 0 48 44"
                width="40"
                height="36"
                className="overflow-visible"
              >
                <ellipse
                  cx="24"
                  cy="38"
                  rx="18"
                  ry="5"
                  fill="var(--sand-dune)"
                />
                <polygon
                  points="14,35 34,35 28,41 8,41"
                  fill="var(--ink-dark)"
                  fillOpacity="0.2"
                  className="summer-prop-shadow"
                />
                <path
                  d="M14 14 H18 V18 H22 V14 H26 V18 H30 V14 H34 V22 L32 35 H16 L14 22 Z"
                  fill="var(--sand-dune)"
                  stroke="var(--bisque-edge)"
                  strokeWidth="1.5"
                  strokeLinejoin="round"
                />
                <path
                  d="M17 18 H31"
                  stroke="var(--glaze-white)"
                  strokeOpacity="0.7"
                  strokeWidth="1.5"
                />
              </svg>

              {/* 3) PALM TREE (shadow caster on right terrace corner) */}
              <svg
                data-testid="summer-prop-palm"
                viewBox="0 0 56 54"
                width="48"
                height="46"
                className="overflow-visible -mt-4"
              >
                {/* Curved terracotta-bark trunk */}
                <path
                  d="M32 48 Q26 30 22 14"
                  fill="none"
                  stroke="var(--bisque-edge)"
                  strokeWidth="4.5"
                  strokeLinecap="round"
                />
                {/* Sculpted palm fronds in deep & lagoon teal */}
                <path
                  d="M22 15 Q10 6 4 16 Q13 17 22 15 Z"
                  fill="var(--pool-teal)"
                />
                <path
                  d="M22 15 Q16 2 30 4 Q27 11 22 15 Z"
                  fill="var(--lagoon-aqua)"
                />
                <path
                  d="M22 15 Q38 6 46 17 Q34 18 22 15 Z"
                  fill="var(--pool-teal)"
                />
                <path
                  d="M22 15 Q36 22 39 30 Q29 24 22 15 Z"
                  fill="var(--lagoon-aqua)"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
