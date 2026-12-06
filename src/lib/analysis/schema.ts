import {
  ANALYSIS_VERSION,
  MAX_ANALYSIS_BYTES,
  MAX_CRITICAL_MOMENTS,
} from "./config";
import type {
  AnalysisSpeedId,
  AnalysisSummary,
  AnalyzedMove,
  AnalyzedPositionEval,
  CriticalMoment,
  GameAnalysisResult,
  GamePhase,
  LabelCounts,
  MoveLabel,
  PlayerAnalysisSummary,
} from "./types";

const VALID_SPEEDS = new Set<string>(["quick", "standard", "deep"]);
const VALID_LABELS = new Set<string>(["best", "good", "inaccuracy", "mistake", "blunder"]);
const VALID_PHASES = new Set<string>(["opening", "middlegame", "endgame"]);

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function isFiniteInRange(val: unknown, min: number, max: number): val is number {
  return typeof val === "number" && Number.isFinite(val) && val >= min && val <= max;
}

function isNonNegInt(val: unknown): val is number {
  return typeof val === "number" && Number.isInteger(val) && val >= 0;
}

function isNullableShortString(val: unknown, maxLen: number): val is string | null {
  return val === null || (typeof val === "string" && val.length <= maxLen);
}

function validateWhiteScore(raw: unknown): boolean {
  if (!isRecord(raw)) return false;
  const hasCp = raw.cp !== undefined;
  const hasMate = raw.mate !== undefined;
  if (!hasCp && !hasMate) return false;
  if (hasCp && (typeof raw.cp !== "number" || !Number.isFinite(raw.cp))) return false;
  if (hasMate && (typeof raw.mate !== "number" || !Number.isInteger(raw.mate))) return false;
  return true;
}

function validateCounts(raw: unknown): raw is LabelCounts {
  if (!isRecord(raw)) return false;
  return (
    isNonNegInt(raw.best) &&
    isNonNegInt(raw.good) &&
    isNonNegInt(raw.inaccuracy) &&
    isNonNegInt(raw.mistake) &&
    isNonNegInt(raw.blunder)
  );
}

function validatePlayerSummary(raw: unknown): raw is PlayerAnalysisSummary {
  if (!isRecord(raw)) return false;
  if (raw.accuracy !== null && !isFiniteInRange(raw.accuracy, 0, 100)) return false;
  if (!validateCounts(raw.counts)) return false;
  if (!isRecord(raw.phaseAccuracy)) return false;
  for (const key of ["opening", "middlegame", "endgame"] as const) {
    const val = raw.phaseAccuracy[key];
    if (val !== null && !isFiniteInRange(val, 0, 100)) return false;
  }
  return true;
}

export type ValidateAnalysisResult =
  | { ok: true; data: GameAnalysisResult }
  | { ok: false; status: 400 | 413; error: string };

/**
 * Validates raw JSON text / object for `matches.analysis`:
 * checks size <= 30 KB, version, speed, `positions.length === plies + 1`,
 * `moves.length === plies`, finite score/win%/accuracy ranges, and safe strings.
 */
