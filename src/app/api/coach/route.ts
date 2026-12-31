import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { matches } from "@/db/schema";
import {
  getCoachRuntimeConfig,
  hashUserForLlm,
  requestGroqCoachReport,
} from "@/lib/llm";
import {
  COACH_LEVELS,
  COACH_PROMPT_VERSION,
  type CoachLevel,
  type CoachReportsMap,
  type StoredCoachReport,
} from "@/lib/coach/types";
import {
  buildCoachFacts,
  recomputeAnalysisFromStoredEvals,
} from "@/lib/coach/facts";
import {
  buildCoachCacheKey,
  buildCoachMessages,
  buildTemplateCoachReport,
} from "@/lib/coach/validator";
import {
  computeRemainingQuota,
  consumeUserDailyQuota,
  readUserDailyUsageCount,
} from "@/lib/coach/usage";
import { checkFixedWindowRateLimit } from "@/lib/rate-limit";
import { checkSharedRateLimit } from "@/lib/shared-rate-limit";
import { jsonError, readJson, requireSameOrigin, withApiHandler } from "@/lib/api-guard";
import { z } from "zod";
import type { GameAnalysisResult } from "@/lib/analysis/types";

export const runtime = "nodejs";

const coachRequestSchema = z.strictObject({
  matchId: z.number().int().positive(),
  level: z.enum(COACH_LEVELS),
  regenerate: z.boolean().optional(),
});
const BURST_BUCKETS = new Map<string, { count: number; resetAt: number }>();

type CoachResponsePayload = {
  report: StoredCoachReport;
  remainingToday: number;
  dailyCap: number;
  cached: boolean;
};

type InFlightOutcome =
  | { status: 200; body: CoachResponsePayload }
  | { status: 429; body: { error: string; remainingToday: number; dailyCap: number } };

const inFlightRequests = new Map<string, Promise<InFlightOutcome>>();

export function clearCoachRouteStateForTest(): void {
  BURST_BUCKETS.clear();
  inFlightRequests.clear();
}

/**
 * POST /api/coach — generates or serves cached plain-language explanations
 * of Stockfish's analysis for a signed-in user's saved match.
 */
