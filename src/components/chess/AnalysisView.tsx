"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowLeftRight,
  ChevronLeft,
  ChevronRight,
  Cpu,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  X,
} from "lucide-react";
import { MemoizedChessboard } from "./MemoizedChessboard";
import { PlayerCard } from "./PlayerCard";
import { SideCapturedPieces } from "./CapturedPieces";
import { EvalGraph } from "./EvalGraph";
import { formatEvalLabel } from "./bot-helpers";
import { useGameAnalysis } from "./useGameAnalysis";
import { ErrorBanner } from "@/components/ui/error-banner";
import { SlidingSelector } from "@/components/ui/SlidingSelector";
import { OverlayDialog } from "@/components/ui/OverlayPortal";
import { computeCaptureSummary } from "@/lib/captured";
import { buildReplayPositions, type ReplayPosition } from "@/lib/match-replay";
import {
  ANALYSIS_SPEED_PRESETS,
  MOVE_LABEL_META,
} from "@/lib/analysis/config";
import { formatAnalysisEstimate } from "@/lib/analysis/math";
import type {
  AnalysisSpeedId,
  AnalyzedMove,
  GameAnalysisResult,
  MoveLabel,
} from "@/lib/analysis/types";
import type { CoachReportsMap, StoredCoachReport } from "@/lib/coach/types";

const DynamicCoachPanel = dynamic(
  () => import("./CoachPanel").then((mod) => mod.CoachPanel),
  {
    ssr: false,
    loading: () => (
      <div className="camp-card-dark rounded-2xl p-6 text-center text-xs font-bold text-amber-200/80">
        Loading coach…
      </div>
    ),
  },
);

interface AnalysisViewProps {
  pgn: string;
  playerColor: "white" | "black";
  playerName?: string | null;
  opponentName?: string | null;
  initialAnalysis?: GameAnalysisResult | null;
  matchId?: number | null;
  canPersist?: boolean;
  result?: "win" | "loss" | "draw";
  resultReason?: string | null;
  openingEco?: string | null;
  openingName?: string | null;
  initialCoachReports?: CoachReportsMap | null;
  onCoachReportSaved?: (report: StoredCoachReport) => void;
  onAnalysisSaved?: (analysis: GameAnalysisResult) => void;
  onSwitchToReplay?: () => void;
  onClose?: () => void;
  isOverlay?: boolean;
}

const BOARD_STYLE: React.CSSProperties = { maxWidth: "min(92vw, 470px)" };
const noopDrop = () => false;
const noopClick = () => {};

const LABEL_ORDER: readonly MoveLabel[] = [
  "best",
  "good",
  "inaccuracy",
  "mistake",
  "blunder",
];

function formatAcc(val: number | null): string {
  return val === null ? "—" : `${val.toFixed(1)}%`;
}

