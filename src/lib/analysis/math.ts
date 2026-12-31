import type { Chess } from "chess.js";
import { toWhitePerspectiveScore, type WhitePerspectiveScore } from "@/components/chess/bot-helpers";
import { parseBoardMaterial } from "@/lib/captured";
import type { UciScore } from "@/lib/engine/uci";
import {
  ACCURACY_DECAY,
  ACCURACY_OFFSET,
  ACCURACY_SCALE,
  MAX_CRITICAL_MOMENTS,
  MOVE_LABEL_META,
  MOVE_LOSS_THRESHOLDS,
  PHASE_CONFIG,
  WIN_PERCENT_CP_COEFF,
} from "./config";
import type {
  AnalysisSummary,
  AnalyzedMove,
  AnalyzedPositionEval,
  GamePhase,
  LabelCounts,
  MoveLabel,
  PlayerAnalysisSummary,
} from "./types";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Maps centipawns (relative to the evaluated side) to expected win percentage [0, 100].
 * Test vectors: `0 -> 50`, `100 -> ~59.1`.
 */
export function winPercentFromCp(cp: number): number {
  if (!Number.isFinite(cp)) return 50;
  const raw = 50 + 50 * (2 / (1 + Math.exp(-WIN_PERCENT_CP_COEFF * cp)) - 1);
  return clamp(raw, 0, 100);
}

/**
 * Converts a side-to-move `UciScore` into that side's expected win% [0, 100].
 * Mate > 0 gives 100%; mate <= 0 gives 0%.
 */
export function winPercentFromScore(score: UciScore): number {
  if (score.mate !== undefined) {
    return score.mate > 0 ? 100 : 0;
  }
  if (score.cp !== undefined) {
    return winPercentFromCp(score.cp);
  }
  return 50;
}

/**
 * Converts a side-to-move engine score into White-relative `{ whiteScore, whiteWinPct }`.
 */
export function toWhiteEvaluation(
  score: UciScore,
  sideToMove: "w" | "b",
): { whiteScore: WhitePerspectiveScore; whiteWinPct: number } {
  const sideWin = winPercentFromScore(score);
  const whiteWinPct = round1(sideToMove === "w" ? sideWin : 100 - sideWin);
  const whiteScore =
    toWhitePerspectiveScore({ scoreCp: score.cp, mate: score.mate }, sideToMove) ?? {
      cp: 0,
    };
  return { whiteScore, whiteWinPct };
}

/**
 * Scores a terminal chess position (checkmate or draw) directly without calling Stockfish.
 * Returns `null` if the position is non-terminal.
 */
export function evaluateTerminalPosition(
  chess: Chess,
  ply: number,
  fen: string,
): AnalyzedPositionEval | null {
  if (!chess.isGameOver()) return null;

  const sideToMove = chess.turn();
  if (chess.isCheckmate()) {
    const whiteWon = sideToMove === "b";
    return {
      ply,
      fen,
      whiteScore: { mate: whiteWon ? 0 : 0 },
      whiteWinPct: whiteWon ? 100 : 0,
      bestMoveUci: null,
      bestFrom: null,
      bestTo: null,
      isTerminal: true,
    };
  }

  return {
    ply,
    fen,
    whiteScore: { cp: 0 },
    whiteWinPct: 50,
    bestMoveUci: null,
    bestFrom: null,
    bestTo: null,
    isTerminal: true,
  };
}

/** Extracts White's or Black's win% from White's perspective. */
export function toMoverWinPercent(
  whiteWinPct: number,
  side: "white" | "black",
): number {
  return side === "white" ? whiteWinPct : 100 - whiteWinPct;
}

/** Computes win% loss from the mover's perspective, clamped >= 0. */
export function computeMoveLoss(
  beforeWhiteWinPct: number,
  afterWhiteWinPct: number,
  side: "white" | "black",
): number {
  const beforeMover = toMoverWinPercent(beforeWhiteWinPct, side);
  const afterMover = toMoverWinPercent(afterWhiteWinPct, side);
  return round1(Math.max(0, beforeMover - afterMover));
}

/**
 * Classifies a move from win% loss and whether the played move matched the engine's top move.
 */
export function classifyMove(loss: number, isEngineBest: boolean): MoveLabel {
  if (isEngineBest || loss < MOVE_LOSS_THRESHOLDS.best) return "best";
  if (loss < MOVE_LOSS_THRESHOLDS.good) return "good";
  if (loss < MOVE_LOSS_THRESHOLDS.inaccuracy) return "inaccuracy";
  if (loss < MOVE_LOSS_THRESHOLDS.mistake) return "mistake";
  return "blunder";
}

/**
 * Simplified move accuracy percentage clamped to [0, 100].
 * Test vector: `loss = 2.75 -> ~88.4`.
 */
export function moveAccuracyPercent(loss: number): number {
  const safeLoss = Math.max(0, loss);
  const raw = ACCURACY_SCALE * Math.exp(-ACCURACY_DECAY * safeLoss) - ACCURACY_OFFSET;
  return round1(clamp(raw, 0, 100));
}

