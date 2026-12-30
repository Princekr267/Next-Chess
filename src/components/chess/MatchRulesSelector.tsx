"use client";

import React from "react";
import { isRoomUnrated, type OnlineMatchRules } from "@/lib/online-room-rules";
import {
  HelpRulesSection,
  OnlineRatedBadge,
  onlineRulesToQuotas,
  quotasToOnlineRules,
} from "./GameRulesSections";

interface MatchRulesSelectorProps {
  rules: OnlineMatchRules;
  noClock?: boolean;
  onChange: (rules: OnlineMatchRules) => void;
}

export default function MatchRulesSelector({ rules, noClock = false, onChange }: MatchRulesSelectorProps) {
  const hasHelp = isRoomUnrated(rules);
  const unrated = hasHelp || noClock;
  const { hints, undo, hintReveal } = onlineRulesToQuotas(rules);

  return (
    <section aria-label="Match rules" className="clay-raised p-4 sm:p-5 space-y-4 min-w-0">
      <div className="clay-raised-sm p-3.5 flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="min-w-0">
          <h3 className="text-xs font-black uppercase tracking-wider text-[var(--ink-dark)]">
            Match Rules
          </h3>
          <p className="text-xs font-medium text-[var(--ink-muted)] mt-0.5">
            Shared equally with both players and locked once created.
          </p>
        </div>

        <OnlineRatedBadge isUnrated={unrated} />
      </div>

      <HelpRulesSection
        variant="online"
        hints={hints}
        undo={undo}
        hintReveal={hintReveal}
        onHintsChange={(nextHints) => onChange(quotasToOnlineRules(nextHints, undo, hintReveal))}
        onUndoChange={(nextUndo) => onChange(quotasToOnlineRules(hints, nextUndo, hintReveal))}
        onHintRevealChange={(nextReveal) => onChange(quotasToOnlineRules(hints, undo, nextReveal))}
      />

      {unrated && (
        <p
          className="clay-raised-sm px-3.5 py-2.5 text-xs font-bold text-[var(--ink-warn)]"
          style={{
            background: "linear-gradient(145deg, var(--base-orange) 0%, var(--base-yellow) 100%)",
          }}
        >
          {hasHelp ? "Enabling hints or takebacks marks" : "Playing without a clock marks"} this duel as{" "}
          <strong>Unrated</strong> (Elo ratings stay unchanged).
        </p>
      )}
      {!unrated && (
        <p className="text-xs font-medium text-[var(--ink-muted)]">
          Ratings change once both players have a verified email and have each made a move.
        </p>
      )}
    </section>
  );
}
