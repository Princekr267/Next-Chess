"use client";

import React from "react";
import Link from "next/link";
import {
  Clock,
  Users,
  LogIn,
  UserPlus,
  Loader2,
  ArrowLeft,
} from "lucide-react";
import type { HintRevealMode } from "@/lib/game-settings";
import { OnlineRatedBadge, onlineRulesToQuotas, ReadOnlyHelpItems } from "./GameRulesSections";

export interface RoomRulesPreviewData {
  code: string;
  status: string;
  hostName: string;
  hostColor: string;
  timeControl: number;
  increment: number;
  hintsLimit: number;
  takebackLimit: number;
  hintReveal: HintRevealMode;
  isUnrated: boolean;
}

interface MatchRulesPreviewProps {
  preview: RoomRulesPreviewData;
  authenticated: boolean;
  isJoining?: boolean;
  error?: string | null;
  onJoinWithRules: () => void;
  onBack?: () => void;
}

export default function MatchRulesPreview({
  preview,
  authenticated,
  isJoining = false,
  error = null,
  onJoinWithRules,
  onBack,
}: MatchRulesPreviewProps) {
  const nextInviteUrl = `/play?mode=friend&room=${encodeURIComponent(preview.code)}`;
  const encodedNext = encodeURIComponent(nextInviteUrl);

  const guestColorLabel =
    preview.hostColor === "random"
      ? "Random"
      : preview.hostColor === "white"
        ? "Black"
        : "White";

  const quotas = onlineRulesToQuotas({
    hintsLimit: preview.hintsLimit,
    takebackLimit: preview.takebackLimit,
    hintReveal: preview.hintReveal,
  });

  return (
    <div className="w-full max-w-lg mx-auto">
      <div className="camp-card-canvas p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-amber-950/15">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-900/75 block">
              Invite Room · {preview.code}
            </span>
            <h2 className="text-xl font-black text-gray-950 tracking-tight">
              Match Rules Preview
            </h2>
          </div>

          <OnlineRatedBadge isUnrated={preview.isUnrated} />
        </div>

        <p className="text-xs sm:text-sm font-medium text-gray-700 leading-relaxed">
          <strong className="font-black text-gray-950">{preview.hostName}</strong> set the
          following rules for both players. Review them before entering the board:
        </p>

        <dl className="grid grid-cols-1 sm:grid-cols-[repeat(2,minmax(0,1fr))] gap-3 min-w-0">
          <div className="clay-raised-sm min-w-0 p-3.5">
            <dt className="text-xs font-bold text-[var(--ink-muted)] flex items-center gap-1.5 mb-1">
              <Clock className="w-3.5 h-3.5 shrink-0" /> Time Control
            </dt>
            <dd className="text-sm font-black text-[var(--ink-dark)]">
              {preview.timeControl > 0
                ? `${Math.round(preview.timeControl / 60)} min + ${preview.increment}s`
                : "Casual (No Clock)"}
            </dd>
          </div>

          <div className="clay-raised-sm min-w-0 p-3.5">
            <dt className="text-xs font-bold text-[var(--ink-muted)] mb-1">Your Side</dt>
            <dd className="text-sm font-black text-[var(--ink-dark)]">{guestColorLabel}</dd>
          </div>

          <ReadOnlyHelpItems
            variant="online"
            hints={quotas.hints}
            undo={quotas.undo}
            hintReveal={quotas.hintReveal}
            showHintRevealRow={false}
          />
        </dl>

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-rose-400 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800"
          >
            {error}
          </p>
        )}

        {authenticated ? (
          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onJoinWithRules}
              disabled={isJoining || preview.status !== "waiting"}
              className="camp-btn camp-btn-violet min-h-[44px] flex-1 py-3 px-4 text-sm font-black flex items-center justify-center gap-2 shadow-[3px_3px_0px_rgba(var(--shadow-hue),0.75)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-purple-700"
            >
              {isJoining ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Joining...
                </>
              ) : (
                <>
                  <Users className="w-4 h-4" /> Join with these rules
                </>
              )}
            </button>

            {onBack && (
              <button
                type="button"
                onClick={onBack}
                className="camp-btn camp-btn-white min-h-[44px] py-2.5 px-4 text-xs font-black text-gray-800 flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3 rounded-xl border border-amber-400/70 bg-amber-50 p-3.5">
            <p className="text-xs font-bold text-amber-950">
              Sign in or create an account to join this duel with these rules. Your invite link will be preserved after login.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Link
                href={`/sign-in?next=${encodedNext}`}
                className="camp-btn camp-btn-yellow min-h-[44px] py-2.5 px-4 text-xs font-black flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700"
              >
                <LogIn className="w-3.5 h-3.5" /> Sign In to Join
              </Link>
              <Link
                href={`/sign-up?next=${encodedNext}`}
                className="camp-btn camp-btn-teal min-h-[44px] py-2.5 px-4 text-xs font-black flex items-center justify-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <UserPlus className="w-3.5 h-3.5" /> Create Account
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
