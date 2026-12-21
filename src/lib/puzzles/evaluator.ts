import type { MoveClassification, PuzzleDifficulty } from "./types";

export interface SideScore {
  /** Centipawns from the side-to-move's perspective (negative when losing). */
  scoreCp?: number;
  /** Mate in N from the side-to-move's perspective (negative when getting mated). */
  mate?: number;
}

/**
 * Converts a Stockfish score reported *after* a player's move (from the opponent's
 * side-to-move perspective) into the *player's* perspective in centipawns.
 */
export function toPlayerPerspectiveCp(opponentSideScore: SideScore): {
  cp: number;
  mateForPlayer: number | null;
} {
  if (typeof opponentSideScore.mate === "number") {
    const playerMate = -opponentSideScore.mate;
    return {
      cp: playerMate > 0 ? 10_000 - playerMate * 10 : -10_000 - playerMate * 10,
      mateForPlayer: playerMate,
    };
  }
  const cp = -(opponentSideScore.scoreCp ?? 0);
  return { cp, mateForPlayer: null };
}

export interface ClassifyMoveInput {
  playedUci: string;
  expectedUci: string;
  isCheckmate: boolean;
  /** Score after expected move (opponent-to-move perspective). */
  expectedAfterScore: SideScore;
  /** Score after played move (opponent-to-move perspective). */
  playedAfterScore: SideScore;
}

export function classifyPuzzleMove(input: ClassifyMoveInput): {
  classification: MoveClassification;
  expectedCp: number;
  playedCp: number;
  mateExpected: number | null;
  matePlayed: number | null;
} {
  const { cp: expectedCp, mateForPlayer: mateExpected } = toPlayerPerspectiveCp(
    input.expectedAfterScore,
  );
  const { cp: playedCp, mateForPlayer: matePlayed } = toPlayerPerspectiveCp(
    input.playedAfterScore,
  );

  if (input.playedUci === input.expectedUci) {
    return {
      classification: "expected",
      expectedCp,
      playedCp,
      mateExpected,
      matePlayed,
    };
  }

  if (input.isCheckmate) {
    return {
      classification: "valid_alternative",
      expectedCp,
      playedCp,
      mateExpected,
      matePlayed,
    };
  }

  // Both force mate for the player -> valid alternative solution
  if (
    mateExpected !== null &&
    mateExpected > 0 &&
    matePlayed !== null &&
    matePlayed > 0
  ) {
    return {
      classification: "valid_alternative",
      expectedCp,
      playedCp,
      mateExpected,
      matePlayed,
    };
  }

  // Expected move wins clearly (>= +220cp) and played move preserves a winning advantage within 90cp
  const drop = expectedCp - playedCp;
  if (expectedCp >= 220 && playedCp >= 200 && drop <= 90) {
    return {
      classification: "valid_alternative",
      expectedCp,
      playedCp,
      mateExpected,
      matePlayed,
    };
  }

  // Playable move (doesn't lose) that misses the tactical objective
  if (playedCp >= -80 && drop >= 150) {
    return {
      classification: "missed_opportunity",
      expectedCp,
      playedCp,
      mateExpected,
      matePlayed,
    };
  }

  return {
    classification: "incorrect",
    expectedCp,
    playedCp,
    mateExpected,
    matePlayed,
  };
}

export function buildDefaultMoveFeedback(params: {
  classification: MoveClassification;
  playedSan: string;
  expectedSan: string;
  refutationSan?: string;
  difficulty: PuzzleDifficulty;
}): string {
  const { classification, playedSan, refutationSan, difficulty } = params;

  if (classification === "expected") {
    return `Great move! ${playedSan} is the strongest continuation.`;
  }

  if (classification === "valid_alternative") {
    return `Interesting alternative! ${playedSan} isn't the conventional puzzle line, but it also achieves the winning objective.`;
  }

  if (classification === "missed_opportunity") {
    if (difficulty === "beginner") {
      return `${playedSan} is a safe move, but there is a stronger tactical opportunity on the board. Look for a forcing check, capture, or double attack.`;
    }
    return `${playedSan} keeps the game playable, but it misses the decisive tactic. Look for a more forcing continuation.`;
  }

  // incorrect
  if (refutationSan) {
    return `${playedSan} runs into trouble — the opponent can reply with ${refutationSan}. Try another candidate move.`;
  }
  return `${playedSan} weakens your position. Re-check piece safety and tactical targets, then try again.`;
}
