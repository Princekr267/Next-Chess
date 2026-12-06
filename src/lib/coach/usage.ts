import { and, eq, sql } from "drizzle-orm";
import { aiUsage } from "@/db/schema";

export function getUtcDateKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function computeRemainingQuota(usedCount: number, dailyCap: number): number {
  return Math.max(0, dailyCap - Math.max(0, usedCount));
}

export interface UsageQueryDb {
  select: (fields: Record<string, unknown>) => {
    from: (table: unknown) => {
      where: (cond: unknown) => Promise<Array<{ count?: number }>>;
    };
  };
  execute: (query: unknown) => Promise<{ rows?: Array<{ count?: number }> } | Array<{ count?: number }>>;
}

/**
 * Reads today's (UTC) usage count for a user without mutating or creating rows.
 */
export async function readUserDailyUsageCount(
  dbClient: {
    select: (fields: { count: typeof aiUsage.count }) => {
      from: (table: typeof aiUsage) => {
        where: (cond: unknown) => Promise<Array<{ count: number }>>;
      };
    };
  },
  userId: string,
  now: Date = new Date(),
): Promise<number> {
  const usageDate = getUtcDateKey(now);
  const rows = await dbClient
    .select({ count: aiUsage.count })
    .from(aiUsage)
    .where(and(eq(aiUsage.userId, userId), eq(aiUsage.usageDate, usageDate)));
  return rows[0]?.count ?? 0;
}

/**
 * Atomically increments the user's UTC daily count if strictly below `dailyCap`.
 * Returns `{ allowed: true, count }` on increment, or `{ allowed: false }` when capped.
 */
export async function consumeUserDailyQuota(
  dbClient: {
    execute: (stmt: unknown) => Promise<unknown>;
  },
  userId: string,
  dailyCap: number,
  now: Date = new Date(),
): Promise<{ allowed: true; count: number } | { allowed: false }> {
  const usageDate = getUtcDateKey(now);

  const rawResult = await dbClient.execute(sql`
    INSERT INTO "ai_usage" ("user_id", "usage_date", "count", "updated_at")
    VALUES (${userId}, ${usageDate}, 1, NOW())
    ON CONFLICT ("user_id", "usage_date")
    DO UPDATE SET
      "count" = "ai_usage"."count" + 1,
      "updated_at" = NOW()
    WHERE "ai_usage"."count" < ${dailyCap}
    RETURNING "count"
  `);

  const rows = Array.isArray(rawResult)
    ? rawResult
    : ((rawResult as { rows?: Array<{ count?: number }> })?.rows ?? []);

  const nextCount = rows[0]?.count;
  if (typeof nextCount !== "number") {
    return { allowed: false };
  }
  return { allowed: true, count: nextCount };
}
