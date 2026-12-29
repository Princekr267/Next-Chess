import { createHmac } from "node:crypto";
import { COACH_SCHEMA_LIMITS, validateCoachOutput } from "./coach/validator";
import type { CoachFacts, CoachReportContent } from "./coach/types";

const GROQ_CHAT_COMPLETIONS_URL = "https://api.groq.com/openai/v1/chat/completions";
const PROVIDER_LABEL = "Groq";
const DEFAULT_DAILY_CAP = 10;
const MIN_DAILY_CAP = 1;
const MAX_DAILY_CAP = 100;
const MAX_COMPLETION_TOKENS = 700;
const TEMPERATURE = 0.3;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_SHORT_RETRY_AFTER_MS = 2_000;

export interface CoachRuntimeConfig {
  enabled: boolean;
  apiKey: string | null;
  model: string | null;
  providerLabel: string | null;
  dailyCap: number | null;
}

/**
 * Parses `AI_COACH_DAILY_CAP` safely into an integer in `[1, 100]`, defaulting to `10`.
 */
export function parseDailyCap(raw: string | undefined): number {
  if (!raw || !/^\s*\d+\s*$/.test(raw)) {
    return DEFAULT_DAILY_CAP;
  }
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isSafeInteger(parsed)) {
    return DEFAULT_DAILY_CAP;
  }
  return Math.max(MIN_DAILY_CAP, Math.min(MAX_DAILY_CAP, parsed));
}

/**
 * Server-only runtime configuration for Groq AI Coach.
 * Returns `enabled: false` with null metadata if flag !== `"true"`, key missing, or model missing.
 */
export function getCoachRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): CoachRuntimeConfig {
  const flagEnabled = env.AI_COACH_ENABLED === "true";
  const apiKey = env.GROQ_API_KEY?.trim() || null;
  const model = env.GROQ_MODEL?.trim() || null;

  if (!flagEnabled || !apiKey || !model) {
    return {
      enabled: false,
      apiKey: null,
      model: null,
      providerLabel: null,
      dailyCap: null,
    };
  }

  return {
    enabled: true,
    apiKey,
    model,
    providerLabel: PROVIDER_LABEL,
    dailyCap: parseDailyCap(env.AI_COACH_DAILY_CAP),
  };
}

/**
 * Computes a non-reversible pseudonymous identifier for Groq's optional `user` monitoring field
 * so raw user IDs are never shared externally.
 */
export function hashUserForLlm(userId: string, secret?: string | null): string | undefined {
  const key = secret || process.env.BETTER_AUTH_SECRET || process.env.GROQ_API_KEY;
  if (!key) return undefined;
  return createHmac("sha256", key).update(userId).digest("hex").slice(0, 32);
}

/**
 * Reasoning models spend completion tokens on thinking before they answer, so
 * they get a small thinking effort and room for it on top of the answer.
 */
export function completionBudget(
  model: string,
  answerTokens: number,
): { max_completion_tokens: number; reasoning_effort?: "low" } {
  return model.startsWith("openai/gpt-oss")
    ? { max_completion_tokens: answerTokens + 1500, reasoning_effort: "low" }
    : { max_completion_tokens: answerTokens };
}

/** Models that support it are held to the exact shape, and to real moments. */
function coachResponseFormat(model: string, facts: CoachFacts) {
  if (!model.startsWith("openai/gpt-oss")) return { type: "json_object" };
  const text = (maxChars: number) => ({ type: "string", description: `At most ${maxChars} characters` });
  const plies = facts.criticalMoments.map((m) => m.ply);
  return {
    type: "json_schema",
    json_schema: {
      name: "coach_report",
      strict: true,
      schema: {
        type: "object",
        additionalProperties: false,
        required: ["summary", "strengths", "focusArea", "moments"],
        properties: {
          summary: text(COACH_SCHEMA_LIMITS.summaryMaxChars),
          strengths: { type: "array", items: text(COACH_SCHEMA_LIMITS.strengthMaxChars) },
          focusArea: text(COACH_SCHEMA_LIMITS.focusAreaMaxChars),
          moments: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["ply", "explanation"],
              properties: {
                ply: { type: "integer", ...(plies.length > 0 ? { enum: plies } : {}) },
                explanation: text(COACH_SCHEMA_LIMITS.momentMaxChars),
              },
            },
          },
        },
      },
    },
  };
}

