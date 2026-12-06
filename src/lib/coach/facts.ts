import { Chess, type Move, type Square } from "chess.js";
import { buildReplayPositions } from "@/lib/match-replay";
import {
  buildAnalyzedMove,
  computeAnalysisSummary,
  toMoverWinPercent,
} from "@/lib/analysis/math";
import { MAX_CRITICAL_MOMENTS } from "@/lib/analysis/config";
import type {
  AnalyzedMove,
  GameAnalysisResult,
} from "@/lib/analysis/types";
import type {
  CoachFacts,
  CoachLevel,
  CoachMomentFact,
  CoachMoveFlags,
} from "./types";

function extractMoveFlags(move: Pick<Move, "captured" | "promotion" | "san" | "isKingsideCastle" | "isQueensideCastle">): CoachMoveFlags {
  return {
    isCapture: Boolean(move.captured),
    isCheck: move.san.includes("+") || move.san.includes("#"),
    isPromotion: Boolean(move.promotion),
    isCastle: move.isKingsideCastle() || move.isQueensideCastle(),
  };
}

function playedUciFromMove(from: string, to: string, san: string): string {
  const promoMatch = /=([QRBN])/i.exec(san);
  return promoMatch ? `${from}${to}${promoMatch[1].toLowerCase()}` : `${from}${to}`;
}

/**
 * Recomputes move classifications, accuracy scores, phases, and summary deterministically
 * on the server from the stored PGN and per-ply Stockfish evals (never trusting client labels).
 */
export function recomputeAnalysisFromStoredEvals(
  pgn: string,
  stored: GameAnalysisResult,
): GameAnalysisResult | null {
  const replay = buildReplayPositions(pgn);
  if (
    !Array.isArray(stored.positions) ||
    stored.positions.length !== replay.length ||
    replay.length <= 1
  ) {
    return null;
  }

  const moves: AnalyzedMove[] = [];
  for (let i = 1; i < replay.length; i += 1) {
    const pos = replay[i];
    const beforeEval = stored.positions[i - 1];
    const afterEval = stored.positions[i];
    if (!pos?.san || !pos.from || !pos.to || !beforeEval || !afterEval) {
      return null;
    }
    moves.push(
      buildAnalyzedMove({
        ply: pos.ply,
        san: pos.san,
        from: pos.from,
        to: pos.to,
        playedUci: playedUciFromMove(pos.from, pos.to, pos.san),
        beforeEval,
        afterEval,
      }),
    );
  }

  return {
    version: stored.version,
    speed: stored.speed,
    createdAt: stored.createdAt,
    positions: stored.positions,
    moves,
    summary: computeAnalysisSummary(moves),
  };
}

function resolveBestSanAndFlags(
  beforeFen: string,
  bestFrom: string | null,
  bestTo: string | null,
  bestMoveUci: string | null,
): { bestSan: string | null; bestFlags: CoachMoveFlags | null; bestIsForcedMate: boolean } {
  if (!bestFrom || !bestTo || !bestMoveUci) {
    return { bestSan: null, bestFlags: null, bestIsForcedMate: false };
  }

  try {
    const board = new Chess(beforeFen);
    const promo = bestMoveUci.length === 5 ? bestMoveUci[4] : undefined;
    const move = board.move({
      from: bestFrom as Square,
      to: bestTo as Square,
      ...(promo ? { promotion: promo as "q" | "r" | "b" | "n" } : {}),
    });
    return {
      bestSan: move.san,
      bestFlags: extractMoveFlags(move),
      bestIsForcedMate: move.san.includes("#"),
    };
  } catch {
    return { bestSan: null, bestFlags: null, bestIsForcedMate: false };
  }
}

