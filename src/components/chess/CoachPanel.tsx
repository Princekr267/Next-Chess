"use client";

import React, { useEffect, useMemo, useState } from "react";
import { RefreshCw, Sparkles, Target, CheckCircle2, AlertCircle } from "lucide-react";
import { buildCoachFacts } from "@/lib/coach/facts";
import { buildTemplateCoachReport } from "@/lib/coach/validator";
import {
  COACH_LEVELS,
  type CoachLevel,
  type CoachReportsMap,
  type CoachStatusPayload,
  type StoredCoachReport,
} from "@/lib/coach/types";
import type { GameAnalysisResult } from "@/lib/analysis/types";
import { SlidingSelector } from "@/components/ui/SlidingSelector";

const LEVEL_STORAGE_KEY = "next_chess_coach_level_v1";

const LEVEL_LABELS: Record<CoachLevel, string> = {
  beginner: "Beginner",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

interface CoachPanelProps {
  pgn: string;
  analysis: GameAnalysisResult | null;
  playerColor: "white" | "black";
  matchId: number | null;
  isSignedIn: boolean;
  result?: "win" | "loss" | "draw";
  resultReason?: string | null;
  openingEco?: string | null;
  openingName?: string | null;
  initialCoachReports?: CoachReportsMap | null;
  onCoachReportSaved?: (report: StoredCoachReport) => void;
  onJumpToPly: (ply: number) => void;
}

function loadSavedLevel(): CoachLevel {
  try {
    const raw = localStorage.getItem(LEVEL_STORAGE_KEY);
    if (raw === "beginner" || raw === "intermediate" || raw === "advanced") {
      return raw;
    }
  } catch {
    // Ignore storage read errors
  }
  return "intermediate";
}

function findCachedForLevel(
  reports: CoachReportsMap | null | undefined,
  level: CoachLevel,
  analysisVersion: number,
): StoredCoachReport | null {
  if (!reports) return null;
  const entries = Object.values(reports);
  return (
    entries.find(
      (r) => r.level === level && r.analysisVersion === analysisVersion,
    ) ?? null
  );
}

/**
 * Lazy-loaded Coach tab inside `AnalysisView`.
 * Fetches `/api/coach/status` ONLY when opened; fails closed on error/disabled flag
 * while still providing an instant non-AI facts-based summary.
 */
export function CoachPanel({
  pgn,
  analysis,
  playerColor,
  matchId,
  isSignedIn,
  result = "draw",
  resultReason = null,
  openingEco = null,
  openingName = null,
  initialCoachReports = null,
  onCoachReportSaved,
  onJumpToPly,
}: CoachPanelProps) {
  const [level, setLevel] = useState<CoachLevel>(() => loadSavedLevel());
  const [statusLoading, setStatusLoading] = useState<boolean>(() => Boolean(isSignedIn && matchId));
  const [statusPayload, setStatusPayload] = useState<CoachStatusPayload | null>(null);
  const [statusFailed, setStatusFailed] = useState(false);

  const [reportsByKey, setReportsByKey] = useState<CoachReportsMap>(
    () => initialCoachReports ?? {},
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(LEVEL_STORAGE_KEY, level);
    } catch {
      // Ignore storage write errors
    }
  }, [level]);

  // Fetch status lazily ONLY when the Coach tab is mounted & user has a saved match
  useEffect(() => {
    if (!isSignedIn || !matchId) {
      return;
    }
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) {
        setStatusLoading(true);
        setStatusFailed(false);
      }
    });

    fetch("/api/coach/status", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as CoachStatusPayload;
      })
      .then((data) => {
        if (!cancelled) {
          setStatusPayload(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setStatusFailed(true);
          setStatusPayload({
            enabled: false,
            providerLabel: null,
            remainingToday: null,
            dailyCap: null,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setStatusLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSignedIn, matchId]);

  const templateFallback = useMemo(() => {
    if (!analysis || !pgn.trim()) return null;
    const facts = buildCoachFacts({
      pgn,
      analysis,
      level,
      playerColor,
      result,
      resultReason,
      openingEco,
      openingName,
    });
    return buildTemplateCoachReport(facts, analysis.version);
  }, [analysis, level, openingEco, openingName, pgn, playerColor, result, resultReason]);

  const activeCachedReport = useMemo(() => {
    if (!analysis) return null;
    return findCachedForLevel(reportsByKey, level, analysis.version);
  }, [analysis, level, reportsByKey]);

  /** A stand-in summary shown after a failed try does not count as a report. */
  const hasAiReport = activeCachedReport?.source === "ai";
  const displayedReport: StoredCoachReport | null =
    activeCachedReport ?? templateFallback;

  async function handleRequestCoach(regenerate: boolean) {
    if (!matchId || !analysis || isGenerating) return;
    setIsGenerating(true);
    setRequestError(null);

    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ matchId, level, regenerate }),
      });

      const data = (await res.json()) as {
        report?: StoredCoachReport;
        remainingToday?: number;
        dailyCap?: number;
        error?: string;
      };

      if (typeof data.remainingToday === "number" && typeof data.dailyCap === "number") {
        setStatusPayload((prev) => ({
          enabled: prev?.enabled ?? true,
          providerLabel: prev?.providerLabel ?? "Groq",
          remainingToday: data.remainingToday ?? prev?.remainingToday ?? null,
          dailyCap: data.dailyCap ?? prev?.dailyCap ?? null,
        }));
      }

      if (!res.ok) {
        setRequestError(data.error ?? "Unable to generate AI Coach report right now.");
        return;
      }

      if (data.report) {
        const received = data.report;
        setReportsByKey((prev) => ({ ...prev, [received.cacheKey]: received }));
        if (received.source === "ai") {
          onCoachReportSaved?.(received);
        }
      }
    } catch {
      setRequestError("Network error contacting AI Coach. Showing engine summary instead.");
    } finally {
      setIsGenerating(false);
    }
  }

  // Gate 1: Guest or unsaved live overlay
  if (!isSignedIn || !matchId) {
    return (
      <div className="camp-card-dark rounded-2xl p-5 flex flex-col gap-3 text-center">
        <p className="text-sm font-black text-amber-100">
          {!isSignedIn
            ? "Sign in to use the coach"
            : "This game is not in your history yet"}
        </p>
        <p className="text-xs text-slate-300 leading-relaxed">
          {!isSignedIn
            ? "Guests can analyze games freely with Stockfish, while AI Coach explanations require a signed-in account and saved game."
            : "The coach explains games saved to your account. This one is still being saved, or saving it failed."}
        </p>
        {templateFallback && (
          <div className="mt-2 rounded-xl p-3 bg-[var(--surface-panel-dark)] border border-amber-900/35 text-left space-y-2">
            <span className="camp-badge camp-badge-slate !text-[10px]">
              Engine-only summary
            </span>
            <p className="text-xs text-amber-100/90 leading-relaxed">
              {templateFallback.summary}
            </p>
          </div>
        )}
      </div>
    );
  }

  // Gate 2: Analysis must be finished before invoking Coach
  if (!analysis || analysis.moves.length === 0) {
    return (
      <div className="camp-card-dark rounded-2xl p-5 text-center space-y-2">
        <p className="text-sm font-black text-amber-100">Run Stockfish analysis first</p>
        <p className="text-xs text-slate-300">
          Click Analyze Game to compute move evaluations so the coach can explain them accurately.
        </p>
      </div>
    );
  }

  const aiEnabled = Boolean(statusPayload?.enabled && !statusFailed);
  const remainingToday = statusPayload?.remainingToday ?? null;
  const dailyCap = statusPayload?.dailyCap ?? null;
  const limitReached = aiEnabled && remainingToday !== null && remainingToday <= 0;

  return (
    <div className="camp-card-dark rounded-2xl p-4 flex flex-col gap-3.5">
      {/* Header + Segmented Level Selector */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <span className="text-xs font-black uppercase tracking-wider text-amber-200/90 flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-amber-300" aria-hidden="true" />
          <span>AI Coach</span>
        </span>
        {aiEnabled && remainingToday !== null && dailyCap !== null && (
          <span className="text-[11px] font-bold text-amber-300/90 tabular-nums">
            {remainingToday} left today · resets daily
          </span>
        )}
      </div>

      {/* Clay Segmented Control */}
      <SlidingSelector
        variant="segmented"
        ariaLabel="Coaching explanation level"
        value={level}
        onChange={setLevel}
        className="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[var(--surface-well)]"
        options={COACH_LEVELS.map((lvl) => ({
          value: lvl,
          label: LEVEL_LABELS[lvl],
          disabled: isGenerating,
          className:
            "min-h-[44px] py-1.5 px-2 rounded-xl text-xs font-black flex items-center justify-center transition-colors disabled:opacity-60",
          activeClassName: "text-[var(--ink-warm-accent)]",
          inactiveClassName: "text-amber-100/80 hover:text-white hover:bg-white/5",
          activeStyle: {
            background: "var(--slide-pill-bg)",
            boxShadow: "var(--clay-shadow-badge)",
          },
        }))}
      />

      {/* Loading Skeleton for initial status or generation */}
      {(statusLoading || isGenerating) && (
        <div
          aria-busy="true"
          aria-label={isGenerating ? "Generating coaching report" : "Checking coach availability"}
          className="rounded-xl p-4 bg-[var(--surface-panel-dark)] border border-amber-900/35 space-y-2.5 motion-reduce:animate-none animate-pulse"
        >
          <div className="h-3.5 w-3/4 rounded bg-amber-900/40" />
          <div className="h-3 w-full rounded bg-amber-900/30" />
          <div className="h-3 w-5/6 rounded bg-amber-900/30" />
        </div>
      )}

      {/* Action Buttons (only shown when AI Coach is enabled) */}
      {!statusLoading && aiEnabled && !isGenerating && (
        <div className="flex flex-col gap-2">
          {limitReached && !activeCachedReport ? (
            <div className="rounded-xl p-3 bg-amber-950/60 border border-amber-700/40 text-xs font-bold text-amber-200 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-300" aria-hidden="true" />
              <span>
                Daily AI limit reached ({dailyCap}/day, resets daily UTC). Showing engine-derived summary below.
              </span>
            </div>
          ) : (
            <button
              type="button"
              disabled={isGenerating || (limitReached && !activeCachedReport)}
              onClick={() => void handleRequestCoach(hasAiReport)}
              className="camp-btn camp-btn-yellow min-h-[44px] w-full !py-2.5 !px-4 !text-xs font-black flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {hasAiReport ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Regenerate ({LEVEL_LABELS[level]})</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    Explain my game
                    {remainingToday !== null ? ` (${remainingToday} left today)` : ""}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {requestError && (
        <div className="rounded-xl p-3 bg-rose-950/60 border border-rose-700/40 text-xs font-bold text-rose-200">
          {requestError}
        </div>
      )}

      {/* Coach Report Content (AI or template fallback) */}
      {!statusLoading && !isGenerating && displayedReport && (
        <div className="flex flex-col gap-3">
          {displayedReport.note && (
            <div className="rounded-xl px-3 py-2 bg-[var(--surface-panel-dark-elevated)] border border-amber-800/40 text-xs font-bold text-amber-200">
              {displayedReport.note}
            </div>
          )}

          {/* Summary Card */}
          <div className="rounded-xl p-3.5 bg-[var(--surface-panel-dark)] border border-amber-900/35 space-y-1.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-black uppercase tracking-wider text-amber-300/90">
                Game Summary
              </span>
              <span
                className={`camp-badge !text-[10px] !py-0.5 !px-2 ${
                  displayedReport.source === "ai"
                    ? "camp-badge-teal"
                    : "camp-badge-slate"
                }`}
              >
                {displayedReport.source === "ai" ? "AI Coach" : "Engine Summary"}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-amber-50/95 leading-relaxed">
              {displayedReport.summary}
            </p>
          </div>

          {/* Strengths */}
          {displayedReport.strengths.length > 0 && (
            <div className="rounded-xl p-3.5 bg-[var(--surface-panel-dark)] border border-amber-900/35 space-y-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Strengths</span>
              </span>
              <ul className="space-y-1.5 text-xs text-slate-200 list-disc list-inside">
                {displayedReport.strengths.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Focus Area */}
          <div className="rounded-xl p-3.5 bg-[var(--surface-panel-dark)] border border-amber-900/35 space-y-1.5">
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Focus Area</span>
            </span>
            <p className="text-xs text-slate-200 leading-relaxed">
              {displayedReport.focusArea}
            </p>
          </div>

          {/* Moment Cards */}
          {displayedReport.moments.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-amber-200/80 block">
                Key Moments (tap to inspect on board)
              </span>
              {displayedReport.moments.map((moment) => (
                <button
                  key={moment.ply}
                  type="button"
                  onClick={() => onJumpToPly(moment.ply)}
                  className="camp-btn camp-btn-slate min-h-[44px] w-full !p-3 !text-left flex flex-col items-start gap-1"
                >
                  <span className="text-[11px] font-mono font-black text-amber-300">
                    Move {Math.ceil(moment.ply / 2)}
                    {moment.ply % 2 === 1 ? " (White)" : " (Black)"}
                  </span>
                  <span className="text-xs font-medium text-amber-50/90 leading-relaxed whitespace-normal">
                    {moment.explanation}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Trust & Privacy Notice */}
          <div className="pt-1 text-[11px] text-slate-400 space-y-0.5 leading-snug">
            <p>AI-generated; engine evaluations are the source of truth.</p>
            {aiEnabled && statusPayload?.providerLabel && (
              <p>
                Sends anonymised moves and engine evaluations to{" "}
                {statusPayload.providerLabel}. No names or emails.
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