export function validateAnalysisPayload(
  rawJsonText: string,
  expectedPositionCount: number,
): ValidateAnalysisResult {
  const bytes = new TextEncoder().encode(rawJsonText).length;
  if (bytes > MAX_ANALYSIS_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `Analysis payload exceeds ${MAX_ANALYSIS_BYTES} bytes`,
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJsonText);
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON body" };
  }

  if (!isRecord(parsed)) {
    return { ok: false, status: 400, error: "Analysis must be an object" };
  }

  if (parsed.version !== ANALYSIS_VERSION) {
    return { ok: false, status: 400, error: "Unsupported analysis version" };
  }
  if (typeof parsed.speed !== "string" || !VALID_SPEEDS.has(parsed.speed)) {
    return { ok: false, status: 400, error: "Invalid analysis speed preset" };
  }
  if (typeof parsed.createdAt !== "string" || parsed.createdAt.length === 0 || parsed.createdAt.length > 64) {
    return { ok: false, status: 400, error: "Invalid analysis timestamp" };
  }

  if (!Array.isArray(parsed.positions) || parsed.positions.length !== expectedPositionCount) {
    return {
      ok: false,
      status: 400,
      error: `Expected exactly ${expectedPositionCount} evaluated positions`,
    };
  }

  const expectedMoveCount = Math.max(0, expectedPositionCount - 1);
  if (!Array.isArray(parsed.moves) || parsed.moves.length !== expectedMoveCount) {
    return {
      ok: false,
      status: 400,
      error: `Expected exactly ${expectedMoveCount} evaluated moves`,
    };
  }

  for (let i = 0; i < parsed.positions.length; i += 1) {
    const pos = parsed.positions[i];
    if (
      !isRecord(pos) ||
      pos.ply !== i ||
      typeof pos.fen !== "string" ||
      pos.fen.length === 0 ||
      pos.fen.length > 128 ||
      !validateWhiteScore(pos.whiteScore) ||
      !isFiniteInRange(pos.whiteWinPct, 0, 100) ||
      !isNullableShortString(pos.bestMoveUci, 10) ||
      !isNullableShortString(pos.bestFrom, 4) ||
      !isNullableShortString(pos.bestTo, 4)
    ) {
      return { ok: false, status: 400, error: `Invalid position eval at index ${i}` };
    }
  }

  for (let i = 0; i < parsed.moves.length; i += 1) {
    const m = parsed.moves[i];
    if (
      !isRecord(m) ||
      m.ply !== i + 1 ||
      (m.side !== "white" && m.side !== "black") ||
      typeof m.san !== "string" ||
      m.san.length === 0 ||
      m.san.length > 16 ||
      typeof m.from !== "string" ||
      m.from.length > 4 ||
      typeof m.to !== "string" ||
      m.to.length > 4 ||
      typeof m.phase !== "string" ||
      !VALID_PHASES.has(m.phase) ||
      typeof m.label !== "string" ||
      !VALID_LABELS.has(m.label) ||
      typeof m.mark !== "string" ||
      m.mark.length > 4 ||
      !isFiniteInRange(m.loss, 0, 100) ||
      !isFiniteInRange(m.accuracy, 0, 100) ||
      typeof m.isEngineBest !== "boolean" ||
      !isNullableShortString(m.bestMoveUci, 10) ||
      !isNullableShortString(m.bestFrom, 4) ||
      !isNullableShortString(m.bestTo, 4) ||
      !isFiniteInRange(m.whiteWinPctBefore, 0, 100) ||
      !isFiniteInRange(m.whiteWinPctAfter, 0, 100) ||
      !validateWhiteScore(m.whiteScoreAfter)
    ) {
      return { ok: false, status: 400, error: `Invalid move analysis at index ${i}` };
    }
  }

  if (!isRecord(parsed.summary)) {
    return { ok: false, status: 400, error: "Invalid analysis summary" };
  }
  if (!validatePlayerSummary(parsed.summary.white) || !validatePlayerSummary(parsed.summary.black)) {
    return { ok: false, status: 400, error: "Invalid player summary stats" };
  }
  if (
    !Array.isArray(parsed.summary.criticalMoments) ||
    parsed.summary.criticalMoments.length > MAX_CRITICAL_MOMENTS
  ) {
    return { ok: false, status: 400, error: "Invalid critical moments array" };
  }
  for (const cm of parsed.summary.criticalMoments) {
    if (
      !isRecord(cm) ||
      !isNonNegInt(cm.ply) ||
      cm.ply < 1 ||
      cm.ply > expectedMoveCount ||
      (cm.side !== "white" && cm.side !== "black") ||
      typeof cm.san !== "string" ||
      cm.san.length > 16 ||
      typeof cm.label !== "string" ||
      !VALID_LABELS.has(cm.label) ||
      typeof cm.mark !== "string" ||
      cm.mark.length > 4 ||
      !isFiniteInRange(cm.loss, 0, 100) ||
      !isFiniteInRange(cm.whiteWinPctBefore, 0, 100) ||
      !isFiniteInRange(cm.whiteWinPctAfter, 0, 100)
    ) {
      return { ok: false, status: 400, error: "Invalid critical moment item" };
    }
  }

  const sanitized: GameAnalysisResult = {
    version: ANALYSIS_VERSION,
    speed: parsed.speed as AnalysisSpeedId,
    createdAt: parsed.createdAt,
    positions: (parsed.positions as AnalyzedPositionEval[]).map((p) => ({
      ply: p.ply,
      fen: p.fen,
      whiteScore: p.whiteScore,
      whiteWinPct: p.whiteWinPct,
      bestMoveUci: p.bestMoveUci,
      bestFrom: p.bestFrom,
      bestTo: p.bestTo,
      ...(p.isTerminal !== undefined ? { isTerminal: Boolean(p.isTerminal) } : {}),
    })),
    moves: (parsed.moves as AnalyzedMove[]).map((m) => ({
      ply: m.ply,
      side: m.side,
      san: m.san,
      from: m.from,
      to: m.to,
      phase: m.phase as GamePhase,
      label: m.label as MoveLabel,
      mark: m.mark,
      loss: m.loss,
      accuracy: m.accuracy,
      isEngineBest: m.isEngineBest,
      bestMoveUci: m.bestMoveUci,
      bestFrom: m.bestFrom,
      bestTo: m.bestTo,
      whiteWinPctBefore: m.whiteWinPctBefore,
      whiteWinPctAfter: m.whiteWinPctAfter,
      whiteScoreAfter: m.whiteScoreAfter,
    })),
    summary: {
      white: parsed.summary.white as PlayerAnalysisSummary,
      black: parsed.summary.black as PlayerAnalysisSummary,
      criticalMoments: parsed.summary.criticalMoments as CriticalMoment[],
    } satisfies AnalysisSummary,
  };

  return { ok: true, data: sanitized };
}
