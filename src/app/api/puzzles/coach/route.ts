import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { completionBudget, getCoachRuntimeConfig, hashUserForLlm } from "@/lib/llm";
import { getClientIp, ipHash, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { ROUTE_LIMITS } from "@/lib/limits";
import { checkSharedRateLimit } from "@/lib/shared-rate-limit";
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

// These strings end up in the coach's prompt, so only chess gets through.
const sanSchema = z.string().regex(/^[KQRBNOa-h1-8x+#=-]{2,16}$/);
const themeSchema = z.string().regex(/^[\w -]{1,40}$/);

const moveFeedbackSchema = z.strictObject({
  kind: z.literal("move_feedback"),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  themes: z.array(themeSchema).max(12),
  playedSan: sanSchema,
  expectedSan: sanSchema,
  classification: z.enum([
    "expected",
    "valid_alternative",
    "missed_opportunity",
    "incorrect",
  ]),
  refutationSan: sanSchema.optional(),
  allowedSanMoves: z.array(sanSchema).max(40),
  allowedSquares: z.array(z.string().regex(/^[a-h][1-8]$/)).max(20),
});

const summarySchema = z.strictObject({
  kind: z.literal("post_puzzle_summary"),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]),
  themes: z.array(themeSchema).max(12),
  solutionSans: z.array(sanSchema).max(20),
  mistakesCount: z.number().int().min(0).max(50),
  hintsUsed: z.number().int().min(0).max(3),
  playedMovesSummary: z
    .array(
      z.strictObject({
        san: sanSchema,
        expectedSan: sanSchema,
        classification: z.enum([
          "expected",
          "valid_alternative",
          "missed_opportunity",
          "incorrect",
        ]),
        refutationSan: sanSchema.optional(),
      }),
    )
    .max(30),
  allowedSanMoves: z.array(sanSchema).max(40),
  allowedSquares: z.array(z.string().regex(/^[a-h][1-8]$/)).max(20),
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
  // The AI service has a cost, so guests get a smaller share of it.
  if (!burst.allowed) {
    return NextResponse.json(fallback, { status: 200 });
  }
  const daily = await checkSharedRateLimit(
    rateKey,
    session?.user?.id ? ROUTE_LIMITS.puzzleCoachUser : ROUTE_LIMITS.puzzleCoachGuest,
  );
  if (
    !daily.allowed ||
    (!session?.user?.id && !(await checkSharedRateLimit("all", ROUTE_LIMITS.puzzleCoachGuestsTotal)).allowed)
  ) {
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
        ...completionBudget(config.model, 240),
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
