import { findDisallowedSanMentions, stripCodeFences } from "@/lib/coach/validator";
import { formatThemeLabel } from "./catalog";
import { buildDefaultMoveFeedback } from "./evaluator";
import type { MoveClassification, PuzzleDifficulty } from "./types";

export interface PuzzleMoveCoachRequest {
  kind: "move_feedback";
  difficulty: PuzzleDifficulty;
  themes: string[];
  playedSan: string;
  expectedSan: string;
  classification: MoveClassification;
  refutationSan?: string;
  allowedSanMoves: string[];
  allowedSquares: string[];
}

export interface PuzzleSummaryCoachRequest {
  kind: "post_puzzle_summary";
  difficulty: PuzzleDifficulty;
  themes: string[];
  solutionSans: string[];
  mistakesCount: number;
  hintsUsed: number;
  playedMovesSummary: Array<{
    san: string;
    expectedSan: string;
    classification: MoveClassification;
    refutationSan?: string;
  }>;
  allowedSanMoves: string[];
  allowedSquares: string[];
}

export type PuzzleCoachPayload =
  | PuzzleMoveCoachRequest
  | PuzzleSummaryCoachRequest;

export interface PuzzleCoachResponse {
  source: "ai" | "template";
  explanation: string;
  practiceFocus?: string;
}

export function buildFallbackPuzzleCoachResponse(
  payload: PuzzleCoachPayload,
): PuzzleCoachResponse {
  if (payload.kind === "move_feedback") {
    return {
      source: "template",
      explanation: buildDefaultMoveFeedback({
        classification: payload.classification,
        playedSan: payload.playedSan,
        expectedSan: payload.expectedSan,
        refutationSan: payload.refutationSan,
        difficulty: payload.difficulty,
      }),
    };
  }

  const themeNames = payload.themes.slice(0, 3).map(formatThemeLabel);
  const themeText = themeNames.length > 0 ? themeNames.join(", ") : "tactical calculation";
  const mistakes = payload.playedMovesSummary.filter(
    (m) => m.classification === "incorrect" || m.classification === "missed_opportunity",
  );
  const alternatives = payload.playedMovesSummary.filter(
    (m) => m.classification === "valid_alternative",
  );

  const parts: string[] = [];
  if (mistakes.length === 0 && payload.hintsUsed === 0) {
    parts.push(
      `Clean solve! You spotted the ${themeText.toLowerCase()} motif (${payload.solutionSans.join(" ")}) without any misses.`,
    );
  } else if (mistakes.length > 0) {
    const first = mistakes[0];
    parts.push(
      `The key tactical pattern here was ${themeText.toLowerCase()} starting with ${payload.solutionSans[0] ?? first.expectedSan}.`,
    );
    if (first.refutationSan) {
      parts.push(
        `Earlier, ${first.san} allowed ${first.refutationSan}, which disrupted the tactic.`,
      );
    } else {
      parts.push(
        `Earlier, ${first.san} missed the forcing continuation ${first.expectedSan}.`,
      );
    }
  } else {
    parts.push(
      `You completed the ${themeText.toLowerCase()} sequence (${payload.solutionSans.join(" ")}) using ${payload.hintsUsed} hint${payload.hintsUsed === 1 ? "" : "s"}.`,
    );
  }

  if (alternatives.length > 0) {
    parts.push(
      `Nice creativity finding ${alternatives[0].san} as a valid alternative winning line!`,
    );
  }

  return {
    source: "template",
    explanation: parts.join(" "),
    practiceFocus: themeNames[0] ?? "Tactical Vision",
  };
}

export function buildPuzzleCoachMessages(payload: PuzzleCoachPayload): {
  systemPrompt: string;
  userPrompt: string;
} {
  const toneByDifficulty: Record<PuzzleDifficulty, string> = {
    beginner:
      "Use simple, encouraging language. Avoid centipawn numbers or dense chess jargon; focus on piece safety, checks, captures, and basic threats.",
    intermediate:
      "Use clear tactical terminology (forks, pins, tempo, undefended pieces) and explain the concrete threat.",
    advanced:
      "Be concise and precise about calculation, forcing moves, and defensive resources.",
  };

  const systemPrompt = [
    "You are a personal chess coach communicating verified Stockfish engine findings to a student.",
    toneByDifficulty[payload.difficulty],
    "STRICT RULE: Never invent chess moves or variations. Only mention SAN moves or squares explicitly provided in the JSON input.",
    'Return ONLY valid JSON: {"explanation": string, "practiceFocus"?: string}. Keep "explanation" under 320 characters.',
  ].join(" ");

  const userPrompt = JSON.stringify({
    ...payload,
    themesFormatted: payload.themes.map(formatThemeLabel),
  });

  return { systemPrompt, userPrompt };
}

export function validatePuzzleCoachOutput(
  raw: string,
  allowedSanMoves: readonly string[],
  allowedSquares: readonly string[],
): { ok: true; explanation: string; practiceFocus?: string } | { ok: false; reason: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripCodeFences(raw));
  } catch {
    return { ok: false, reason: "Malformed JSON" };
  }

  if (!parsed || typeof parsed !== "object") {
    return { ok: false, reason: "Non-object JSON" };
  }

  const obj = parsed as Record<string, unknown>;
  if (typeof obj.explanation !== "string" || !obj.explanation.trim()) {
    return { ok: false, reason: "Missing explanation" };
  }

  const explanation = obj.explanation.trim().slice(0, 420);
  const disallowed = findDisallowedSanMentions(
    explanation,
    allowedSanMoves,
    allowedSquares,
  );
  if (disallowed.length > 0) {
    return { ok: false, reason: `Disallowed SAN: ${disallowed[0]}` };
  }

  const practiceFocus =
    typeof obj.practiceFocus === "string" && obj.practiceFocus.trim()
      ? obj.practiceFocus.trim().slice(0, 60)
      : undefined;

  return { ok: true, explanation, practiceFocus };
}