function resolvePlayedFlags(beforeFen: string, playedSan: string): CoachMoveFlags {
  try {
    const board = new Chess(beforeFen);
    const move = board.move(playedSan);
    return extractMoveFlags(move);
  } catch {
    return {
      isCapture: playedSan.includes("x"),
      isCheck: playedSan.includes("+") || playedSan.includes("#"),
      isPromotion: playedSan.includes("="),
      isCastle: playedSan.startsWith("O-O"),
    };
  }
}

export interface BuildCoachFactsInput {
  pgn: string;
  analysis: GameAnalysisResult;
  level: CoachLevel;
  playerColor: "white" | "black";
  result: "win" | "loss" | "draw";
  resultReason?: string | null;
  openingEco?: string | null;
  openingName?: string | null;
}

/**
 * Pure extractor converting PGN + recomputed Stockfish analysis into strict anonymised
 * facts for prompting or template coaching. Contains ZERO user names, emails, or IDs.
 */
export function buildCoachFacts({
  pgn,
  analysis,
  level,
  playerColor,
  result,
  resultReason = null,
  openingEco = null,
  openingName = null,
}: BuildCoachFactsInput): CoachFacts {
  const replay = buildReplayPositions(pgn);
  const allowedSet = new Set<string>();
  for (const pos of replay) {
    if (pos.san) allowedSet.add(pos.san);
  }

  const userCriticalMoves = [...analysis.moves]
    .filter((m) => m.side === playerColor && m.loss > 0)
    .sort((a, b) => b.loss - a.loss || a.ply - b.ply)
    .slice(0, MAX_CRITICAL_MOMENTS);

  const allowedSquaresSet = new Set<string>();
  const criticalMoments: CoachMomentFact[] = userCriticalMoves.map((m) => {
    const beforePos = analysis.positions[m.ply - 1];
    const beforeFen = beforePos?.fen ?? replay[m.ply - 1]?.fen ?? "";
    const playedFlags = resolvePlayedFlags(beforeFen, m.san);
    const { bestSan, bestFlags, bestIsForcedMate: mateFlagFromBest } =
      resolveBestSanAndFlags(beforeFen, m.bestFrom, m.bestTo, m.bestMoveUci);

    if (bestSan) allowedSet.add(bestSan);
    allowedSquaresSet.add(m.from);
    allowedSquaresSet.add(m.to);
    if (m.bestFrom) allowedSquaresSet.add(m.bestFrom);
    if (m.bestTo) allowedSquaresSet.add(m.bestTo);

    const beforeHasForcedMate =
      beforePos?.whiteScore.mate !== undefined &&
      ((m.side === "white" && beforePos.whiteScore.mate > 0) ||
        (m.side === "black" && beforePos.whiteScore.mate < 0));

    return {
      ply: m.ply,
      moveNumber: Math.ceil(m.ply / 2),
      side: m.side,
      playedSan: m.san,
      playedFrom: m.from,
      playedTo: m.to,
      bestSan,
      bestFrom: m.bestFrom,
      bestTo: m.bestTo,
      moverWinPctBefore: toMoverWinPercent(m.whiteWinPctBefore, m.side),
      moverWinPctAfter: toMoverWinPercent(m.whiteWinPctAfter, m.side),
      loss: m.loss,
      label: m.label,
      phase: m.phase,
      playedFlags,
      bestFlags,
      bestIsForcedMate: beforeHasForcedMate || mateFlagFromBest,
    };
  });

  return {
    level,
    playerColor,
    result,
    resultReason,
    openingEco,
    openingName,
    moveCount: analysis.moves.length,
    accuracy: {
      white: analysis.summary.white.accuracy,
      black: analysis.summary.black.accuracy,
    },
    counts: {
      white: analysis.summary.white.counts,
      black: analysis.summary.black.counts,
    },
    phaseAccuracy: {
      white: analysis.summary.white.phaseAccuracy,
      black: analysis.summary.black.phaseAccuracy,
    },
    criticalMoments,
    allowedSanMoves: Array.from(allowedSet),
    allowedMomentSquares: Array.from(allowedSquaresSet),
  };
}
