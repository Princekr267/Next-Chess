import { describe, expect, it } from "vitest";
import { buildCoachFacts, recomputeAnalysisFromStoredEvals } from "./facts";
import {
  buildCoachCacheKey,
  buildTemplateCoachReport,
  validateCoachOutput,
} from "./validator";
import type { GameAnalysisResult } from "@/lib/analysis/types";

const FOOLS_MATE_PGN = "1. f3 e5 2. g4 Qh4#";

function makeFoolsMateAnalysis(): GameAnalysisResult {
  return {
    version: 1,
    speed: "standard",
    createdAt: "2026-12-06T15:00:00.000Z",
    positions: [
      {
        ply: 0,
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        whiteScore: { cp: 25 },
        whiteWinPct: 52.3,
        bestMoveUci: "e2e4",
        bestFrom: "e2",
        bestTo: "e4",
      },
      {
        ply: 1,
        fen: "rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1",
        whiteScore: { cp: -130 },
        whiteWinPct: 38.3,
        bestMoveUci: "e7e5",
        bestFrom: "e7",
        bestTo: "e5",
      },
      {
        ply: 2,
        fen: "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2",
        whiteScore: { cp: -120 },
        whiteWinPct: 39.1,
        bestMoveUci: "g2g3",
        bestFrom: "g2",
        bestTo: "g3",
      },
      {
        ply: 3,
        fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
        whiteScore: { mate: -1 },
        whiteWinPct: 0,
        bestMoveUci: "d8h4",
        bestFrom: "d8",
        bestTo: "h4",
      },
      {
        ply: 4,
        fen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
        whiteScore: { mate: 0 },
        whiteWinPct: 0,
        bestMoveUci: null,
        bestFrom: null,
        bestTo: null,
        isTerminal: true,
      },
    ],
    // Tampered client labels intentionally ignored by recomputeAnalysisFromStoredEvals
    moves: [],
    summary: {
      white: {
        accuracy: 100,
        counts: { best: 99, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
        phaseAccuracy: { opening: 100, middlegame: null, endgame: null },
      },
      black: {
        accuracy: 100,
        counts: { best: 99, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
        phaseAccuracy: { opening: 100, middlegame: null, endgame: null },
      },
      criticalMoments: [],
    },
  };
}

describe("buildCoachFacts and server recomputation", () => {
  it("recomputes real labels server-side, excludes user PII, and computes critical moments with move flags", () => {
    const raw = makeFoolsMateAnalysis();
    const recomputed = recomputeAnalysisFromStoredEvals(FOOLS_MATE_PGN, raw);
    expect(recomputed).not.toBeNull();

    const facts = buildCoachFacts({
      pgn: FOOLS_MATE_PGN,
      analysis: recomputed!,
      level: "beginner",
      playerColor: "white",
      result: "loss",
      resultReason: "checkmate",
      openingEco: "A00",
      openingName: "Barnes Opening",
    });

    const json = JSON.stringify(facts);
    expect(json).not.toMatch(/email|userId|@/);
    expect(facts.openingName).toBe("Barnes Opening");
    expect(facts.resultReason).toBe("checkmate");
    expect(facts.criticalMoments).toHaveLength(2); // White f3 and g4
    expect(facts.criticalMoments[0]).toMatchObject({
      ply: 3,
      playedSan: "g4",
      bestSan: "g3",
      label: "blunder",
    });
    expect(facts.allowedSanMoves).toContain("e4");
    expect(facts.allowedSanMoves).toContain("g3");
  });
});

describe("validateCoachOutput and template fallback", () => {
  const recomputed = recomputeAnalysisFromStoredEvals(FOOLS_MATE_PGN, makeFoolsMateAnalysis())!;
  const facts = buildCoachFacts({
    pgn: FOOLS_MATE_PGN,
    analysis: recomputed,
    level: "intermediate",
    playerColor: "white",
    result: "loss",
    resultReason: "checkmate",
  });

  it("strips code fences and accepts valid JSON referencing only allowed moves & plies", () => {
    const valid = [
      "```json",
      JSON.stringify({
        summary: "White weakened the kingside early on f3 and g4, letting Black finish with Qh4#.",
        strengths: ["Kept development simple before the kingside mistake."],
        focusArea: "Avoid pushing the f-pawn early; the engine prefers e4.",
        moments: [
          { ply: 3, explanation: "Playing g4 opened the diagonal; the engine prefers g3." },
          { ply: 1, explanation: "Playing f3 weakened the king; e4 is stronger." },
        ],
      }),
      "```",
    ].join("\n");

    const res = validateCoachOutput(valid, facts);
    expect(res.ok).toBe(true);
  });

  it("rejects invented moves, invalid JSON, bad plies, and over-length fields", () => {
    // 1) Invented move (`Bc4` or `Nf6` was never played/recommended)
    const invented = JSON.stringify({
      summary: "Instead of g4, playing Bc4 keeps White safe.",
      strengths: ["Good try"],
      focusArea: "Keep king safe",
      moments: [{ ply: 3, explanation: "The engine prefers g3." }],
    });
    const resInvented = validateCoachOutput(invented, facts);
    expect(resInvented.ok).toBe(false);

    // 2) Malformed JSON
    expect(validateCoachOutput("{not valid json", facts).ok).toBe(false);

    // 3) Moment ply not in facts.criticalMoments (e.g. ply 4 belongs to Black)
    const badPly = JSON.stringify({
      summary: "Good effort.",
      strengths: ["Played e5?"],
      focusArea: "Focus on e4.",
      moments: [{ ply: 4, explanation: "Qh4# ended the game." }],
    });
    expect(validateCoachOutput(badPly, facts).ok).toBe(false);

    // 4) Over-length summary (> 400 chars)
    const tooLong = JSON.stringify({
      summary: "A".repeat(405),
      strengths: ["Good"],
      focusArea: "e4 is strong.",
      moments: [],
    });
    expect(validateCoachOutput(tooLong, facts).ok).toBe(false);
  });

  it("builds stable cache keys and clean template fallback", () => {
    const key = buildCoachCacheKey({
      level: "advanced",
      analysisVersion: 1,
      model: "llama-3.3-70b-versatile",
    });
    expect(key).toBe("advanced::pv1::av1::llama-3.3-70b-versatile");

    const tpl = buildTemplateCoachReport(facts, 1, "Coach is busy, try again soon.");
    expect(tpl.source).toBe("template");
    expect(tpl.summary.length).toBeLessThanOrEqual(400);
    expect(tpl.moments).toHaveLength(2);
    expect(tpl.note).toMatch(/busy/i);
  });
});
