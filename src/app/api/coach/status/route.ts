import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { getCoachRuntimeConfig } from "@/lib/llm";
import { computeRemainingQuota, readUserDailyUsageCount } from "@/lib/coach/usage";
import type { CoachStatusPayload } from "@/lib/coach/types";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

/**
 * GET /api/coach/status — read-only UI capability & remaining quota check.
 * Requires a signed-in session (`401` otherwise). Never reveals why coach is disabled,
 * never leaks `GROQ_MODEL` or `GROQ_API_KEY`, and performs zero DB writes.
 */
export async function GET(req: NextRequest) {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return NextResponse.json(
      { error: "Not signed in" },
      { status: 401, headers: NO_STORE_HEADERS },
    );
  }

  const config = getCoachRuntimeConfig();
  if (!config.enabled || !config.dailyCap) {
    const payload: CoachStatusPayload = {
      enabled: false,
      providerLabel: null,
      remainingToday: null,
      dailyCap: null,
    };
    return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
  }

  const usedCount = await readUserDailyUsageCount(db, session.user.id);
  const payload: CoachStatusPayload = {
    enabled: true,
    providerLabel: config.providerLabel,
    remainingToday: computeRemainingQuota(usedCount, config.dailyCap),
    dailyCap: config.dailyCap,
  };
  return NextResponse.json(payload, { status: 200, headers: NO_STORE_HEADERS });
}