/**
 * Determines phase from move ply (`1..N`) and remaining non-king board material.
 */
export function classifyGamePhase(ply: number, fen: string): GamePhase {
  if (ply <= PHASE_CONFIG.openingMaxPly) {
    return "opening";
  }
  const { whiteMaterial, blackMaterial } = parseBoardMaterial(fen);
  if (
    whiteMaterial <= PHASE_CONFIG.endgameMaxSideMaterial &&
    blackMaterial <= PHASE_CONFIG.endgameMaxSideMaterial
  ) {
    return "endgame";
  }
  return "middlegame";
}

/** Builds a single `AnalyzedMove` from before/after position evals and move metadata. */
export function buildAnalyzedMove(params: {
  ply: number;
  san: string;
  from: string;
  to: string;
  playedUci: string;
  beforeEval: AnalyzedPositionEval;
  afterEval: AnalyzedPositionEval;
}): AnalyzedMove {
  const { ply, san, from, to, playedUci, beforeEval, afterEval } = params;
  const side: "white" | "black" = ply % 2 === 1 ? "white" : "black";
  const isEngineBest =
    beforeEval.bestMoveUci !== null &&
    beforeEval.bestMoveUci.toLowerCase() === playedUci.toLowerCase();
  const loss = computeMoveLoss(beforeEval.whiteWinPct, afterEval.whiteWinPct, side);
  const label = classifyMove(loss, isEngineBest);
  const accuracy = moveAccuracyPercent(loss);
  const phase = classifyGamePhase(ply, beforeEval.fen);

  return {
    ply,
    side,
    san,
    from,
    to,
    phase,
    label,
    mark: MOVE_LABEL_META[label].mark,
    loss,
    accuracy,
    isEngineBest,
    bestMoveUci: beforeEval.bestMoveUci,
    bestFrom: beforeEval.bestFrom,
    bestTo: beforeEval.bestTo,
    whiteWinPctBefore: beforeEval.whiteWinPct,
    whiteWinPctAfter: afterEval.whiteWinPct,
    whiteScoreAfter: afterEval.whiteScore,
  };
}

function emptyCounts(): LabelCounts {
  return { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
}

function meanOrNull(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return round1(sum / values.length);
}

function summarizePlayer(moves: readonly AnalyzedMove[]): PlayerAnalysisSummary {
  const counts = emptyCounts();
  const allAcc: number[] = [];
  const openingAcc: number[] = [];
  const middlegameAcc: number[] = [];
  const endgameAcc: number[] = [];

  for (const m of moves) {
    counts[m.label] += 1;
    allAcc.push(m.accuracy);
    if (m.phase === "opening") openingAcc.push(m.accuracy);
    else if (m.phase === "middlegame") middlegameAcc.push(m.accuracy);
    else endgameAcc.push(m.accuracy);
  }

  return {
    accuracy: meanOrNull(allAcc),
    counts,
    phaseAccuracy: {
      opening: meanOrNull(openingAcc),
      middlegame: meanOrNull(middlegameAcc),
      endgame: meanOrNull(endgameAcc),
    },
  };
}

/** Aggregates per-player accuracy, label counts, phase breakdown, and top 3 critical moments. */
export function computeAnalysisSummary(moves: readonly AnalyzedMove[]): AnalysisSummary {
  const whiteMoves = moves.filter((m) => m.side === "white");
  const blackMoves = moves.filter((m) => m.side === "black");

  const criticalMoments = [...moves]
    .filter((m) => m.loss > 0)
    .sort((a, b) => b.loss - a.loss || a.ply - b.ply)
    .slice(0, MAX_CRITICAL_MOMENTS)
    .map((m) => ({
      ply: m.ply,
      side: m.side,
      san: m.san,
      label: m.label,
      mark: m.mark,
      loss: m.loss,
      whiteWinPctBefore: m.whiteWinPctBefore,
      whiteWinPctAfter: m.whiteWinPctAfter,
    }));

  return {
    white: summarizePlayer(whiteMoves),
    black: summarizePlayer(blackMoves),
    criticalMoments,
  };
}

function estimateAnalysisSeconds(positionCount: number, movetimeMs: number): number {
  return Math.max(1, Math.round((positionCount * movetimeMs) / 1000));
}

/**
 * Formats an estimated analysis duration string from number of positions and movetime.
 */
export function formatAnalysisEstimate(positionCount: number, movetimeMs: number): string {
  const totalSec = estimateAnalysisSeconds(positionCount, movetimeMs);
  if (totalSec < 60) {
    return `about ${totalSec} s for this game`;
  }
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0
    ? `about ${mins}m ${secs}s for this game`
    : `about ${mins} min for this game`;
}

/**
 * Formats a compact estimated total duration for a speed option (e.g. "~3s", "~1m 10s").
 */
export function formatAnalysisSpeedTime(positionCount: number, movetimeMs: number): string {
  const totalSec = estimateAnalysisSeconds(positionCount, movetimeMs);
  if (totalSec < 60) {
    return `~${totalSec}s`;
  }
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `~${mins}m ${secs}s` : `~${mins}m`;
}
