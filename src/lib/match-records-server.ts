import { resolveOpeningFromMoves, type OpeningInfo, type OpeningsMap } from "./openings";

/**
 * Server-only helper that dynamically imports `src/data/openings.json` on the Node runtime
 * so client bundles never pull the JSON. Wrapped in try/catch so a missing/corrupt book
 * degrades cleanly to `null` opening metadata instead of failing match saves.
 */
export async function loadServerOpeningsSafe(): Promise<OpeningsMap | null> {
  try {
    const mod = await import("@/data/openings.json");
    return (mod.default ?? mod) as OpeningsMap;
  } catch (err) {
    console.error("[openings] Failed to dynamically import server openings book:", err);
    return null;
  }
}

export async function deriveOpeningOnServer(moves: readonly string[]): Promise<OpeningInfo | null> {
  if (moves.length === 0) return null;
  const book = await loadServerOpeningsSafe();
  if (!book) return null;
  return resolveOpeningFromMoves(moves, book);
}
