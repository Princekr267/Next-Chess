import { z } from "zod";
import { BOT_DIFFICULTIES, type BotDifficultyId } from "@/components/chess/bot-helpers";
import { isValidEmail } from "@/lib/email";

const ROOM_CODE_REGEX = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/;
const SQUARE_REGEX = /^[a-h][1-8]$/;

// Zero-width and bidi-override characters (including U+202A-202E, U+2066-2069)
const INVISIBLE_UNICODE_REGEX = /[\u200B-\u200F\u202A-\u202E\u2060\u2066-\u2069\uFEFF]/g;
// C0/C1 control characters excluding standard whitespace (\t, \n, \r) so whitespace can collapse cleanly
const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

/** Normalize user-supplied text (NFC, strip control/zero-width/bidi chars, collapse whitespace, trim). */
export function normalizeSafeText(value: string): string {
  return value
    .normalize("NFC")
    .replace(INVISIBLE_UNICODE_REGEX, "")
    .replace(CONTROL_CHARS_REGEX, "")
    .replace(/\s+/g, " ")
    .trim();
}

export const roomCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(ROOM_CODE_REGEX, "Invalid room code");

export const squareSchema = z
  .string()
  .regex(SQUARE_REGEX, "Invalid board square");

export const promotionPieceSchema = z.enum(["q", "r", "b", "n"]);

export const botDifficultySchema = z.enum(
  BOT_DIFFICULTIES as [BotDifficultyId, ...BotDifficultyId[]],
);

export const playerColorSchema = z.enum(["white", "black"]);

export const emailSchema = z
  .string()
  .trim()
  .refine(isValidEmail, "Invalid email address");

/**
 * Reusable text schema that normalises BEFORE validating min/max length:
 * NFC, strips control/zero-width/bidi-override chars, collapses whitespace, and trims.
 */
export function safeText({ min = 1, max }: { min?: number; max: number }) {
  return z
    .string()
    .transform(normalizeSafeText)
    .pipe(
      z
        .string()
        .min(min, `Must be at least ${min} characters`)
        .max(max, `Must be at most ${max} characters`),
    );
}
