"use client";

import React, { useCallback, useMemo, useRef, useState } from "react";
import { formatEvalLabel } from "@/components/chess/bot-helpers";
import type { AnalyzedMove, AnalyzedPositionEval } from "@/lib/analysis/types";

interface EvalGraphProps {
  positions: readonly AnalyzedPositionEval[];
  moves: readonly AnalyzedMove[];
  totalPlies: number;
  selectedPly: number;
  onSelectPly: (ply: number) => void;
}

const SVG_W = 720;
const SVG_H = 190;
const PAD_L = 36;
const PAD_R = 16;
const PAD_T = 18;
const PAD_B = 22;
const CHART_W = SVG_W - PAD_L - PAD_R;
const CHART_H = SVG_H - PAD_T - PAD_B;

/**
 * Interactive SVG evaluation graph plotting White's win% (`0..100`) across plies.
 * Hovering updates only the internal preview tooltip so the chessboard never re-renders on hover;
 * tap/drag/keyboard updates `selectedPly`.
 */
export const EvalGraph = React.memo(function EvalGraph({
  positions,
  moves,
  totalPlies,
  selectedPly,
  onSelectPly,
}: EvalGraphProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);
  const [hoveredPly, setHoveredPly] = useState<number | null>(null);

  const maxEvaluatedIdx = Math.max(0, positions.length - 1);
  const denominator = Math.max(1, totalPlies);

  const points = useMemo(
    () =>
      positions.map((pos) => {
        const x = PAD_L + (pos.ply / denominator) * CHART_W;
        const y = PAD_T + CHART_H - (pos.whiteWinPct / 100) * CHART_H;
        return { ...pos, x, y };
      }),
    [positions, denominator],
  );

  const moveByPly = useMemo(() => {
    const map = new Map<number, AnalyzedMove>();
    for (const m of moves) map.set(m.ply, m);
    return map;
  }, [moves]);

  const { linePath, areaPath } = useMemo(() => {
    if (points.length === 0) return { linePath: "", areaPath: "" };
    if (points.length === 1) {
      const p = points[0];
      const base = PAD_T + CHART_H;
      return {
        linePath: `M ${p.x} ${p.y} L ${p.x + 8} ${p.y}`,
        areaPath: `M ${p.x} ${p.y} L ${p.x + 8} ${p.y} L ${p.x + 8} ${base} L ${p.x} ${base} Z`,
      };
    }

    const lPath = points
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(" ");
    const first = points[0];
    const last = points[points.length - 1];
    const baseline = PAD_T + CHART_H;
    const aPath = `${lPath} L ${last.x.toFixed(1)} ${baseline} L ${first.x.toFixed(1)} ${baseline} Z`;
    return { linePath: lPath, areaPath: aPath };
  }, [points]);

  const mistakeMarkers = useMemo(
    () =>
      points.filter((pt) => {
        const m = moveByPly.get(pt.ply);
        return m && (m.label === "mistake" || m.label === "blunder");
      }),
    [moveByPly, points],
  );

  const plyFromClientX = useCallback(
    (clientX: number): number | null => {
      const el = svgRef.current;
      if (!el || positions.length === 0) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const relX = ((clientX - rect.left) / rect.width) * SVG_W;
      const ratio = Math.max(0, Math.min(1, (relX - PAD_L) / CHART_W));
      const candidate = Math.round(ratio * denominator);
      return Math.max(0, Math.min(maxEvaluatedIdx, candidate));
    },
    [denominator, maxEvaluatedIdx, positions.length],
  );

  const activeDisplayPly =
    hoveredPly !== null ? Math.min(hoveredPly, maxEvaluatedIdx) : Math.min(selectedPly, maxEvaluatedIdx);
  const activePoint = points[activeDisplayPly] ?? points[0];
  const selectedPoint = points[Math.min(selectedPly, maxEvaluatedIdx)] ?? points[0];
  const activeMove = activePoint ? moveByPly.get(activePoint.ply) : undefined;
  const activeEvalText = activePoint ? formatEvalLabel(activePoint.whiteScore) : "0.0";
  const midY = PAD_T + CHART_H / 2;

  const accessibleSummary = useMemo(() => {
    const mistakeCount = moves.filter((m) => m.label === "mistake").length;
    const blunderCount = moves.filter((m) => m.label === "blunder").length;
    return `Evaluation curve for ${positions.length} positions. Currently showing move ${selectedPly}: eval ${activeEvalText}, White win chance ${activePoint ? Math.round(activePoint.whiteWinPct) : 50}%. ${mistakeCount} mistakes and ${blunderCount} blunders marked.`;
  }, [activeEvalText, activePoint, moves, positions.length, selectedPly]);

  if (positions.length === 0) {
    return (
      <div className="rounded-2xl p-4 bg-[var(--surface-panel-dark)] text-center text-xs font-bold text-slate-400">
        Waiting for first evaluation…
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col gap-2">
      {/* Header Eval Readout */}
      <div className="flex items-center justify-between gap-2 flex-wrap px-1">
        <div className="flex items-center gap-2 text-xs font-black text-amber-200">
          <span>{hoveredPly !== null ? `Preview ply ${activeDisplayPly}` : `Ply ${selectedPly}`}</span>
          {activeMove && (
            <span className="font-mono text-amber-300">
              {Math.ceil(activeMove.ply / 2)}
              {activeMove.side === "white" ? "." : "..."} {activeMove.san} {activeMove.mark}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="camp-badge camp-badge-yellow !text-[11px] !py-0.5 !px-2 font-mono">
            {activeEvalText}
          </span>
          <span className="text-[11px] text-amber-200/80 tabular-nums">
            W {Math.round(activePoint?.whiteWinPct ?? 50)}%
          </span>
        </div>
      </div>

      {/* SVG Container */}
      <div
        className="relative w-full rounded-2xl overflow-hidden p-2"
        style={{
          background:
            "linear-gradient(145deg, rgba(35, 23, 10, 0.78) 0%, rgba(20, 12, 5, 0.92) 100%)",
          boxShadow:
            "inset 3px 3px 8px rgba(20, 12, 4, 0.55), inset -3px -3px 8px rgba(255, 200, 120, 0.06)",
          border: "1px solid rgba(180, 130, 70, 0.22)",
        }}
      >
        <p className="sr-only">{accessibleSummary}</p>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          role="slider"
          tabIndex={0}
          aria-label="Evaluation graph"
          aria-valuemin={0}
          aria-valuemax={maxEvaluatedIdx}
          aria-valuenow={selectedPly}
          aria-valuetext={accessibleSummary}
          className="w-full h-auto select-none cursor-pointer touch-none focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-xl"
          onPointerDown={(e) => {
            draggingRef.current = true;
            const next = plyFromClientX(e.clientX);
            if (next !== null) onSelectPly(next);
          }}
          onPointerMove={(e) => {
            const next = plyFromClientX(e.clientX);
            if (next === null) return;
            setHoveredPly(next);
            if (draggingRef.current) onSelectPly(next);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
          onPointerLeave={() => {
            draggingRef.current = false;
            setHoveredPly(null);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft") {
              e.preventDefault();
              onSelectPly(Math.max(0, selectedPly - 1));
            } else if (e.key === "ArrowRight") {
              e.preventDefault();
              onSelectPly(Math.min(maxEvaluatedIdx, selectedPly + 1));
            } else if (e.key === "Home") {
              e.preventDefault();
              onSelectPly(0);
            } else if (e.key === "End") {
              e.preventDefault();
              onSelectPly(maxEvaluatedIdx);
            }
          }}
        >
          <defs>
            <linearGradient id="evalAreaFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-stroke)" stopOpacity="0.38" />
              <stop offset="55%" stopColor="var(--chart-mid)" stopOpacity="0.14" />
              <stop offset="100%" stopColor="var(--chart-end)" stopOpacity="0.02" />
            </linearGradient>
          </defs>

          {/* 50% Equal Dashed Baseline */}
          <line
            x1={PAD_L}
            y1={midY}
            x2={PAD_L + CHART_W}
            y2={midY}
            stroke="rgba(251, 191, 36, 0.35)"
            strokeDasharray="4 3"
            strokeWidth="1.5"
          />

          {/* Y Axis Guides: W / = / B */}
          <text x={PAD_L - 8} y={PAD_T + 8} textAnchor="end" fill="rgba(245, 228, 176, 0.95)" fontSize="11" fontWeight="800">
            W
          </text>
          <text x={PAD_L - 8} y={midY + 4} textAnchor="end" fill="rgba(232, 214, 190, 0.92)" fontSize="11" fontWeight="700">
            50
          </text>
          <text x={PAD_L - 8} y={PAD_T + CHART_H} textAnchor="end" fill="rgba(222, 196, 160, 0.95)" fontSize="11" fontWeight="800">
            B
          </text>

          {/* Filled Area */}
          {areaPath && <path d={areaPath} fill="url(#evalAreaFill)" />}

          {/* Win% Curve */}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke="var(--chart-stroke)"
              strokeWidth="2.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {/* Selected Ply Vertical Guide */}
          {selectedPoint && (
            <line
              x1={selectedPoint.x}
              y1={PAD_T}
              x2={selectedPoint.x}
              y2={PAD_T + CHART_H}
              stroke="rgba(251, 191, 36, 0.75)"
              strokeWidth="2"
            />
          )}

          {/* Mistake & Blunder Markers */}
          {mistakeMarkers.map((pt) => {
            const m = moveByPly.get(pt.ply)!;
            const isBlunder = m.label === "blunder";
            return (
              <circle
                key={pt.ply}
                cx={pt.x}
                cy={pt.y}
                r={pt.ply === selectedPly ? "6.5" : "4.5"}
                fill={isBlunder ? "var(--chart-blunder)" : "var(--chart-mistake)"}
                stroke="var(--chart-node-stroke)"
                strokeWidth="2"
              />
            );
          })}

          {/* Selected Ply Dot */}
          {selectedPoint && (
            <circle
              cx={selectedPoint.x}
              cy={selectedPoint.y}
              r="5.5"
              fill="var(--chart-warn)"
              stroke="var(--chart-node-stroke)"
              strokeWidth="2"
            />
          )}
        </svg>
      </div>
    </div>
  );
});
