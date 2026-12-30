import { describe, expect, it, vi } from "vitest";
import { buildCoachFacts, recomputeAnalysisFromStoredEvals } from "./coach/facts";
import { buildCoachMessages } from "./coach/validator";
import {
  getCoachRuntimeConfig,
  hashUserForLlm,
  parseDailyCap,
  requestGroqCoachReport,
} from "./llm";
import type { GameAnalysisResult } from "./analysis/types";

const FOOLS_MATE_PGN = "1. f3 e5 2. g4 Qh4#";

function makeFacts() {
  const analysis: GameAnalysisResult = {
    version: 1,
    speed: "standard",
    createdAt: "2026-12-06T15:00:00.000Z",
    positions: [
      {
        ply: 0,
        fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
        whiteScore: { cp: 25 },
        whiteWinPct: 52.3,
        bestMoveUci: "e2e4",
        bestFrom: "e2",
        bestTo: "e4",
      },
      {
        ply: 1,
        fen: "rnbqkbnr/pppppppp/8/8/8/5P2/PPPPP1PP/RNBQKBNR b KQkq - 0 1",
        whiteScore: { cp: -130 },
        whiteWinPct: 38.3,
        bestMoveUci: "e7e5",
        bestFrom: "e7",
        bestTo: "e5",
      },
      {
        ply: 2,
        fen: "rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2",
        whiteScore: { cp: -120 },
        whiteWinPct: 39.1,
        bestMoveUci: "g2g3",
        bestFrom: "g2",
        bestTo: "g3",
      },
      {
        ply: 3,
        fen: "rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2",
        whiteScore: { mate: -1 },
        whiteWinPct: 0,
        bestMoveUci: "d8h4",
        bestFrom: "d8",
        bestTo: "h4",
      },
      {
        ply: 4,
        fen: "rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3",
        whiteScore: { mate: 0 },
        whiteWinPct: 0,
        bestMoveUci: null,
        bestFrom: null,
        bestTo: null,
        isTerminal: true,
      },
    ],
    moves: [],
    summary: {
      white: {
        accuracy: 0,
        counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
        phaseAccuracy: { opening: null, middlegame: null, endgame: null },
      },
      black: {
        accuracy: 0,
        counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
        phaseAccuracy: { opening: null, middlegame: null, endgame: null },
      },
      criticalMoments: [],
    },
  };
  const recomputed = recomputeAnalysisFromStoredEvals(FOOLS_MATE_PGN, analysis)!;
  return buildCoachFacts({
    pgn: FOOLS_MATE_PGN,
    analysis: recomputed,
    level: "beginner",
    playerColor: "white",
    result: "loss",
    resultReason: "checkmate",
  });
}

describe("coach env config and anonymised user hash", () => {
  it("disables cleanly when flag, key, or model is missing and parses/clamps cap", () => {
    expect(getCoachRuntimeConfig({}).enabled).toBe(false);
    expect(getCoachRuntimeConfig({ AI_COACH_ENABLED: "true", GROQ_API_KEY: "k" }).enabled).toBe(false);
    expect(getCoachRuntimeConfig({ AI_COACH_ENABLED: "true", GROQ_MODEL: "m" }).enabled).toBe(false);

    const enabled = getCoachRuntimeConfig({
      AI_COACH_ENABLED: "true",
      GROQ_API_KEY: "gsk_test",
      GROQ_MODEL: "llama-3.3-70b-versatile",
      AI_COACH_DAILY_CAP: "25",
    });
    expect(enabled).toEqual({
      enabled: true,
      apiKey: "gsk_test",
      model: "llama-3.3-70b-versatile",
      providerLabel: "Groq",
      dailyCap: 25,
    });

    expect(parseDailyCap(undefined)).toBe(10);
    expect(parseDailyCap("abc")).toBe(10);
    expect(parseDailyCap("0")).toBe(1);
    expect(parseDailyCap("500")).toBe(100);
    expect(hashUserForLlm("user-123", "secret")).not.toContain("user-123");
  });
});

