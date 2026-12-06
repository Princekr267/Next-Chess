import { NextResponse } from "next/server";

export const runtime = "nodejs";

/**
 * GET /api/health — lightweight container/load-balancer readiness probe.
 * Performs no database access and exposes no secrets.
 */
export async function GET() {
  return NextResponse.json(
    { ok: true },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
