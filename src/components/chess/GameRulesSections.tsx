"use client";

import React, { useId } from "react";
import { SlidingTabGroup } from "@/components/ui/SlidingTabGroup";
import { AlertTriangle, Eye, Lightbulb, Minus, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import {
  ASSIST_LIMIT_MAX,
  ASSIST_LIMIT_MIN,
  clampAssistLimit,
  DEFAULT_GAME_SETTINGS,
  formatQuotaSummary,
  ONLINE_MAX_HINTS,
  ONLINE_MAX_UNDOS,
  sanitizeForOnline,
  type AssistMode,
  type AssistQuota,
  type GameSettings,
  type HintRevealMode,
} from "@/lib/game-settings";
import type { OnlineMatchRules } from "@/lib/online-room-rules";
import { SlidingSelector } from "@/components/ui/SlidingSelector";

export type RulesVariant = "bot" | "local" | "online";

export const RULES_FOCUS_RING =
  "focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2";

export function onlineRulesToQuotas(rules: OnlineMatchRules): {
  hints: AssistQuota;
  undo: AssistQuota;
  hintReveal: HintRevealMode;
} {
  return {
    hints: {
      mode: rules.hintsLimit > 0 ? "limited" : "off",
      limit:
        rules.hintsLimit > 0
          ? Math.min(ONLINE_MAX_HINTS, Math.max(ASSIST_LIMIT_MIN, rules.hintsLimit))
          : 1,
    },
    undo: {
      mode: rules.takebackLimit > 0 ? "limited" : "off",
      limit:
        rules.takebackLimit > 0
          ? Math.min(ONLINE_MAX_UNDOS, Math.max(ASSIST_LIMIT_MIN, rules.takebackLimit))
          : 1,
    },
    hintReveal: rules.hintReveal === "piece" ? "piece" : "move",
  };
}

export function quotasToOnlineRules(
  hints: AssistQuota,
  undo: AssistQuota,
  hintReveal: HintRevealMode,
): OnlineMatchRules {
  const sanitized = sanitizeForOnline({
    ...DEFAULT_GAME_SETTINGS,
    hints,
    undo,
    hintReveal,
  });
  return {
    hintsLimit:
      sanitized.hints.mode === "off"
        ? 0
        : Math.min(ONLINE_MAX_HINTS, clampAssistLimit(sanitized.hints.limit)),
    takebackLimit:
      sanitized.undo.mode === "off"
        ? 0
        : Math.min(ONLINE_MAX_UNDOS, clampAssistLimit(sanitized.undo.limit)),
    hintReveal: sanitized.hintReveal,
  };
}

export function QuotaConfigurator({
  label,
  helperText,
  quota,
  allowUnlimited,
  maxLimit,
  icon,
  onChange,
}: {
  label: string;
  helperText: string;
  quota: AssistQuota;
  allowUnlimited: boolean;
  maxLimit: number;
  icon: React.ReactNode;
  onChange: (next: AssistQuota) => void;
}) {
  const modeOptions: { value: AssistMode; label: string }[] = allowUnlimited
    ? [
        { value: "off", label: "Off" },
        { value: "limited", label: "Limited" },
        { value: "unlimited", label: "Unlimited" },
      ]
    : [
        { value: "off", label: "Off" },
        { value: "limited", label: "Limited" },
      ];

  const sliderId = useId();
  const effectiveLimit = Math.min(maxLimit, clampAssistLimit(quota.limit));
  const span = Math.max(1, maxLimit - ASSIST_LIMIT_MIN);
  const rangePct = Math.round(((effectiveLimit - ASSIST_LIMIT_MIN) / span) * 100);

  return (
    <div className="clay-raised-sm min-w-0 p-3.5 flex flex-col gap-3">
      <div className="min-w-0 flex flex-col gap-1">
        <span className="flex items-center gap-1.5 text-sm font-black text-[#2e2010]">
          {icon}
          <span className="truncate">{label}</span>
        </span>
        <span className="text-xs font-medium text-[#5c4630] leading-snug">
          {helperText}
        </span>
      </div>

      <SlidingTabGroup
        activeKey={quota.mode}
        layoutKey={allowUnlimited ? "3" : "2"}
        variant="clay"
        role="group"
        aria-label={`${label} mode`}
        className={`clay-inset grid ${
          allowUnlimited
            ? "grid-cols-[repeat(3,minmax(0,1fr))]"
            : "grid-cols-[repeat(2,minmax(0,1fr))]"
        } gap-1.5 p-1.5 min-w-0`}
      >
        {modeOptions.map((opt) => (
          <button
            key={opt.value}
            type="button"
            data-slide-key={opt.value}
            data-slide-active={quota.mode === opt.value ? "true" : "false"}
            aria-pressed={quota.mode === opt.value}
            onClick={() =>
              onChange({
                mode: opt.value,
                limit: effectiveLimit,
              })
            }
            className={`clay-segment min-h-[44px] min-w-0 px-1.5 text-xs tracking-tight truncate transition-colors ${RULES_FOCUS_RING}`}
          >
            {opt.label}
          </button>
        ))}
      </SlidingTabGroup>

      {quota.mode === "limited" && (
        <div className="space-y-1.5 pt-0.5 min-w-0 clay-fade-in motion-reduce:animate-none">
          <div className="flex items-center justify-between gap-2 min-w-0">
            <label htmlFor={sliderId} className="text-xs font-bold text-[#5c4630]">
              Count (1–{maxLimit})
            </label>
            <span
              aria-live="polite"
              aria-label={`${label} limit: ${effectiveLimit}`}
              className="clay-inset px-2.5 py-0.5 text-xs font-black text-[#2e2010] tabular-nums"
            >
              {effectiveLimit}
            </span>
          </div>

          <div className="clay-inset px-2 py-1 flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label={`Decrease ${label} limit`}
              disabled={effectiveLimit <= ASSIST_LIMIT_MIN}
              onClick={() =>
                onChange({ ...quota, limit: Math.max(ASSIST_LIMIT_MIN, effectiveLimit - 1) })
              }
              className={`clay-stepper shrink-0 flex items-center justify-center disabled:opacity-45 ${RULES_FOCUS_RING}`}
            >
              <Minus className="w-4 h-4" />
            </button>
            <input
              id={sliderId}
              type="range"
              min={ASSIST_LIMIT_MIN}
              max={maxLimit}
              step={1}
              value={effectiveLimit}
              aria-label={`${label} count slider`}
              aria-valuemin={ASSIST_LIMIT_MIN}
              aria-valuemax={maxLimit}
              aria-valuenow={effectiveLimit}
              onChange={(e) =>
                onChange({
                  ...quota,
                  limit: Math.min(maxLimit, Math.max(ASSIST_LIMIT_MIN, Number(e.target.value))),
                })
              }
              className={`clay-range flex-1 min-w-0 ${RULES_FOCUS_RING}`}
              style={{ "--range-pct": `${rangePct}%` } as React.CSSProperties}
            />
            <button
              type="button"
              aria-label={`Increase ${label} limit`}
              disabled={effectiveLimit >= maxLimit}
              onClick={() =>
                onChange({ ...quota, limit: Math.min(maxLimit, effectiveLimit + 1) })
              }
              className={`clay-stepper shrink-0 flex items-center justify-center disabled:opacity-45 ${RULES_FOCUS_RING}`}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AssistToggleRow({
  label,
  helperText,
  checked,
  onToggle,
}: {
  label: string;
  helperText: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className={`clay-raised-sm min-h-[44px] w-full min-w-0 p-3.5 flex items-center justify-between gap-3 text-left transition-transform active:scale-[0.99] motion-reduce:transition-none ${RULES_FOCUS_RING}`}
    >
      <div className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-sm font-black text-[#2e2010]">{label}</span>
        <span className="text-xs font-medium text-[#5c4630] leading-snug">
          {helperText}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className={`w-7 text-right text-xs font-black ${checked ? "text-[#053d2a]" : "text-[#5c4630]"}`}>
          {checked ? "On" : "Off"}
        </span>
        <span className="clay-toggle-track" data-checked={checked ? "true" : "false"} aria-hidden="true">
          <span className="clay-toggle-knob" />
        </span>
      </div>
    </button>
  );
}

export function HelpRulesSection({
  variant,
  hints,
  undo,
  hintReveal,
  onHintsChange,
  onUndoChange,
  onHintRevealChange,
}: {
  variant: RulesVariant;
  hints: AssistQuota;
  undo: AssistQuota;
  hintReveal: HintRevealMode;
  onHintsChange: (next: AssistQuota) => void;
  onUndoChange: (next: AssistQuota) => void;
  onHintRevealChange: (next: HintRevealMode) => void;
}) {
  const isOnline = variant === "online";

  return (
    <div className="space-y-3 min-w-0">
      <div className="grid grid-cols-1 sm:grid-cols-[repeat(2,minmax(0,1fr))] gap-3 min-w-0">
        <QuotaConfigurator
          label="Hints"
          helperText={
            variant === "local"
              ? "Best-move suggestions per side on their turn."
              : isOnline
                ? `Best-move suggestions per player (max ${ONLINE_MAX_HINTS}).`
                : "Ask Stockfish for a strong move suggestion."
          }
          quota={hints}
          allowUnlimited={!isOnline}
          maxLimit={isOnline ? ONLINE_MAX_HINTS : ASSIST_LIMIT_MAX}
          icon={<Lightbulb className="w-4 h-4 text-[#c97d10] shrink-0" />}
          onChange={onHintsChange}
        />

        <QuotaConfigurator
          label="Undo / Takeback"
          helperText={
            variant === "local"
              ? "Take back moves (tracked per player)."
              : isOnline
                ? `Request to take back your last move (max ${ONLINE_MAX_UNDOS}).`
                : "Roll back your last turn against the bot."
          }
          quota={undo}
          allowUnlimited={!isOnline}
          maxLimit={isOnline ? ONLINE_MAX_UNDOS : ASSIST_LIMIT_MAX}
          icon={<RotateCcw className="w-4 h-4 text-[#5c3800] shrink-0" />}
          onChange={onUndoChange}
        />
      </div>

      {hints.mode !== "off" && (
        <div className="clay-raised-sm min-w-0 p-3.5 space-y-2.5 clay-fade-in motion-reduce:animate-none">
          <div>
            <div className="flex items-center gap-1.5 text-sm font-black text-[#2e2010]">
              <Eye className="w-4 h-4 text-[#0f766e] shrink-0" />
              <span>Hint Reveal</span>
            </div>
            <p className="text-xs font-medium text-[#5c4630] leading-snug mt-0.5">
              Piece highlights only which piece to move; Move highlights origin and destination.
            </p>
          </div>
          <SlidingTabGroup
            activeKey={hintReveal}
            variant="clay"
            role="group"
            aria-label="Hint reveal detail"
            className="clay-inset grid grid-cols-[repeat(2,minmax(0,1fr))] gap-1.5 p-1.5 min-w-0"
          >
            {(["piece", "move"] as const satisfies readonly HintRevealMode[]).map((val) => (
              <button
                key={val}
                type="button"
                data-slide-key={val}
                data-slide-active={hintReveal === val ? "true" : "false"}
                aria-pressed={hintReveal === val}
                onClick={() => onHintRevealChange(val)}
                className={`clay-segment min-h-[44px] min-w-0 px-2 text-xs truncate transition-colors ${RULES_FOCUS_RING}`}
              >
                {val === "piece" ? "Piece Only" : "Full Move"}
              </button>
            ))}
          </SlidingTabGroup>
        </div>
      )}
    </div>
  );
}

export type AssistVisualSettings = Pick<
  GameSettings,
  "showLegalMoves" | "highlightLastMove" | "showEngineEval" | "autoQueen"
>;

export function AssistsRulesSection({
  variant,
  settings,
  onChange,
}: {
  variant: RulesVariant;
  settings: AssistVisualSettings;
  onChange: (patch: Partial<AssistVisualSettings>) => void;
}) {
  // Visual assists remain local per-player preferences in online Friend Duel.
  if (variant === "online") return null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[repeat(2,minmax(0,1fr))] gap-3 min-w-0">
      <AssistToggleRow
        label="Show legal moves"
        helperText="Display dots and capture rings when selecting a piece."
        checked={settings.showLegalMoves}
        onToggle={() => onChange({ showLegalMoves: !settings.showLegalMoves })}
      />
      <AssistToggleRow
        label="Highlight last move"
        helperText="Tint the previous move's starting and target squares."
        checked={settings.highlightLastMove}
        onToggle={() => onChange({ highlightLastMove: !settings.highlightLastMove })}
      />
      {variant === "bot" && (
        <AssistToggleRow
          label="Show engine eval"
          helperText="Display White-relative advantage badge beside the board."
          checked={settings.showEngineEval}
          onToggle={() => onChange({ showEngineEval: !settings.showEngineEval })}
        />
      )}
      <AssistToggleRow
        label="Auto-Queen promotion"
        helperText="Skip the promotion modal and promote pawns straight to Queen."
        checked={settings.autoQueen}
        onToggle={() => onChange({ autoQueen: !settings.autoQueen })}
      />
    </div>
  );
}

export function OnlineRatedBadge({ isUnrated }: { isUnrated: boolean }) {
  return (
    <span
      className={`camp-badge !text-xs !py-1 !px-3 inline-flex items-center gap-1.5 ${
        isUnrated ? "camp-badge-orange" : "camp-badge-teal"
      }`}
    >
      {isUnrated ? (
        <>
          <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Unrated
        </>
      ) : (
        <>
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Rated
        </>
      )}
    </span>
  );
}

export function ReadOnlyHelpItems({
  variant,
  hints,
  undo,
  hintReveal,
  hintsSummary,
  undoSummary,
  showHintRevealRow = variant !== "online",
}: {
  variant: RulesVariant;
  hints: AssistQuota;
  undo: AssistQuota;
  hintReveal: HintRevealMode;
  hintsSummary?: string;
  undoSummary?: string;
  showHintRevealRow?: boolean;
}) {
  const isOnline = variant === "online";
  const revealLabel =
    hints.mode === "off"
      ? "Disabled"
      : hintReveal === "piece"
        ? "Piece Only"
        : "Full Move";

  const hintsText = hintsSummary
    ? `${hintsSummary} (${formatQuotaSummary(hints)})`
    : isOnline
      ? hints.mode === "off"
        ? "Off"
        : `${hints.limit} (${hintReveal === "piece" ? "Piece only" : "Full move"})`
      : formatQuotaSummary(hints);

  const undoText = undoSummary
    ? `${undoSummary} (${formatQuotaSummary(undo)})`
    : isOnline
      ? undo.mode === "off"
        ? "Off"
        : `${undo.limit} max`
      : formatQuotaSummary(undo);

  return (
    <>
      <div className="clay-raised-sm min-w-0 p-3.5">
        <dt className="text-xs font-bold text-[#5c4630] flex items-center gap-1.5 mb-1">
          {isOnline && <Lightbulb className="w-3.5 h-3.5 text-[#c97d10] shrink-0" />}
          <span>{isOnline ? "Hints (per player)" : "Hints"}</span>
        </dt>
        <dd className="text-sm font-black text-[#2e2010] break-words">{hintsText}</dd>
      </div>
      <div className="clay-raised-sm min-w-0 p-3.5">
        <dt className="text-xs font-bold text-[#5c4630] flex items-center gap-1.5 mb-1">
          {isOnline && <RotateCcw className="w-3.5 h-3.5 text-[#5c3800] shrink-0" />}
          <span>{isOnline ? "Takeback (per player)" : "Undo"}</span>
        </dt>
        <dd className="text-sm font-black text-[#2e2010] break-words">{undoText}</dd>
      </div>
      {showHintRevealRow && (
        <div className="clay-raised-sm min-w-0 p-3.5">
          <dt className="text-xs font-bold text-[#5c4630] mb-1">Hint Reveal</dt>
          <dd className="text-sm font-black text-[#2e2010]">{revealLabel}</dd>
        </div>
      )}
    </>
  );
}

export function ReadOnlyAssistsItems({
  variant,
  visualAssists,
}: {
  variant: RulesVariant;
  visualAssists: AssistVisualSettings;
}) {
  if (variant === "online") return null;

  return (
    <>
      <div className="clay-raised-sm min-w-0 p-3.5">
        <dt className="text-xs font-bold text-[#5c4630] mb-1">Legal Moves</dt>
        <dd className="text-sm font-black text-[#2e2010]">
          {visualAssists.showLegalMoves ? "Shown" : "Hidden"}
        </dd>
      </div>
      <div className="clay-raised-sm min-w-0 p-3.5">
        <dt className="text-xs font-bold text-[#5c4630] mb-1">Last Move Highlight</dt>
        <dd className="text-sm font-black text-[#2e2010]">
          {visualAssists.highlightLastMove ? "On" : "Off"}
        </dd>
      </div>
      <div className="clay-raised-sm min-w-0 p-3.5">
        <dt className="text-xs font-bold text-[#5c4630] mb-1">Auto-Queen</dt>
        <dd className="text-sm font-black text-[#2e2010]">
          {visualAssists.autoQueen ? "On" : "Off"}
        </dd>
      </div>
      {variant === "bot" && (
        <div className="clay-raised-sm sm:col-span-2 min-w-0 p-3.5">
          <dt className="text-xs font-bold text-[#5c4630] mb-1">Bot Eval Display</dt>
          <dd className="text-sm font-black text-[#2e2010]">
            {visualAssists.showEngineEval ? "Shown" : "Hidden"}
          </dd>
        </div>
      )}
    </>
  );
}