export const POST = withApiHandler(async (req: NextRequest) => {
  const originErr = requireSameOrigin(req);
  if (originErr) return originErr;

  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return jsonError(401, "Not signed in");
  }

  const config = getCoachRuntimeConfig();
  if (!config.enabled || !config.apiKey || !config.model || !config.dailyCap) {
    return jsonError(503, "AI Coach is unavailable.");
  }

  const parsed = await readJson(req, coachRequestSchema);
  if (!parsed.ok) return parsed.response;

  const matchId = parsed.data.matchId;
  const level = parsed.data.level as CoachLevel;
  const regenerate = parsed.data.regenerate === true;

  const [match] = await db
    .select()
    .from(matches)
    .where(and(eq(matches.id, matchId), eq(matches.userId, session.user.id)));

  if (!match) {
    return NextResponse.json({ error: "Match not found" }, { status: 404 });
  }

  if (!match.pgn || !match.pgn.trim() || !match.analysis) {
    return NextResponse.json(
      { error: "Match must have saved PGN moves and completed analysis." },
      { status: 400 },
    );
  }

  // Never trust client labels: always recompute deterministically from stored evals + PGN
  const storedAnalysis = match.analysis as GameAnalysisResult;
  const recomputed = recomputeAnalysisFromStoredEvals(match.pgn, storedAnalysis);
  if (!recomputed) {
    return NextResponse.json(
      { error: "Match analysis evaluations do not match saved moves." },
      { status: 400 },
    );
  }

  const cacheKey = buildCoachCacheKey({
    level,
    analysisVersion: recomputed.version,
    model: config.model,
  });

  const existingReports =
    match.coachReports && typeof match.coachReports === "object"
      ? (match.coachReports as CoachReportsMap)
      : {};

  // Serve cached AI report immediately at zero usage cost
  if (!regenerate && existingReports[cacheKey]) {
    const usedCount = await readUserDailyUsageCount(db, session.user.id);
    return NextResponse.json(
      {
        report: existingReports[cacheKey],
        remainingToday: computeRemainingQuota(usedCount, config.dailyCap),
        dailyCap: config.dailyCap,
        cached: true,
      },
      { status: 200 },
    );
  }

  // Prevent concurrent double-click double charging via in-flight deduplication
  const flightKey = `${session.user.id}:${matchId}:${cacheKey}:${regenerate ? "regen" : "std"}`;
  const existingFlight = inFlightRequests.get(flightKey);
  if (existingFlight) {
    const outcome = await existingFlight;
    return NextResponse.json(outcome.body, { status: outcome.status });
  }

  const burst = checkFixedWindowRateLimit(session.user.id, {
    limit: 12,
    windowMs: 60_000,
    store: BURST_BUCKETS,
  });
  if (!burst.allowed) {
    const usedCount = await readUserDailyUsageCount(db, session.user.id);
    return NextResponse.json(
      {
        error: "Too many coach requests. Please wait a moment.",
        remainingToday: computeRemainingQuota(usedCount, config.dailyCap),
        dailyCap: config.dailyCap,
      },
      { status: 429 },
    );
  }

  const workPromise: Promise<InFlightOutcome> = (async () => {
    const usedBefore = await readUserDailyUsageCount(db, session.user.id);
    if (usedBefore >= config.dailyCap!) {
      return {
        status: 429,
        body: {
          error: "Daily AI Coach limit reached. Resets daily (UTC).",
          remainingToday: 0,
          dailyCap: config.dailyCap!,
        },
      };
    }

    // Every try costs money, also one that fails or runs next to others, but only
    // a good answer uses up a turn. So tries have a limit of their own.
    const tries = await checkSharedRateLimit(session.user.id, {
      id: "coach:tries",
      limit: config.dailyCap! * 2,
      windowMs: 24 * 60 * 60 * 1000,
    });
    if (!tries.allowed) {
      return {
        status: 429,
        body: {
          error: "Too many coach requests today. Please try again tomorrow.",
          remainingToday: computeRemainingQuota(usedBefore, config.dailyCap!),
          dailyCap: config.dailyCap!,
        },
      };
    }

    const facts = buildCoachFacts({
      pgn: match.pgn!,
      analysis: recomputed,
      level,
      playerColor: match.playerColor === "black" ? "black" : "white",
      result:
        match.result === "win" || match.result === "loss" || match.result === "draw"
          ? match.result
          : "draw",
      resultReason: match.resultReason ?? null,
      openingEco: match.openingEco ?? null,
      openingName: match.openingName ?? null,
    });

    const { systemPrompt, userPrompt } = buildCoachMessages(facts);
    const llmOutcome = await requestGroqCoachReport({
      apiKey: config.apiKey!,
      model: config.model!,
      systemPrompt,
      userPrompt,
      facts,
      userHash: hashUserForLlm(session.user.id),
    });

    if (!llmOutcome.ok) {
      const note =
        llmOutcome.friendlyNote ??
        "AI Coach is temporarily unavailable — showing engine-derived summary.";
      const fallback = buildTemplateCoachReport(facts, recomputed.version, note);
      return {
        status: 200,
        body: {
          report: fallback,
          remainingToday: computeRemainingQuota(usedBefore, config.dailyCap!),
          dailyCap: config.dailyCap!,
          cached: false,
        },
      };
    }

    // Only valid AI responses consume a daily quota unit & persist to cache
    const consumed = await consumeUserDailyQuota(db, session.user.id, config.dailyCap!);
    if (!consumed.allowed) {
      return {
        status: 429,
        body: {
          error: "Daily AI Coach limit reached. Resets daily (UTC).",
          remainingToday: 0,
          dailyCap: config.dailyCap!,
        },
      };
    }

    const storedReport: StoredCoachReport = {
      ...llmOutcome.report,
      source: "ai",
      level,
      cacheKey,
      promptVersion: COACH_PROMPT_VERSION,
      analysisVersion: recomputed.version,
      model: llmOutcome.model,
      generatedAt: new Date().toISOString(),
    };

    const nextReports: CoachReportsMap = {
      ...existingReports,
      [cacheKey]: storedReport,
    };

    await db
      .update(matches)
      .set({ coachReports: nextReports })
      .where(and(eq(matches.id, matchId), eq(matches.userId, session.user.id)));

    return {
      status: 200,
      body: {
        report: storedReport,
        remainingToday: computeRemainingQuota(consumed.count, config.dailyCap!),
        dailyCap: config.dailyCap!,
        cached: false,
      },
    };
  })();

  inFlightRequests.set(flightKey, workPromise);
  try {
    const outcome = await workPromise;
    return NextResponse.json(outcome.body, { status: outcome.status });
  } finally {
    inFlightRequests.delete(flightKey);
  }
});