export function AnalysisView({
  pgn,
  playerColor,
  playerName,
  opponentName,
  initialAnalysis = null,
  matchId = null,
  canPersist = false,
  result = "draw",
  resultReason = null,
  openingEco = null,
  openingName = null,
  initialCoachReports = null,
  onCoachReportSaved,
  onAnalysisSaved,
  onSwitchToReplay,
  onClose,
  isOverlay = false,
}: AnalysisViewProps) {
  const positions = useMemo(() => buildReplayPositions(pgn), [pgn]);
  const maxPly = Math.max(0, positions.length - 1);

  const [selectedPly, setSelectedPly] = useState(0);
  const [orientation, setOrientation] = useState<"white" | "black">(playerColor);
  const [mobileTab, setMobileTab] = useState<"board" | "graph" | "moves" | "coach">("board");
  const [desktopPanel, setDesktopPanel] = useState<"analysis" | "coach">("analysis");
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const moveListContainerRef = useRef<HTMLDivElement | null>(null);
  const activeMoveRef = useRef<HTMLButtonElement | null>(null);

  const {
    speed,
    setSpeed,
    status,
    analysis,
    completedCount,
    totalCount,
    error,
    startAnalysis,
    cancelAnalysis,
  } = useGameAnalysis({
    pgn,
    initialAnalysis,
    onComplete: async (result) => {
      if (!canPersist || !matchId) return;
      try {
        const res = await fetch(`/api/matches/${matchId}/analysis`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(result),
        });
        if (!res.ok) {
          setSaveNotice("Analysis finished (could not save to account).");
          return;
        }
        setSaveNotice(null);
        onAnalysisSaved?.(result);
      } catch {
        setSaveNotice("Analysis finished (could not save to account).");
      }
    },
  });

  // Global Left/Right/Home/End shortcuts for stepping
  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        setSelectedPly((p) => Math.max(0, p - 1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        setSelectedPly((p) => Math.min(maxPly, p + 1));
      } else if (e.key === "Home") {
        e.preventDefault();
        setSelectedPly(0);
      } else if (e.key === "End") {
        e.preventDefault();
        setSelectedPly(maxPly);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [maxPly]);

  // Scroll ONLY inside the moves list box so arrow keys never scroll the outer viewport away from the board
  useEffect(() => {
    const container = moveListContainerRef.current;
    const el = activeMoveRef.current;
    if (!container || !el) return;
    const childTop = el.offsetTop;
    const childBottom = childTop + el.offsetHeight;
    if (childTop < container.scrollTop) {
      container.scrollTop = childTop;
    } else if (childBottom > container.scrollTop + container.clientHeight) {
      container.scrollTop = childBottom - container.clientHeight;
    }
  }, [selectedPly, mobileTab]);

  const safePly = Math.min(selectedPly, maxPly);
  const currentReplayPos = positions[safePly] ?? positions[0];
  const currentEval = analysis?.positions[safePly] ?? null;
  const currentMoveAnalysis: AnalyzedMove | null =
    safePly >= 1 && analysis?.moves[safePly - 1] ? analysis.moves[safePly - 1] : null;

  const moveByPly = useMemo(() => {
    const map = new Map<number, AnalyzedMove>();
    if (analysis) {
      for (const m of analysis.moves) map.set(m.ply, m);
    }
    return map;
  }, [analysis]);

  const movePairs = useMemo(() => {
    const pairs: Array<{
      moveNumber: number;
      white: ReplayPosition;
      black?: ReplayPosition;
    }> = [];
    for (let i = 1; i < positions.length; i += 2) {
      pairs.push({
        moveNumber: Math.floor((i - 1) / 2) + 1,
        white: positions[i],
        black: positions[i + 1],
      });
    }
    return pairs;
  }, [positions]);

  // Highlight played move AND recommended best move in distinct colors when not best
  const squareStyles = useMemo<Record<string, React.CSSProperties>>(() => {
    const styles: Record<string, React.CSSProperties> = {};
    if (currentReplayPos?.from && currentReplayPos?.to) {
      const playedColor =
        currentMoveAnalysis?.label === "blunder"
          ? "rgba(248, 113, 113, 0.38)"
          : currentMoveAnalysis?.label === "mistake"
            ? "rgba(251, 146, 60, 0.36)"
            : "rgba(245, 158, 11, 0.28)";
      styles[currentReplayPos.from] = { backgroundColor: playedColor };
      styles[currentReplayPos.to] = { backgroundColor: playedColor };
    }

    if (
      currentMoveAnalysis &&
      !currentMoveAnalysis.isEngineBest &&
      currentMoveAnalysis.bestFrom &&
      currentMoveAnalysis.bestTo
    ) {
      const bestHighlight: React.CSSProperties = {
        backgroundColor: "rgba(16, 185, 129, 0.28)",
        boxShadow: "inset 0 0 0 2px rgba(52, 211, 153, 0.9)",
      };
      styles[currentMoveAnalysis.bestFrom] = {
        ...styles[currentMoveAnalysis.bestFrom],
        ...bestHighlight,
      };
      styles[currentMoveAnalysis.bestTo] = {
        ...styles[currentMoveAnalysis.bestTo],
        ...bestHighlight,
      };
    }

    return styles;
  }, [currentMoveAnalysis, currentReplayPos]);

  const captureSummary = useMemo(
    () => computeCaptureSummary(currentReplayPos.fen),
    [currentReplayPos.fen],
  );

  if (!pgn || !pgn.trim() || maxPly === 0) {
    return (
      <div className="camp-card-canvas p-8 text-center max-w-md mx-auto w-full">
        <h2 className="text-lg font-black text-gray-900 mb-2">
          Analysis not available
        </h2>
        <p className="text-sm text-gray-700 font-medium mb-4">
          Moves weren&apos;t saved for this game, so Stockfish analysis cannot run.
        </p>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="camp-btn camp-btn-yellow min-h-[44px] !py-2 !px-5 !text-xs font-black"
          >
            Close
          </button>
        )}
      </div>
    );
  }

  const yourName = playerName || "You";
  const oppName = opponentName || "Opponent";
  const whiteName = playerColor === "white" ? yourName : oppName;
  const blackName = playerColor === "black" ? yourName : oppName;
  const topColor: "white" | "black" = orientation === "white" ? "black" : "white";
  const bottomColor: "white" | "black" = orientation;
  const topName = topColor === "white" ? whiteName : blackName;
  const bottomName = bottomColor === "white" ? whiteName : blackName;
  const activeTurn = currentReplayPos.fen.split(" ")[1] === "b" ? "black" : "white";

  const preset = ANALYSIS_SPEED_PRESETS[speed];
  const progressPct =
    totalCount > 0 ? Math.min(100, Math.round((completedCount / totalCount) * 100)) : 0;

  const renderBoardBlock = (
    <div className="w-full flex flex-col items-center gap-2.5">
      <PlayerCard
        color={topColor}
        name={topName}
        isTurn={activeTurn === topColor}
        isYou={topColor === playerColor}
        isCompact
        inputId="analysis-top-player"
        capturedSlot={<SideCapturedPieces summary={captureSummary} side={topColor} compact />}
      />

      <MemoizedChessboard
        boardId={`analysis-board-${matchId ?? "live"}`}
        position={currentReplayPos.fen}
        orientation={orientation}
        squareStyles={squareStyles}
        animationDurationInMs={120}
        wrapperStyle={BOARD_STYLE}
        onPieceDrop={noopDrop}
        onSquareClick={noopClick}
      />

      <PlayerCard
        color={bottomColor}
        name={bottomName}
        isTurn={activeTurn === bottomColor}
        isYou={bottomColor === playerColor}
        isCompact
        inputId="analysis-bottom-player"
        capturedSlot={<SideCapturedPieces summary={captureSummary} side={bottomColor} compact />}
      />

      {/* Move Feedback + Step Controls */}
      <div className="w-full camp-card-dark rounded-2xl p-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="font-black text-amber-200">
              Move {safePly}/{maxPly}
            </span>
            {currentMoveAnalysis && (
              <span
                className={`camp-badge !text-[11px] !py-0.5 !px-2 ${
                  MOVE_LABEL_META[currentMoveAnalysis.label].badgeClass
                }`}
              >
                {currentMoveAnalysis.mark} {MOVE_LABEL_META[currentMoveAnalysis.label].label}
              </span>
            )}
            {currentMoveAnalysis &&
              !currentMoveAnalysis.isEngineBest &&
              currentMoveAnalysis.bestFrom &&
              currentMoveAnalysis.bestTo && (
                <span className="text-[11px] font-bold text-emerald-300 font-mono">
                  Best: {currentMoveAnalysis.bestFrom}→{currentMoveAnalysis.bestTo}
                </span>
              )}
          </div>

          <div className="flex items-center gap-2">
            {currentEval && (
              <span className="camp-badge camp-badge-yellow !text-[11px] !py-0.5 !px-2 font-mono">
                {formatEvalLabel(currentEval.whiteScore)}
              </span>
            )}
            <button
              type="button"
              onClick={() => setOrientation((prev) => (prev === "white" ? "black" : "white"))}
              className="camp-btn camp-btn-slate min-h-[44px] !py-1.5 !px-3 !text-xs font-black inline-flex items-center gap-1.5"
              title="Flip board"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Flip</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedPly(0)}
            disabled={safePly === 0}
            aria-label="First move"
            className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
          >
            <SkipBack className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedPly((p) => Math.max(0, p - 1))}
            disabled={safePly === 0}
            aria-label="Previous move"
            className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedPly((p) => Math.min(maxPly, p + 1))}
            disabled={safePly >= maxPly}
            aria-label="Next move"
            className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
          >
            <ChevronRight className="w-4 h-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedPly(maxPly)}
            disabled={safePly >= maxPly}
            aria-label="Last move"
            className="camp-btn camp-btn-slate min-h-[44px] !p-2 flex items-center justify-center disabled:opacity-40"
          >
            <SkipForward className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  const renderSpeedControls = (
    <div className="camp-card-dark rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <Cpu className="w-4 h-4 text-amber-300" aria-hidden="true" />
          <span className="text-xs font-black uppercase tracking-wider text-amber-200">
            Analysis Speed
          </span>
        </div>
        <span className="text-xs font-bold text-amber-300/85">
          {formatAnalysisEstimate(positions.length, preset.movetimeMs)}
        </span>
      </div>

      <SlidingSelector
        variant="chips"
        ariaLabel="Analysis speed"
        value={speed}
        onChange={setSpeed}
        className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-[var(--surface-well)]"
        options={(Object.keys(ANALYSIS_SPEED_PRESETS) as AnalysisSpeedId[]).map((id) => {
          const item = ANALYSIS_SPEED_PRESETS[id];
          return {
            value: id,
            disabled: status === "running",
            className:
              "min-h-[44px] py-2 px-2 rounded-xl text-xs font-black flex flex-col items-center justify-center gap-0.5 transition-colors disabled:opacity-50",
            activeClassName: "text-[var(--ink-warm-accent)]",
            inactiveClassName: "text-amber-100/85 hover:text-white hover:bg-white/5",
            activeStyle: {
              background: "var(--slide-pill-bg)",
              boxShadow: "var(--clay-shadow-badge)",
            },
            label: (
              <>
                <span>{item.label}</span>
                <span className="text-[10px] font-bold opacity-80">{item.movetimeMs}ms</span>
              </>
            ),
          };
        })}
      />

      {status === "running" ? (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-bold text-amber-200">
            <span>
              Analyzing position {completedCount} of {totalCount}…
            </span>
            <span className="tabular-nums">{progressPct}%</span>
          </div>
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct}
            aria-label="Game analysis progress"
            className="w-full h-2.5 rounded-full bg-[var(--surface-well)] overflow-hidden"
          >
            <div
              className="h-full bg-amber-400 origin-left transition-transform duration-150 motion-reduce:transition-none"
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
          <button
            type="button"
            onClick={cancelAnalysis}
            className="camp-btn camp-btn-red min-h-[44px] w-full !py-2 !text-xs font-black"
          >
            Cancel Analysis
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => void startAnalysis(speed, status === "completed")}
          className="camp-btn camp-btn-yellow min-h-[44px] w-full !py-2.5 !text-xs font-black flex items-center justify-center gap-2"
        >
          {status === "completed" ? (
            <>
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>Re-analyze</span>
            </>
          ) : status === "cancelled" || status === "failed" ? (
            <>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{status === "failed" ? "Retry Analysis" : "Resume Analysis"}</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Analyze Game</span>
            </>
          )}
        </button>
      )}
    </div>
  );

  const renderSummaryCard = analysis && (
    <div className="camp-card-dark rounded-2xl p-4 flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-black uppercase tracking-wider text-amber-200/90">
          Accuracy (simplified)
        </span>
        <span className="text-[11px] font-bold text-slate-400">
          Computer analysis, for learning
        </span>
      </div>

      {/* White vs Black Accuracy + Phase Breakdown */}
      <div className="grid grid-cols-2 gap-2.5">
        {(
          [
            { key: "white", label: `White (${whiteName})`, data: analysis.summary.white },
            { key: "black", label: `Black (${blackName})`, data: analysis.summary.black },
          ] as const
        ).map((side) => (
          <div
            key={side.key}
            className="rounded-xl p-3 bg-[var(--surface-panel-dark)] border border-amber-900/35 flex flex-col gap-1.5 min-w-0"
          >
            <div className="text-[11px] font-bold text-slate-300 truncate">{side.label}</div>
            <div className="text-xl font-black text-amber-300 tabular-nums">
              {formatAcc(side.data.accuracy)}
            </div>
            <div className="text-[11px] text-slate-400 space-y-0.5 tabular-nums">
              <div>Open: {formatAcc(side.data.phaseAccuracy.opening)}</div>
              <div>Mid: {formatAcc(side.data.phaseAccuracy.middlegame)}</div>
              <div>End: {formatAcc(side.data.phaseAccuracy.endgame)}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Clay Badges for Each Label Count */}
      <div className="flex flex-col gap-2">
        {(
          [
            { label: "White", counts: analysis.summary.white.counts },
            { label: "Black", counts: analysis.summary.black.counts },
          ] as const
        ).map((row) => (
          <div key={row.label} className="flex items-center gap-1.5 flex-wrap text-[11px]">
            <span className="font-black text-amber-200/80 w-11 shrink-0">{row.label}:</span>
            {LABEL_ORDER.map((lbl) => {
              const meta = MOVE_LABEL_META[lbl];
              return (
                <span
                  key={lbl}
                  className={`camp-badge ${meta.badgeClass} !text-[10px] !py-0.5 !px-2`}
                  title={`${meta.label}: ${row.counts[lbl]}`}
                >
                  {meta.mark} {row.counts[lbl]}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      {/* Critical Moments */}
      {analysis.summary.criticalMoments.length > 0 && (
        <div className="flex flex-col gap-1.5 pt-1 border-t border-amber-900/30">
          <span className="text-[11px] font-black uppercase tracking-wider text-amber-200/80">
            Critical moments
          </span>
          <div className="flex flex-col gap-1.5">
            {analysis.summary.criticalMoments.map((cm) => (
              <button
                key={cm.ply}
                type="button"
                onClick={() => {
                  setSelectedPly(cm.ply);
                  setMobileTab("board");
                }}
                className="camp-btn camp-btn-slate min-h-[44px] w-full !py-1.5 !px-3 !text-xs font-bold flex items-center justify-between gap-2"
              >
                <span className="font-mono truncate">
                  {Math.ceil(cm.ply / 2)}
                  {cm.side === "white" ? "." : "..."} {cm.san} {cm.mark}
                </span>
                <span className="text-rose-300 font-mono text-[11px] shrink-0">
                  -{cm.loss.toFixed(1)}%
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderGraphBlock = (
    <div className="camp-card-dark rounded-2xl p-4 flex flex-col gap-3">
      {analysis ? (
        <EvalGraph
          positions={analysis.positions}
          moves={analysis.moves}
          totalPlies={maxPly}
          selectedPly={safePly}
          onSelectPly={setSelectedPly}
        />
      ) : (
        <div className="text-xs font-bold text-slate-400 text-center py-6">
          Start analysis to inspect the evaluation curve and move quality breakdown.
        </div>
      )}
    </div>
  );

  const renderMoveListCard = (
    <div className="camp-card-dark rounded-2xl p-4 flex flex-col gap-2">
      <div className="flex items-center justify-between pb-1 border-b border-amber-900/30">
        <span className="text-xs font-black uppercase tracking-wider text-amber-200/80">
          Moves
        </span>
        <span className="text-[11px] font-bold text-slate-400">
          {movePairs.length} {movePairs.length === 1 ? "turn" : "turns"}
        </span>
      </div>

      <div
        ref={moveListContainerRef}
        className="relative max-h-64 overflow-y-auto pr-1 space-y-1"
      >
        {movePairs.map((pair) => {
          const wMove = moveByPly.get(pair.white.ply);
          const bMove = pair.black ? moveByPly.get(pair.black.ply) : undefined;
          const whiteActive = safePly === pair.white.ply;
          const blackActive = pair.black ? safePly === pair.black.ply : false;

          return (
            <div
              key={pair.moveNumber}
              className="grid grid-cols-[2.25rem_1fr_1fr] items-center gap-1.5 text-xs font-mono"
            >
              <span className="text-slate-400 font-bold text-right pr-1 tabular-nums">
                {pair.moveNumber}.
              </span>

              <button
                ref={whiteActive ? activeMoveRef : undefined}
                type="button"
                onClick={() => {
                  setSelectedPly(pair.white.ply);
                  setMobileTab("board");
                }}
                aria-current={whiteActive ? "step" : undefined}
                className={`min-h-[44px] px-2.5 rounded-xl text-left font-bold flex items-center justify-between gap-1 transition-transform duration-150 motion-reduce:transition-none ${
                  whiteActive
                    ? "bg-amber-300 text-amber-950 font-black"
                    : "bg-[var(--surface-panel-dark)]/80 text-amber-100 hover:bg-[var(--surface-panel-dark-elevated)]"
                }`}
              >
                <span className="truncate">{pair.white.san}</span>
                {wMove && (
                  <span
                    aria-label={MOVE_LABEL_META[wMove.label].label}
                    className="text-[11px] font-black shrink-0"
                  >
                    {wMove.mark}
                  </span>
                )}
              </button>

              {pair.black ? (
                <button
                  ref={blackActive ? activeMoveRef : undefined}
                  type="button"
                  onClick={() => {
                    setSelectedPly(pair.black!.ply);
                    setMobileTab("board");
                  }}
                  aria-current={blackActive ? "step" : undefined}
                  className={`min-h-[44px] px-2.5 rounded-xl text-left font-bold flex items-center justify-between gap-1 transition-transform duration-150 motion-reduce:transition-none ${
                    blackActive
                      ? "bg-amber-300 text-amber-950 font-black"
                      : "bg-[var(--surface-panel-dark)]/80 text-amber-100 hover:bg-[var(--surface-panel-dark-elevated)]"
                  }`}
                >
                  <span className="truncate">{pair.black.san}</span>
                  {bMove && (
                    <span
                      aria-label={MOVE_LABEL_META[bMove.label].label}
                      className="text-[11px] font-black shrink-0"
                    >
                      {bMove.mark}
                    </span>
                  )}
                </button>
              ) : (
                <span />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );

  const innerContent = (
    <div className="w-full max-w-5xl mx-auto flex flex-col gap-4 overflow-x-hidden">
      {/* Top Analysis Bar */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="camp-badge camp-badge-yellow !text-xs">
            Computer analysis, for learning
          </span>
          {onSwitchToReplay && (
            <button
              type="button"
              onClick={() => {
                cancelAnalysis();
                onSwitchToReplay();
              }}
              className="camp-btn camp-btn-slate min-h-[44px] !py-1.5 !px-3.5 !text-xs font-black inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Replay View</span>
            </button>
          )}
        </div>

        {onClose && (
          <button
            type="button"
            onClick={() => {
              cancelAnalysis();
              onClose();
            }}
            aria-label="Close analysis"
            className="camp-btn camp-btn-white text-stone-900 min-h-[44px] !py-1.5 !px-3.5 !text-xs font-black inline-flex items-center gap-1.5"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>Close</span>
          </button>
        )}
      </div>

      {error && (
        <ErrorBanner
          title="Analysis interrupted"
          message={`${error} Partial evaluations (${completedCount}/${totalCount}) were kept.`}
          onRetry={() => void startAnalysis(speed, false)}
          retryLabel="Retry"
        />
      )}

      {saveNotice && (
        <div className="rounded-xl px-3 py-2 bg-amber-950/60 border border-amber-700/40 text-xs font-bold text-amber-200">
          {saveNotice}
        </div>
      )}

      {status === "cancelled" && (
        <div className="rounded-xl px-3 py-2 bg-[var(--surface-panel-dark-elevated)] border border-amber-800/40 text-xs font-bold text-amber-200">
          Analysis stopped at {completedCount} of {totalCount} positions. Partial results shown below.
        </div>
      )}

      {/* Mobile Tabs (< lg): Board | Graph | Moves | Coach (once analysis done) */}
      <SlidingSelector
        variant="segmented"
        roleOverride="tablist"
        ariaLabel="Analysis views"
        value={mobileTab}
        onChange={setMobileTab}
        className={`grid gap-1.5 p-1 rounded-2xl bg-[var(--surface-well)] lg:hidden ${
          status === "completed" && analysis ? "grid-cols-4" : "grid-cols-3"
        }`}
        options={(
          [
            { id: "board", label: "Board" },
            { id: "graph", label: "Graph" },
            { id: "moves", label: "Moves" },
            ...(status === "completed" && analysis
              ? [{ id: "coach" as const, label: "Coach" }]
              : []),
          ] as const
        ).map((tab) => ({
          value: tab.id,
          label: tab.label,
          className:
            "min-h-[44px] py-2 px-2 rounded-xl text-xs font-black flex items-center justify-center transition-colors",
          activeClassName: "text-[var(--ink-warm-accent)]",
          inactiveClassName: "text-amber-100/85 hover:text-white hover:bg-white/5",
          activeStyle: {
            background: "var(--slide-pill-bg)",
            boxShadow: "var(--clay-shadow-badge)",
          },
        }))}
      />

      {/* Desktop 2-Column + Mobile Tabbed Body */}
      <div className="w-full flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6">
        <div
          className={`w-full max-w-[min(92vw,470px)] shrink-0 lg:sticky lg:top-4 ${
            mobileTab === "board" ? "block" : "hidden lg:block"
          }`}
        >
          {renderBoardBlock}
        </div>

        <div className="w-full max-w-[min(92vw,520px)] lg:max-w-md flex flex-col gap-4 shrink-0">
          {/* Desktop Panel Toggle: Engine Analysis vs AI Coach (only when analysis finished) */}
          {status === "completed" && analysis && (
            <SlidingSelector
              variant="segmented"
              roleOverride="tablist"
              ariaLabel="Desktop analysis panel"
              value={desktopPanel}
              onChange={setDesktopPanel}
              className="hidden lg:grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[var(--surface-well)]"
              options={[
                {
                  value: "analysis" as const,
                  label: "Engine Analysis",
                  className:
                    "min-h-[44px] py-1.5 px-2 rounded-xl text-xs font-black flex items-center justify-center transition-colors",
                  activeClassName: "text-[var(--ink-warm-accent)]",
                  inactiveClassName: "text-amber-100/80 hover:text-white hover:bg-white/5",
                  activeStyle: {
                    background: "var(--slide-pill-bg)",
                    boxShadow: "var(--clay-shadow-badge)",
                  },
                },
                {
                  value: "coach" as const,
                  label: "Coach",
                  className:
                    "min-h-[44px] py-1.5 px-2 rounded-xl text-xs font-black flex items-center justify-center transition-colors",
                  activeClassName: "text-[var(--ink-warm-accent)]",
                  inactiveClassName: "text-amber-100/80 hover:text-white hover:bg-white/5",
                  activeStyle: {
                    background: "var(--slide-pill-bg)",
                    boxShadow: "var(--clay-shadow-badge)",
                  },
                },
              ]}
            />
          )}

          {/* Coach Panel (lazy-loaded ONLY when Coach tab is active) */}
          {status === "completed" &&
            analysis &&
            (mobileTab === "coach" || desktopPanel === "coach") && (
              <div
                className={
                  mobileTab === "coach" && desktopPanel === "coach"
                    ? "block"
                    : mobileTab === "coach"
                      ? "block lg:hidden"
                      : "hidden lg:block"
                }
              >
                <DynamicCoachPanel
                  pgn={pgn}
                  analysis={analysis}
                  playerColor={playerColor}
                  matchId={matchId}
                  isSignedIn={canPersist}
                  result={result}
                  resultReason={resultReason}
                  openingEco={openingEco}
                  openingName={openingName}
                  initialCoachReports={initialCoachReports}
                  onCoachReportSaved={onCoachReportSaved}
                  onJumpToPly={(ply) => {
                    setSelectedPly(ply);
                    setMobileTab("board");
                  }}
                />
              </div>
            )}

          <div className={desktopPanel === "coach" ? "lg:hidden flex flex-col gap-4" : "flex flex-col gap-4"}>
            <div className={mobileTab === "coach" ? "hidden lg:block" : "block"}>
              {renderSpeedControls}
            </div>

            <div className={mobileTab === "graph" ? "block" : "hidden lg:block"}>
              {renderGraphBlock}
            </div>

            <div className={mobileTab !== "moves" && mobileTab !== "coach" ? "block" : "hidden lg:block"}>
              {renderSummaryCard}
            </div>

            <div className={mobileTab === "moves" ? "block" : "hidden lg:block"}>
              {renderMoveListCard}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (isOverlay) {
    return (
      <OverlayDialog
        isOpen
        onClose={() => {
          cancelAnalysis();
          onClose?.();
        }}
        ariaLabel="Post-game analysis"
        layoutClassName="open:block overflow-y-auto px-3 sm:px-6 py-5 sm:py-8 bg-[var(--clay-bg)]"
      >
        {innerContent}
      </OverlayDialog>
    );
  }

  return innerContent;
}
