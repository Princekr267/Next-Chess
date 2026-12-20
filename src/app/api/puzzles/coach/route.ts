import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { getCoachRuntimeConfig, hashUserForLlm } from "@/lib/llm";
import { getClientIp, ipHash, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { checkFixedWindowRateLimit } from "@/lib/rate-limit";
import {
  buildFallbackPuzzleCoachResponse,
  buildPuzzleCoachMessages,
  validatePuzzleCoachOutput,
  type PuzzleCoachPayload,
} from "@/lib/puzzles/coach-prompt";

export const runtime = "nodejs";

const GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions";
const BURST_BUCKETS = new Map<string, { count: number; resetAt: number }>();

const moveFeedbackSchema = z.strictObject({
  kind: z.literal("move_feedback"),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  themes: z.array(z.string().max(40)).max(12),
  playedSan: z.string().min(1).max(16),
  expectedSan: z.string().min(1).max(16),
  classification: z.enum([
    "expected",
    "valid_alternative",
    "missed_opportunity",
    "incorrect",
  ]),
  refutationSan: z.string().max(16).optional(),
  allowedSanMoves: z.array(z.string().max(16)).max(40),
  allowedSquares: z.array(z.string().max(4)).max(20),
});

const summarySchema = z.strictObject({
  kind: z.literal("post_puzzle_summary"),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  themes: z.array(z.string().max(40)).max(12),
  solutionSans: z.array(z.string().max(16)).max(20),
  mistakesCount: z.number().int().min(0).max(50),
  hintsUsed: z.number().int().min(0).max(3),
  playedMovesSummary: z
    .array(
      z.strictObject({
        san: z.string().max(16),
        expectedSan: z.string().max(16),
        classification: z.enum([
          "expected",
          "valid_alternative",
          "missed_opportunity",
          "incorrect",
        ]),
        refutationSan: z.string().max(16).optional(),
      }),
    )
    .max(30),
  allowedSanMoves: z.array(z.string().max(16)).max(40),
  allowedSquares: z.array(z.string().max(4)).max(20),
});

const puzzleCoachSchema = z.discriminatedUnion("kind", [
  moveFeedbackSchema,
  summarySchema,
]);

export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const parsed = await readJson(req, puzzleCoachSchema);
  if (!parsed.ok) return parsed.response;

  const payload = parsed.data as PuzzleCoachPayload;
  const fallback = buildFallbackPuzzleCoachResponse(payload);

  const config = getCoachRuntimeConfig();
  if (!config.enabled || !config.apiKey || !config.model) {
    return NextResponse.json(fallback, { status: 200 });
  }

  const session = await auth.api.getSession({ headers: req.headers });
  const rateKey = session?.user?.id ?? ipHash(getClientIp(req.headers));
  const burst = checkFixedWindowRateLimit(rateKey, {
    limit: 20,
    windowMs: 60_000,
    store: BURST_BUCKETS,
  });
  if (!burst.allowed) {
    return NextResponse.json(fallback, { status: 200 });
  }

  const { systemPrompt, userPrompt } = buildPuzzleCoachMessages(payload);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);

  try {
    const userHash = session?.user?.id
      ? hashUserForLlm(session.user.id)
      : undefined;

    const response = await fetch(GROQ_CHAT_COMPLETIONS_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.3,
        max_completion_tokens: 240,
        response_format: { type: "json_object" },
        ...(userHash ? { user: userHash } : {}),
      }),
    });

    if (!response.ok) {
      return NextResponse.json(fallback, { status: 200 });
    }

    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = json.choices?.[0]?.message?.content;
    if (typeof content !== "string") {
      return NextResponse.json(fallback, { status: 200 });
    }

    const validated = validatePuzzleCoachOutput(
      content,
      payload.allowedSanMoves,
      payload.allowedSquares,
    );
    if (!validated.ok) {
      return NextResponse.json(fallback, { status: 200 });
    }

    return NextResponse.json(
      {
        source: "ai",
        explanation: validated.explanation,
        practiceFocus: validated.practiceFocus ?? fallback.practiceFocus,
      },
      { status: 200 },
    );
  } catch {
    return NextResponse.json(fallback, { status: 200 });
  } finally {
    clearTimeout(timer);
  }
});
