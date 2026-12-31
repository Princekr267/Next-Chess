import { describe, expect, it } from "vitest";
import { Chess } from "chess.js";
import {
  buildAnalyzedMove,
  classifyGamePhase,
  classifyMove,
  computeAnalysisSummary,
  computeMoveLoss,
  evaluateTerminalPosition,
  formatAnalysisEstimate,
  formatAnalysisSpeedTime,
  moveAccuracyPercent,
  toWhiteEvaluation,
  winPercentFromCp,
  winPercentFromScore,
} from "./math";

describe("analysis win% and perspective math", () => {
  it("matches exact win% test vectors (cp 0 -> 50, cp 100 -> ~59.1)", () => {
    expect(winPercentFromCp(0)).toBe(50);
    expect(winPercentFromCp(100)).toBeCloseTo(59.1, 1);
    expect(winPercentFromCp(-100)).toBeCloseTo(40.9, 1);
  });

  it("handles mate scores and perspective flips cleanly", () => {
    expect(winPercentFromScore({ mate: 2 })).toBe(100);
    expect(winPercentFromScore({ mate: -1 })).toBe(0);
    expect(winPercentFromScore({ mate: 0 })).toBe(0);

    // Side-to-move is Black with +200 cp (Black ahead -> White is ~32.2%)
    const evalBlackAhead = toWhiteEvaluation({ cp: 200 }, "b");
    expect(evalBlackAhead.whiteScore).toEqual({ cp: -200 });
    expect(evalBlackAhead.whiteWinPct).toBeCloseTo(100 - winPercentFromCp(200), 1);

    // Side-to-move is Black with forced mate in 1 for Black -> White win% = 0
    const evalBlackMates = toWhiteEvaluation({ mate: 1 }, "b");
    expect(evalBlackMates.whiteScore).toEqual({ mate: -1 });
    expect(evalBlackMates.whiteWinPct).toBe(0);
  });

  it("handles terminal checkmate, stalemate, and insufficient material directly", () => {
    const foolMate = new Chess();
    for (const m of ["f3", "e5", "g4", "Qh4#"]) foolMate.move(m);
    const termMate = evaluateTerminalPosition(foolMate, 4, foolMate.fen());
    expect(termMate).toMatchObject({ ply: 4, whiteWinPct: 0, isTerminal: true });

    const stalemate = new Chess(
      "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1",
    );
    expect(stalemate.isStalemate()).toBe(true);
    expect(evaluateTerminalPosition(stalemate, 30, stalemate.fen())).toMatchObject({
      whiteWinPct: 50,
      isTerminal: true,
    });

    const insufficient = new Chess("4k3/8/8/8/8/8/5N2/4K3 w - - 0 40");
    expect(evaluateTerminalPosition(insufficient, 40, insufficient.fen())).toMatchObject({
      whiteWinPct: 50,
      isTerminal: true,
    });
  });
});

describe("move loss, classification boundaries, accuracy & summary", () => {
  it("clamps move loss >= 0 and flips perspective for Black vs White", () => {
    expect(computeMoveLoss(50, 62, "white")).toBe(0);
    expect(computeMoveLoss(60, 42, "white")).toBe(18);
    // Black's win% drops from (100 - 30 = 70) to (100 - 55 = 45) -> loss = 25
    expect(computeMoveLoss(30, 55, "black")).toBe(25);
  });

  it("enforces exact classification thresholds and engine-best override", () => {
    expect(classifyMove(12, true)).toBe("best");
    expect(classifyMove(1.9, false)).toBe("best");
    expect(classifyMove(2.0, false)).toBe("good");
    expect(classifyMove(4.9, false)).toBe("good");
    expect(classifyMove(5.0, false)).toBe("inaccuracy");
    expect(classifyMove(9.9, false)).toBe("inaccuracy");
    expect(classifyMove(10.0, false)).toBe("mistake");
    expect(classifyMove(14.9, false)).toBe("mistake");
    expect(classifyMove(15.0, false)).toBe("blunder");
  });

  it("matches accuracy test vector (loss 2.75 -> ~88.4) and clamps 0..100", () => {
    expect(moveAccuracyPercent(0)).toBe(100);
    expect(moveAccuracyPercent(2.75)).toBeCloseTo(88.4, 1);
    expect(moveAccuracyPercent(200)).toBe(0);
  });

  it("classifies opening, middlegame, and endgame phases cleanly", () => {
    const startFen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    const endgameFen = "4k3/ppp5/8/8/8/8/PPP5/3RK3 w - - 0 32"; // 8 pts vs 8 pts (<= 13)
    expect(classifyGamePhase(10, endgameFen)).toBe("opening");
    expect(classifyGamePhase(20, startFen)).toBe("opening");
    expect(classifyGamePhase(21, startFen)).toBe("middlegame");
    expect(classifyGamePhase(21, endgameFen)).toBe("endgame");
  });

  it("computes player averages, phase accuracies, label counts, and top 3 critical moments", () => {
    const mkPos = (ply: number, whiteWinPct: number, bestMoveUci: string | null = "e2e4") => ({
      ply,
      fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      whiteScore: { cp: 0 },
      whiteWinPct,
      bestMoveUci,
      bestFrom: bestMoveUci?.slice(0, 2) ?? null,
      bestTo: bestMoveUci?.slice(2, 4) ?? null,
    });

    const m1 = buildAnalyzedMove({
      ply: 1,
      san: "e4",
      from: "e2",
      to: "e4",
      playedUci: "e2e4",
      beforeEval: mkPos(0, 52, "e2e4"),
      afterEval: mkPos(1, 52, "e7e5"),
    });
    const m2 = buildAnalyzedMove({
      ply: 2,
      san: "f6",
      from: "f7",
      to: "f6",
      playedUci: "f7f6",
      beforeEval: mkPos(1, 52, "e7e5"),
      afterEval: mkPos(2, 70, "d2d4"),
    });
    const m3 = buildAnalyzedMove({
      ply: 3,
      san: "Qh5+",
      from: "d1",
      to: "h5",
      playedUci: "d1h5",
      beforeEval: mkPos(2, 70, "d1h5"),
      afterEval: mkPos(3, 85, "g7g6"),
    });
    const m4 = buildAnalyzedMove({
      ply: 4,
      san: "g5",
      from: "g7",
      to: "g5",
      playedUci: "g7g5",
      beforeEval: mkPos(3, 85, "g7g6"),
      afterEval: mkPos(4, 98, "h5e8"),
    });

    const summary = computeAnalysisSummary([m1, m2, m3, m4]);
    expect(summary.white.counts.best).toBe(2);
    expect(summary.white.accuracy).toBe(100);
    expect(summary.white.phaseAccuracy.opening).toBe(100);
    expect(summary.black.counts.blunder).toBe(1); // f6 lost 18 -> blunder
    expect(summary.black.counts.mistake).toBe(1); // g5 lost 13 -> mistake
    expect(summary.criticalMoments.map((c) => c.ply)).toEqual([2, 4]);
    expect(formatAnalysisEstimate(10, 250)).toBe("about 3 s for this game");
    expect(formatAnalysisSpeedTime(10, 250)).toBe("~3s");
    expect(formatAnalysisSpeedTime(100, 600)).toBe("~1m");
    expect(formatAnalysisSpeedTime(110, 600)).toBe("~1m 6s");
  });
});
