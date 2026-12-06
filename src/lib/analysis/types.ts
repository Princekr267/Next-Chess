import type { WhitePerspectiveScore } from "@/components/chess/bot-helpers";

export type AnalysisSpeedId = "quick" | "standard" | "deep";

export type MoveLabel = "best" | "good" | "inaccuracy" | "mistake" | "blunder";

export type GamePhase = "opening" | "middlegame" | "endgame";

export interface AnalyzedPositionEval {
  ply: number;
  fen: string;
  /** Score normalized to White's perspective (+ = White better, - = Black better). */
  whiteScore: WhitePerspectiveScore;
  /** White's expected win percentage in [0, 100]. */
  whiteWinPct: number;
  /** Engine recommended best move for this position (`null` on terminal positions). */
  bestMoveUci: string | null;
  bestFrom: string | null;
  bestTo: string | null;
  isTerminal?: boolean;
}

export interface AnalyzedMove {
  ply: number;
  side: "white" | "black";
  san: string;
  from: string;
  to: string;
  phase: GamePhase;
  label: MoveLabel;
  /** Non-color symbol (`★`, `✓`, `?!`, `?`, `??`). */
  mark: string;
  /** Win% lost by the mover, clamped >= 0. */
  loss: number;
  /** Move accuracy percentage (0..100, simplified). */
  accuracy: number;
  isEngineBest: boolean;
  /** Engine's best move from the position BEFORE this move (`null` if unavailable). */
  bestMoveUci: string | null;
  bestFrom: string | null;
  bestTo: string | null;
  whiteWinPctBefore: number;
  whiteWinPctAfter: number;
  whiteScoreAfter: WhitePerspectiveScore;
}

export type LabelCounts = Record<MoveLabel, number>;

export interface PhaseAccuracy {
  opening: number | null;
  middlegame: number | null;
  endgame: number | null;
}

export interface PlayerAnalysisSummary {
  accuracy: number | null;
  counts: LabelCounts;
  phaseAccuracy: PhaseAccuracy;
}

export interface CriticalMoment {
  ply: number;
  side: "white" | "black";
  san: string;
  label: MoveLabel;
  mark: string;
  loss: number;
  whiteWinPctBefore: number;
  whiteWinPctAfter: number;
}

export interface AnalysisSummary {
  white: PlayerAnalysisSummary;
  black: PlayerAnalysisSummary;
  criticalMoments: CriticalMoment[];
}

export interface GameAnalysisResult {
  version: number;
  speed: AnalysisSpeedId;
  createdAt: string;
  positions: AnalyzedPositionEval[];
  moves: AnalyzedMove[];
  summary: AnalysisSummary;
}
