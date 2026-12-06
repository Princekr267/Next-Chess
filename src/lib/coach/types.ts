import type {
  GamePhase,
  LabelCounts,
  MoveLabel,
  PhaseAccuracy,
} from "@/lib/analysis/types";

export type CoachLevel = "beginner" | "intermediate" | "advanced";

export const COACH_LEVELS: readonly CoachLevel[] = [
  "beginner",
  "intermediate",
  "advanced",
] as const;

export const COACH_PROMPT_VERSION = 1;

export interface CoachMoveFlags {
  isCapture: boolean;
  isCheck: boolean;
  isPromotion: boolean;
  isCastle: boolean;
}

export interface CoachMomentFact {
  ply: number;
  moveNumber: number;
  side: "white" | "black";
  playedSan: string;
  playedFrom: string;
  playedTo: string;
  bestSan: string | null;
  bestFrom: string | null;
  bestTo: string | null;
  moverWinPctBefore: number;
  moverWinPctAfter: number;
  loss: number;
  label: MoveLabel;
  phase: GamePhase;
  playedFlags: CoachMoveFlags;
  bestFlags: CoachMoveFlags | null;
  bestIsForcedMate: boolean;
}

export interface CoachFacts {
  level: CoachLevel;
  playerColor: "white" | "black";
  result: "win" | "loss" | "draw";
  resultReason: string | null;
  openingEco: string | null;
  openingName: string | null;
  moveCount: number;
  accuracy: {
    white: number | null;
    black: number | null;
  };
  counts: {
    white: LabelCounts;
    black: LabelCounts;
  };
  phaseAccuracy: {
    white: PhaseAccuracy;
    black: PhaseAccuracy;
  };
  criticalMoments: CoachMomentFact[];
  /** Exhaustive list of SAN moves played in the game or preferred by Stockfish in moments. */
  allowedSanMoves: string[];
  /** Square coordinates directly involved in critical moments (`from`/`to`). */
  allowedMomentSquares: string[];
}

export interface CoachMomentExplanation {
  ply: number;
  explanation: string;
}

export interface CoachReportContent {
  summary: string;
  strengths: string[];
  focusArea: string;
  moments: CoachMomentExplanation[];
}

export interface StoredCoachReport extends CoachReportContent {
  source: "ai" | "template";
  level: CoachLevel;
  cacheKey: string;
  promptVersion: number;
  analysisVersion: number;
  model: string | null;
  generatedAt: string;
  note?: string | null;
}

export type CoachReportsMap = Record<string, StoredCoachReport>;

export interface CoachStatusPayload {
  enabled: boolean;
  providerLabel: string | null;
  remainingToday: number | null;
  dailyCap: number | null;
}
