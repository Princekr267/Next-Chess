import { z } from "zod";
import { emailSchema, safeText } from "@/lib/schemas/common";

export const BUG_REPORT_CATEGORIES = ["bug", "idea", "other"] as const;
export type BugReportCategory = (typeof BUG_REPORT_CATEGORIES)[number];

export const MAX_REPORT_REQUEST_BYTES = Math.floor(3.5 * 1024 * 1024); // 3.5 MB
export const MAX_SCREENSHOT_FILES = 2;
export const MAX_SCREENSHOT_BYTES = Math.floor(1.2 * 1024 * 1024); // 1.2 MB
export const MAX_SCREENSHOTS_TOTAL_BYTES = Math.floor(2.4 * 1024 * 1024); // 2.4 MB

export const bugReportContextSchema = z.strictObject({
  path: safeText({ min: 0, max: 120 }).optional(),
  mode: z.enum(["local", "bot", "friend", "other"]).optional(),
  roomCode: safeText({ min: 0, max: 12 }).optional(),
  matchId: safeText({ min: 0, max: 24 }).optional(),
  viewport: safeText({ min: 0, max: 32 }).optional(),
});

export type BugReportContext = z.infer<typeof bugReportContextSchema>;

const optionalContactEmailSchema = z
  .union([
    z.literal("").transform(() => undefined),
    emailSchema,
  ])
  .optional();

/**
 * Shared Zod strict schema used by both the client Bug Report modal and
 * `POST /api/bug-reports`. Normalizes all free-text fields via `safeText()`.
 */
export const bugReportPayloadSchema = z.strictObject({
  category: z.enum(BUG_REPORT_CATEGORIES),
  title: safeText({ min: 5, max: 120 }),
  description: safeText({ min: 10, max: 2000 }),
  contactEmail: optionalContactEmailSchema,
  context: bugReportContextSchema.optional(),
  website: z.string().max(200).optional(), // honeypot
});

export type BugReportPayload = z.infer<typeof bugReportPayloadSchema>;