describe("requestGroqCoachReport (mocked fetch)", () => {
  const facts = makeFacts();
  const { systemPrompt, userPrompt } = buildCoachMessages(facts);

  it("returns validated AI report on valid Groq response", async () => {
    const mockFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary: "White opened with f3 and g4, letting Black win fast with Qh4#.",
                  strengths: ["Kept the opening short and clear to review."],
                  focusArea: "Avoid weakening king safety; the engine prefers e4.",
                  moments: [
                    { ply: 3, explanation: "Playing g4 left the king exposed; the engine prefers g3." },
                  ],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const res = await requestGroqCoachReport({
      apiKey: "gsk_test",
      model: "llama-3.3-70b-versatile",
      systemPrompt,
      userPrompt,
      facts,
      fetchImpl: mockFetch,
    });

    expect(res.ok).toBe(true);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("retries once on malformed JSON or invented moves, then rejects with invalid_output", async () => {
    const mockMalformed = vi.fn(async () =>
      new Response(
        JSON.stringify({ choices: [{ message: { content: "{bad-json" } }] }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const resMalformed = await requestGroqCoachReport({
      apiKey: "gsk_test",
      model: "m",
      systemPrompt,
      userPrompt,
      facts,
      fetchImpl: mockMalformed,
    });
    expect(resMalformed).toEqual({ ok: false, kind: "invalid_output" });
    expect(mockMalformed).toHaveBeenCalledTimes(2);

    const mockInvented = vi.fn(async () =>
      new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  summary: "Try playing Nf3 instead of f3.",
                  strengths: ["Good try"],
                  focusArea: "Play e4.",
                  moments: [],
                }),
              },
            },
          ],
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const resInvented = await requestGroqCoachReport({
      apiKey: "gsk_test",
      model: "m",
      systemPrompt,
      userPrompt,
      facts,
      fetchImpl: mockInvented,
    });
    expect(resInvented).toEqual({ ok: false, kind: "invalid_output" });
    expect(mockInvented).toHaveBeenCalledTimes(2);
  });

  it("honours short <=2s retry-after on 429 once and returns friendly rate_limited fallback without long sleep", async () => {
    const sleeps: number[] = [];
    const mock429 = vi.fn(
      async () => new Response("{}", { status: 429, headers: { "retry-after": "1" } }),
    ) as unknown as typeof fetch;

    const res = await requestGroqCoachReport({
      apiKey: "gsk_test",
      model: "m",
      systemPrompt,
      userPrompt,
      facts,
      fetchImpl: mock429,
      sleepImpl: async (ms) => {
        sleeps.push(ms);
      },
    });
    expect(sleeps).toEqual([1000]);
    expect(mock429).toHaveBeenCalledTimes(2);
    expect(res).toEqual({
      ok: false,
      kind: "rate_limited",
      friendlyNote: "Coach is busy, try again soon.",
    });

    // Retry-after > 2s fails fast with zero sleep
    const longSleeps: number[] = [];
    const mockLong429 = vi.fn(
      async () => new Response("{}", { status: 429, headers: { "retry-after": "30" } }),
    ) as unknown as typeof fetch;
    await requestGroqCoachReport({
      apiKey: "gsk_test",
      model: "m",
      systemPrompt,
      userPrompt,
      facts,
      fetchImpl: mockLong429,
      sleepImpl: async (ms) => {
        longSleeps.push(ms);
      },
    });
    expect(longSleeps).toEqual([]);
    expect(mockLong429).toHaveBeenCalledTimes(1);
  });

  it("gives reasoning models room to think and an exact shape, and retries bad JSON", async () => {
    const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
    const bodies: Array<Record<string, unknown>> = [];
    const reject = vi.fn(async (_url: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ error: { code: "json_validate_failed" } }), { status: 400 });
    }) as unknown as typeof fetch;
    const ask = (model: string) =>
      requestGroqCoachReport({ apiKey: "k", model, systemPrompt, userPrompt, facts, fetchImpl: reject });

    expect(await ask("openai/gpt-oss-120b")).toEqual({ ok: false, kind: "invalid_output" });
    expect(bodies).toHaveLength(2);
    expect(bodies[0]).toMatchObject({
      reasoning_effort: "low",
      max_completion_tokens: 2200,
      response_format: { type: "json_schema" },
    });
    await ask("some-other-model");
    expect(bodies[2]).toMatchObject({ max_completion_tokens: 700, response_format: { type: "json_object" } });
    expect(bodies[2]).not.toHaveProperty("reasoning_effort");
    quiet.mockRestore();
  });

  it("fails immediately on 401/404 config errors and retries once on timeout", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const mock401 = vi.fn(
      async () => new Response("Unauthorized", { status: 401 }),
    ) as unknown as typeof fetch;
    const res401 = await requestGroqCoachReport({
      apiKey: "gsk_bad",
      model: "m",
      systemPrompt,
      userPrompt,
      facts,
      fetchImpl: mock401,
    });
    expect(res401).toEqual({ ok: false, kind: "config_or_request_error" });
    expect(mock401).toHaveBeenCalledTimes(1);

    const mockTimeout = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            const abortErr = new Error("Aborted");
            abortErr.name = "AbortError";
            reject(abortErr);
          });
        }),
    ) as unknown as typeof fetch;

    const resTimeout = await requestGroqCoachReport({
      apiKey: "gsk_test",
      model: "m",
      systemPrompt,
      userPrompt,
      facts,
      fetchImpl: mockTimeout,
      timeoutMs: 15,
    });
    expect(resTimeout).toEqual({ ok: false, kind: "unavailable" });
    expect(mockTimeout).toHaveBeenCalledTimes(2);

    errSpy.mockRestore();
    warnSpy.mockRestore();
  });
});
