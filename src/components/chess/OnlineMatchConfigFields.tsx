"use client";

import React, { useId } from "react";
import dynamic from "next/dynamic";
import { Clock, Shuffle } from "lucide-react";
import type { OnlineMatchRules } from "@/lib/online-room-rules";

export const ONLINE_TIME_CONTROLS = [
  { label: "Casual", totalSec: 0, incSec: 0, desc: "No clock" },
  { label: "1 min", totalSec: 60, incSec: 0, desc: "Bullet" },
  { label: "3 min", totalSec: 180, incSec: 2, desc: "3 | 2 Blitz" },
  { label: "5 min", totalSec: 300, incSec: 0, desc: "5 | 0 Blitz" },
  { label: "10 min", totalSec: 600, incSec: 5, desc: "10 | 5 Rapid" },
  { label: "Custom", totalSec: 900, incSec: 0, desc: "Choose time" },
] as const;

const MatchRulesSelector = dynamic(() => import("./MatchRulesSelector"), {
  ssr: false,
  loading: () => (
    <div className="rounded-2xl border border-amber-950/15 bg-white/50 p-4 text-xs font-bold text-amber-900/70">
      Loading match rules...
    </div>
  ),
});

export function resolveOnlineTimeControlPayload(
  selectedTimeControl: number,
  customMinutes: number,
  customIncrement: number,
):
  | { ok: true; totalSec: number; incSec: number }
  | { ok: false; error: string } {
  const isCustom = selectedTimeControl === ONLINE_TIME_CONTROLS.length - 1;
  const preset = ONLINE_TIME_CONTROLS[selectedTimeControl];
  const totalSec = isCustom ? customMinutes * 60 : preset?.totalSec ?? -1;
  const incSec = isCustom ? customIncrement : preset?.incSec ?? -1;
  const isCasual = selectedTimeControl === 0;

  if (
    (!isCasual && (!Number.isInteger(totalSec) || totalSec < 60 || totalSec > 7200)) ||
    !Number.isInteger(incSec) ||
    incSec < 0 ||
    incSec > 60
  ) {
    return {
      ok: false,
      error: "Choose a starting time from 1 to 120 minutes and an increment from 0 to 60 seconds.",
    };
  }

  return { ok: true, totalSec, incSec };
}

interface OnlineMatchConfigFieldsProps {
  selectedTimeControl: number;
  onSelectTimeControl: (index: number) => void;
  customMinutes: number;
  onCustomMinutesChange: (minutes: number) => void;
  customIncrement: number;
  onCustomIncrementChange: (seconds: number) => void;
  hostColor: "white" | "black" | "random";
  onHostColorChange: (color: "white" | "black" | "random") => void;
  rules: OnlineMatchRules;
  onRulesChange: (rules: OnlineMatchRules) => void;
}

/**
 * Shared online room time-control, color-preference, and rules selector reused by
 * both `FriendLobby` (Create Room) and `ChallengeFriendModal`.
 */
