import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { jsonError, withApiHandler } from "@/lib/api-guard";
import { readUserPuzzleState } from "@/lib/puzzles/server";

export const runtime = "nodejs";

export const GET = withApiHandler(async (req: NextRequest) => {
  const session = await auth.api.getSession({ headers: req.headers });
  if (!session) {
    return jsonError(401, "Not signed in");
  }

  const state = await readUserPuzzleState(session.user.id);
  return NextResponse.json(state, { status: 200 });
});