export type LlmCoachOutcome =
  | {
      ok: true;
      report: CoachReportContent;
      model: string;
    }
  | {
      ok: false;
      kind: "rate_limited" | "config_or_request_error" | "unavailable" | "invalid_output";
      friendlyNote?: string;
    };

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseRetryAfterMs(headerVal: string | null): number | null {
  if (!headerVal) return null;
  const seconds = Number(headerVal.trim());
  if (!Number.isFinite(seconds) || seconds <= 0) return null;
  return Math.round(seconds * 1000);
}

/** The provider's short error code, such as `model_not_found`. Never its message. */
async function readErrorCode(response: Response): Promise<string | null> {
  try {
    const body = (await response.json()) as { error?: { code?: unknown } };
    const code = body.error?.code;
    return typeof code === "string" && /^[a-z_]{1,40}$/.test(code) ? code : null;
  } catch {
    return null;
  }
}

interface GroqChoiceMessage {
  content?: unknown;
}

interface GroqChatResponse {
  choices?: Array<{ message?: GroqChoiceMessage }>;
}

/**
 * Thin `fetch`-based adapter for Groq's OpenAI-compatible Chat Completions endpoint.
 * Enforces 20 s timeout, JSON object mode, at most 1 retry, and strict `validateCoachOutput`.
 * Never logs prompts, responses, or API keys.
 */
export async function requestGroqCoachReport(params: {
  apiKey: string;
  model: string;
  systemPrompt: string;
  userPrompt: string;
  facts: CoachFacts;
  userHash?: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
  sleepImpl?: (ms: number) => Promise<void>;
}): Promise<LlmCoachOutcome> {
  const {
    apiKey,
    model,
    systemPrompt,
    userPrompt,
    facts,
    userHash,
    fetchImpl = fetch,
    timeoutMs = REQUEST_TIMEOUT_MS,
    sleepImpl = sleepMs,
  } = params;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(GROQ_CHAT_COMPLETIONS_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: TEMPERATURE,
          ...completionBudget(model, MAX_COMPLETION_TOKENS),
          response_format: coachResponseFormat(model, facts),
          ...(userHash ? { user: userHash } : {}),
        }),
      });

      if (response.status === 429) {
        const retryMs = parseRetryAfterMs(response.headers.get("retry-after"));
        if (attempt === 0 && retryMs !== null && retryMs <= MAX_SHORT_RETRY_AFTER_MS) {
          await sleepImpl(retryMs);
          continue;
        }
        console.warn("[llm] Coach provider returned 429 rate limit.");
        return {
          ok: false,
          kind: "rate_limited",
          friendlyNote: "Coach is busy, try again soon.",
        };
      }

      if (response.status >= 400 && response.status < 500) {
        const code = await readErrorCode(response);
        console.error(
          `[llm] Coach provider request rejected (HTTP ${response.status}${code ? `, ${code}` : ""}).`,
        );
        // The model wrote something that was not the JSON we asked for.
        if (code === "json_validate_failed") {
          if (attempt === 0) continue;
          return { ok: false, kind: "invalid_output" };
        }
        if (code === "model_not_found") {
          console.error("[llm] GROQ_MODEL is not a model this key can use. See README.");
        }
        return { ok: false, kind: "config_or_request_error" };
      }

      if (!response.ok) {
        console.warn(`[llm] Coach provider upstream error (HTTP ${response.status}).`);
        if (attempt === 0) continue;
        return { ok: false, kind: "unavailable" };
      }

      const json = (await response.json()) as GroqChatResponse;
      const content = json.choices?.[0]?.message?.content;
      if (typeof content !== "string") {
        if (attempt === 0) continue;
        return { ok: false, kind: "invalid_output" };
      }

      const validated = validateCoachOutput(content, facts);
      if (!validated.ok) {
        console.warn(`[llm] Coach output rejected by validator: ${validated.reason}`);
        if (attempt === 0) continue;
        return { ok: false, kind: "invalid_output" };
      }

      return { ok: true, report: validated.report, model };
    } catch (err) {
      const isTimeout = err instanceof Error && err.name === "AbortError";
      console.warn(
        isTimeout ? "[llm] Coach provider request timed out." : "[llm] Coach provider network failure.",
      );
      if (attempt === 0) continue;
      return { ok: false, kind: "unavailable" };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, kind: "unavailable" };
}