export function OnlineMatchConfigFields({
  selectedTimeControl,
  onSelectTimeControl,
  customMinutes,
  onCustomMinutesChange,
  customIncrement,
  onCustomIncrementChange,
  hostColor,
  onHostColorChange,
  rules,
  onRulesChange,
}: OnlineMatchConfigFieldsProps) {
  const minSliderId = useId();
  const incSliderId = useId();
  const safeMin = Math.min(120, Math.max(1, Number.isFinite(customMinutes) ? customMinutes : 1));
  const safeInc = Math.min(60, Math.max(0, Number.isFinite(customIncrement) ? customIncrement : 0));
  const minPct = Math.round(((safeMin - 1) / 119) * 100);
  const incPct = Math.round((safeInc / 60) * 100);

  return (
    <div className="space-y-4 min-w-0">
      {/* Time Controls */}
      <div className="clay-raised p-4 sm:p-5 space-y-3 min-w-0">
        <label className="text-xs font-black uppercase tracking-wider text-[#5c3800] flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5 text-[#c97d10] shrink-0" /> Time Control
        </label>
        <div className="grid grid-cols-[repeat(2,minmax(0,1fr))] sm:grid-cols-[repeat(3,minmax(0,1fr))] gap-2.5 min-w-0">
          {ONLINE_TIME_CONTROLS.map((tc, idx) => {
            const isSelected = selectedTimeControl === idx;
            return (
              <button
                key={tc.label}
                type="button"
                aria-pressed={isSelected}
                onClick={() => onSelectTimeControl(idx)}
                className={`clay-chip min-h-[44px] min-w-0 p-2.5 text-left ${
                  isSelected ? "clay-chip-selected" : ""
                } focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2`}
              >
                <div className="font-black text-sm text-[#2e2010]">{tc.label}</div>
                <div className="text-xs font-bold text-[#5c4630]">{tc.desc}</div>
              </button>
            );
          })}
        </div>

        {selectedTimeControl === ONLINE_TIME_CONTROLS.length - 1 && (
          <div className="clay-raised-sm space-y-3 p-3.5 min-w-0">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#5c4630]">
                Custom clock ({safeMin} | {safeInc})
              </span>
              <span className="camp-badge camp-badge-yellow !text-[11px] !py-0.5 !px-2.5">
                {(() => {
                  const estSec = safeMin * 60 + 40 * safeInc;
                  if (estSec < 180) return "Bullet";
                  if (estSec < 600) return "Blitz";
                  if (estSec < 1500) return "Rapid";
                  return "Classical";
                })()}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[repeat(2,minmax(0,1fr))] gap-3.5 min-w-0">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={minSliderId} className="text-xs font-black text-[#2e2010]">
                    Starting minutes
                  </label>
                  <input
                    type="number"
                    aria-label="Starting minutes value"
                    min={1}
                    max={120}
                    step={1}
                    value={customMinutes}
                    onChange={(e) => onCustomMinutesChange(Number(e.target.value))}
                    className="clay-inset w-20 min-h-[36px] px-2 text-center text-sm font-black tabular-nums focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2"
                  />
                </div>
                <input
                  id={minSliderId}
                  type="range"
                  min={1}
                  max={120}
                  step={1}
                  value={safeMin}
                  aria-label="Starting minutes slider"
                  onChange={(e) => onCustomMinutesChange(Number(e.target.value))}
                  className="clay-range"
                  style={{ "--range-pct": `${minPct}%` } as React.CSSProperties}
                />
              </div>

              <div className="min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor={incSliderId} className="text-xs font-black text-[#2e2010]">
                    Increment (seconds)
                  </label>
                  <input
                    type="number"
                    aria-label="Increment seconds value"
                    min={0}
                    max={60}
                    step={1}
                    value={customIncrement}
                    onChange={(e) => onCustomIncrementChange(Number(e.target.value))}
                    className="clay-inset w-20 min-h-[36px] px-2 text-center text-sm font-black tabular-nums focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2"
                  />
                </div>
                <input
                  id={incSliderId}
                  type="range"
                  min={0}
                  max={60}
                  step={1}
                  value={safeInc}
                  aria-label="Increment seconds slider"
                  onChange={(e) => onCustomIncrementChange(Number(e.target.value))}
                  className="clay-range"
                  style={{ "--range-pct": `${incPct}%` } as React.CSSProperties}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Side / Color Selection */}
      <div className="clay-raised p-4 sm:p-5 space-y-3 min-w-0">
        <label className="block text-xs font-black uppercase tracking-wider text-[#5c3800]">
          Your Color Preference
        </label>
        <div className="grid grid-cols-[repeat(3,minmax(0,1fr))] gap-2.5 min-w-0">
          <button
            type="button"
            aria-pressed={hostColor === "white"}
            onClick={() => onHostColorChange("white")}
            className={`clay-chip min-h-[56px] min-w-0 py-2 px-2 flex flex-col items-center justify-center gap-1.5 ${
              hostColor === "white" ? "clay-chip-selected" : ""
            } focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2`}
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-md grid grid-cols-2 grid-rows-2 overflow-hidden border border-[#5c4630]/35 shadow-inner"
            >
              <span className="bg-[#f5ead4]" />
              <span className="bg-[#4a3828]" />
              <span className="bg-[#4a3828]" />
              <span className="bg-[#f5ead4]" />
            </span>
            <span className="text-xs font-black text-[#2e2010]">White</span>
          </button>

          <button
            type="button"
            aria-pressed={hostColor === "random"}
            onClick={() => onHostColorChange("random")}
            className={`clay-chip min-h-[56px] min-w-0 py-2 px-2 flex flex-col items-center justify-center gap-1.5 ${
              hostColor === "random" ? "clay-chip-selected" : ""
            } focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2`}
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-md flex items-center justify-center bg-gradient-to-br from-[#f5ead4] via-[#d9c19c] to-[#4a3828] border border-[#5c4630]/35"
            >
              <Shuffle className="w-3.5 h-3.5 text-[#fdf8f0] drop-shadow" aria-hidden="true" />
            </span>
            <span className="text-xs font-black text-[#2e2010]">Random</span>
          </button>

          <button
            type="button"
            aria-pressed={hostColor === "black"}
            onClick={() => onHostColorChange("black")}
            className={`clay-chip min-h-[56px] min-w-0 py-2 px-2 flex flex-col items-center justify-center gap-1.5 ${
              hostColor === "black" ? "clay-chip-dark-selected" : ""
            } focus-visible:outline-2 focus-visible:outline-[#c97d10] focus-visible:outline-offset-2`}
          >
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-md grid grid-cols-2 grid-rows-2 overflow-hidden border border-[#5c4630]/35 shadow-inner"
            >
              <span className="bg-[#4a3828]" />
              <span className="bg-[#f5ead4]" />
              <span className="bg-[#f5ead4]" />
              <span className="bg-[#4a3828]" />
            </span>
            <span
              className={`text-xs font-black ${
                hostColor === "black" ? "text-[#fdf3e3]" : "text-[#2e2010]"
              }`}
            >
              Black
            </span>
          </button>
        </div>
      </div>

      {/* Match Rules Configurator */}
      <MatchRulesSelector rules={rules} onChange={onRulesChange} />
    </div>
  );
}
