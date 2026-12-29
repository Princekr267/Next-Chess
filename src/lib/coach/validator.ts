import {
  COACH_PROMPT_VERSION,
  type CoachFacts,
  type CoachLevel,
  type CoachReportContent,
  type StoredCoachReport,
} from "./types";

export const COACH_SCHEMA_LIMITS = {
  summaryMaxChars: 400,
  maxStrengths: 3,
  strengthMaxChars: 140,
  focusAreaMaxChars: 200,
  momentMaxChars: 280,
} as const;

export function buildCoachCacheKey(params: {
  level: CoachLevel;
  promptVersion?: number;
  analysisVersion: number;
  model: string;
}): string {
  const pv = params.promptVersion ?? COACH_PROMPT_VERSION;
  return `${params.level}::pv${pv}::av${params.analysisVersion}::${params.model}`;
}

/**
 * Strips leading/trailing markdown code fences so JSON-mode outputs parse cleanly.
 */
export function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

function normalizeSanToken(san: string): string {
  return san.replace(/[+#!?]+$/g, "");
}

/**
 * Extracts chess SAN move tokens mentioned in prose/JSON strings so invented moves
 * can be detected and rejected reliably.
 */
export function findDisallowedSanMentions(
  text: string,
  allowedSanMoves: readonly string[],
  allowedSquares: readonly string[] = [],
): string[] {
  const allowedNormalized = new Set(allowedSanMoves.map(normalizeSanToken));
  const allowedSquareSet = new Set(allowedSquares.map((s) => s.toLowerCase()));
  const disallowed: string[] = [];

  // 1) Piece moves (`Nf3`, `Bxc6+`, `R1d4`, `Qh4#`), castling (`O-O`, `O-O-O`),
  // pawn captures (`exd5`, `cxb7=Q`), promotions (`e8=Q`), and move-numbered pawn pushes (`1. e4`, `2... c5`)
  const strongMoveRegex =
    /(?:^|[\s([{"',:])(?:([KQRBN][a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)|(O-O(?:-O)?[+#]?)|([a-h]x[a-h][1-8](?:=[QRBN])?[+#]?)|([a-h][18]=[QRBN][+#]?)|(?:\d+\.{1,3}\s*([a-h][2-7][+#]?)))(?=$|[\s)\]}"',.;:!?])/g;

  let match: RegExpExecArray | null;
  while ((match = strongMoveRegex.exec(text)) !== null) {
    const token = match[1] || match[2] || match[3] || match[4] || match[5];
    if (!token) continue;
    const norm = normalizeSanToken(token);
    if (!allowedNormalized.has(norm)) {
      disallowed.push(token);
    }
  }

  // 2) Standalone square/pawn push tokens like `f3`, `g4`, `e4`: reject unless present
  // in allowed moves OR explicitly referenced as an allowed critical moment square.
  const coordRegex = /(?:^|[\s([{"',:])([a-h][1-8][+#]?)(?=$|[\s)\]}"',.;:!?])/g;
  while ((match = coordRegex.exec(text)) !== null) {
    const token = match[1];
    const norm = normalizeSanToken(token);
    if (!allowedNormalized.has(norm) && !allowedSquareSet.has(norm.toLowerCase())) {
      disallowed.push(token);
    }
  }

  return disallowed;
}

export type ValidateCoachResult =
  | { ok: true; report: CoachReportContent }
  | { ok: false; reason: string };

/**
 * Pure strict validator for LLM coach JSON output:
 * strips markdown code fences, parses JSON, verifies schema/length bounds, checks that
 * every moment `ply` belongs to `facts.criticalMoments`, and rejects invented SAN moves.
 */
export function validateCoachOutput(
  rawText: string,
  facts: CoachFacts,
): ValidateCoachResult {
  if (!rawText || typeof rawText !== "string") {
    return { ok: false, reason: "Empty LLM response" };
  }

  const stripped = stripCodeFences(rawText);
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripped);
  } catch {
    return { ok: false, reason: "Malformed JSON output" };
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    return { ok: false, reason: "Coach output must be a JSON object" };
  }

  const obj = parsed as Record<string, unknown>;
  if (
    typeof obj.summary !== "string" ||
    obj.summary.trim().length === 0 ||
    obj.summary.trim().length > COACH_SCHEMA_LIMITS.summaryMaxChars
  ) {
    return { ok: false, reason: "Invalid or over-length summary" };
  }

  if (
    !Array.isArray(obj.strengths) ||
    obj.strengths.length > COACH_SCHEMA_LIMITS.maxStrengths
  ) {
    return { ok: false, reason: "Invalid strengths list" };
  }
  const strengths: string[] = [];
  for (const s of obj.strengths) {
    if (
      typeof s !== "string" ||
      s.trim().length === 0 ||
      s.trim().length > COACH_SCHEMA_LIMITS.strengthMaxChars
    ) {
      return { ok: false, reason: "Invalid or over-length strength item" };
    }
    strengths.push(s.trim());
  }

  if (
    typeof obj.focusArea !== "string" ||
    obj.focusArea.trim().length === 0 ||
    obj.focusArea.trim().length > COACH_SCHEMA_LIMITS.focusAreaMaxChars
  ) {
    return { ok: false, reason: "Invalid or over-length focusArea" };
  }

  if (!Array.isArray(obj.moments)) {
    return { ok: false, reason: "Missing moments array" };
  }
  const validPlies = new Set(facts.criticalMoments.map((m) => m.ply));
  const seenPlies = new Set<number>();
  const moments: Array<{ ply: number; explanation: string }> = [];

  for (const rawMoment of obj.moments) {
    if (
      typeof rawMoment !== "object" ||
      rawMoment === null ||
      Array.isArray(rawMoment)
    ) {
      return { ok: false, reason: "Invalid moment item" };
    }
    const m = rawMoment as Record<string, unknown>;
    if (
      typeof m.ply !== "number" ||
      !Number.isInteger(m.ply) ||
      !validPlies.has(m.ply) ||
      seenPlies.has(m.ply)
    ) {
      return { ok: false, reason: "Moment ply does not match provided critical moments" };
    }
    if (
      typeof m.explanation !== "string" ||
      m.explanation.trim().length === 0 ||
      m.explanation.trim().length > COACH_SCHEMA_LIMITS.momentMaxChars
    ) {
      return { ok: false, reason: "Invalid or over-length moment explanation" };
    }
    seenPlies.add(m.ply);
    moments.push({ ply: m.ply, explanation: m.explanation.trim() });
  }

  const allTextFields = [
    obj.summary.trim(),
    ...strengths,
    obj.focusArea.trim(),
    ...moments.map((m) => m.explanation),
  ];

  for (const field of allTextFields) {
    const disallowed = findDisallowedSanMentions(
      field,
      facts.allowedSanMoves,
      facts.allowedMomentSquares,
    );
    if (disallowed.length > 0) {
      return {
        ok: false,
        reason: `Invented move mentioned: ${disallowed[0]}`,
      };
    }
  }

  return {
    ok: true,
    report: {
      summary: obj.summary.trim(),
      strengths,
      focusArea: obj.focusArea.trim(),
      moments,
    },
  };
}

/**
 * Builds the system + anonymised user prompt pair for the Groq JSON-mode request.
 */
export function buildCoachMessages(facts: CoachFacts): {
  systemPrompt: string;
  userPrompt: string;
} {
  const toneGuide =
    facts.level === "beginner"
      ? "Use simple everyday language suitable for a beginner; avoid technical chess jargon."
      : facts.level === "intermediate"
        ? "Use clear club-player coaching language focused on practical plans and move choices."
        : "Be concise, analytical, and precise for an advanced player.";

  const systemPrompt = [
    "You are a chess coach explaining Stockfish engine analysis of one finished game.",
    "STRICT RULES:",
    "1. Explain ONLY the provided JSON facts. Do NOT calculate, suggest, or mention any chess move that is not in facts.allowedSanMoves.",
    "2. Never claim tactics (such as pins, forks, or skewers) unless supported by playedFlags or bestFlags in the facts; otherwise simply say the engine prefers the listed bestSan.",
    `3. Reading level: ${toneGuide}`,
    "4. Output VALID JSON ONLY matching this exact structure:",
    `{"summary":"string (max ${COACH_SCHEMA_LIMITS.summaryMaxChars} chars)","strengths":["up to ${COACH_SCHEMA_LIMITS.maxStrengths} items, each max ${COACH_SCHEMA_LIMITS.strengthMaxChars} chars"],"focusArea":"string (max ${COACH_SCHEMA_LIMITS.focusAreaMaxChars} chars)","moments":[{"ply":number,"explanation":"string (max ${COACH_SCHEMA_LIMITS.momentMaxChars} chars)"}]}`,
    "5. Each moment.ply MUST come from facts.criticalMoments.",
    `6. You are coaching the ${facts.playerColor} player. Call them "you". strengths are things THEY did well, never their opponent; use an empty list if there are none.`,
    "7. Never mention ply numbers, percentages with decimals, or the names of these JSON fields.",
  ].join("\n");

  const promptFacts = {
    level: facts.level,
    playerColor: facts.playerColor,
    result: facts.result,
    resultReason: facts.resultReason,
    openingEco: facts.openingEco,
    openingName: facts.openingName,
    moveCount: facts.moveCount,
    accuracy: facts.accuracy,
    counts: facts.counts,
    phaseAccuracy: facts.phaseAccuracy,
    criticalMoments: facts.criticalMoments,
    allowedSanMoves: facts.allowedSanMoves,
  };

  return {
    systemPrompt,
    userPrompt: JSON.stringify(promptFacts),
  };
}

function formatFlagSuffix(bestSan: string | null, isMate: boolean): string {
  if (!bestSan) return "a stronger alternative was available.";
  if (isMate) return `the engine prefers ${bestSan}, which forces checkmate.`;
  return `the engine prefers ${bestSan}.`;
}

/**
 * Deterministic non-AI coach report built directly from `CoachFacts`, used when the AI
 * provider is unavailable, rate-limited, disabled, or returns invalid output.
 */
export function buildTemplateCoachReport(
  facts: CoachFacts,
  analysisVersion: number,
  note?: string | null,
): StoredCoachReport {
  const userAcc =
    facts.playerColor === "white" ? facts.accuracy.white : facts.accuracy.black;
  const userCounts =
    facts.playerColor === "white" ? facts.counts.white : facts.counts.black;
  const userPhases =
    facts.playerColor === "white"
      ? facts.phaseAccuracy.white
      : facts.phaseAccuracy.black;

  const openingText = facts.openingName
    ? `Opening: ${facts.openingName}. `
    : "";
  const accText = userAcc !== null ? `Accuracy (simplified): ${userAcc}%. ` : "";
  const reasonText = facts.resultReason
    ? `Ended by ${facts.resultReason.replace(/_/g, " ")}. `
    : "";

  const summary =
    `Game finished (${facts.result}) playing ${facts.playerColor}. ${openingText}${reasonText}${accText}Made ${userCounts.best} best and ${userCounts.blunder} blunder moves.`
      .slice(0, COACH_SCHEMA_LIMITS.summaryMaxChars);

  const strengths: string[] = [];
  if (userCounts.best + userCounts.good > 0) {
    strengths.push(
      `Found ${userCounts.best} top engine choices and ${userCounts.good} solid moves.`
        .slice(0, COACH_SCHEMA_LIMITS.strengthMaxChars),
    );
  }
  const phases: Array<[string, number | null]> = [
    ["opening", userPhases.opening],
    ["middlegame", userPhases.middlegame],
    ["endgame", userPhases.endgame],
  ];
  const bestPhase = phases
    .filter((p): p is [string, number] => p[1] !== null)
    .sort((a, b) => b[1] - a[1])[0];
  if (bestPhase) {
    strengths.push(
      `Strongest phase was the ${bestPhase[0]} (${bestPhase[1]}% simplified accuracy).`
        .slice(0, COACH_SCHEMA_LIMITS.strengthMaxChars),
    );
  }
  if (strengths.length === 0) {
    strengths.push("Completed the full game with Stockfish evaluations ready to review.");
  }

  let focusArea = "Keep double-checking opponent replies before committing to sharp moves.";
  if (facts.criticalMoments.length > 0) {
    const top = facts.criticalMoments[0];
    focusArea =
      `Review move ${top.moveNumber} (${top.playedSan}), where win chance dropped by ${top.loss.toFixed(1)}%${top.bestSan ? `; ${formatFlagSuffix(top.bestSan, top.bestIsForcedMate)}` : "."}`
        .slice(0, COACH_SCHEMA_LIMITS.focusAreaMaxChars);
  } else if (userCounts.inaccuracy > 0) {
    focusArea = "Reduce small inaccuracies to keep your positional edge steady.";
  }

  const moments = facts.criticalMoments.map((m) => ({
    ply: m.ply,
    explanation:
      `Move ${m.moveNumber} (${m.playedSan}) was a ${m.label}, dropping win chance from ${Math.round(m.moverWinPctBefore)}% to ${Math.round(m.moverWinPctAfter)}%; ${formatFlagSuffix(m.bestSan, m.bestIsForcedMate)}`
        .slice(0, COACH_SCHEMA_LIMITS.momentMaxChars),
  }));

  return {
    summary,
    strengths: strengths.slice(0, COACH_SCHEMA_LIMITS.maxStrengths),
    focusArea,
    moments,
    source: "template",
    level: facts.level,
    cacheKey: buildCoachCacheKey({
      level: facts.level,
      analysisVersion,
      model: "template",
    }),
    promptVersion: COACH_PROMPT_VERSION,
    analysisVersion,
    model: null,
    generatedAt: new Date().toISOString(),
    ...(note ? { note } : {}),
  };
}
