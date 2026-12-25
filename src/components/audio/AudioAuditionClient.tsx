"use client";

import React, { useEffect, useState } from "react";
import { Volume2 } from "lucide-react";
import type { SoundEvent } from "@/lib/audio/events";
import type { EngineStats } from "@/lib/audio/engine";
import { THEME_LIST } from "@/lib/themes/registry";
import type { AudioPackId } from "@/lib/themes/types";
import { useSound } from "./AudioProvider";

const ALL_SFX_EVENTS: readonly SoundEvent[] = [
  "move",
  "capture",
  "castle",
  "promote",
  "check",
  "checkmate",
  "stalemate",
  "draw",
  "gameStart",
  "gameWin",
  "gameLose",
  "gameDraw",
  "illegal",
  "lowTime",
  "clockTick",
  "hintUsed",
  "takebackAccepted",
  "drawOffer",
  "resign",
  "challengeReceived",
  "friendRequest",
  "toast",
  "uiClick",
  "uiOn",
  "uiOff",
  "uiTab",
  "uiTick",
  "pageTurn",
  "thunder",
  "themeSwitch",
];

/**
 * Development-only audition bench for tuning sounds and the scroll melody by ear.
 * Shows live Web Audio node and voice counters. Uses CSS variables only.
 */
export function AudioAuditionClient() {
  const { playSound } = useSound();
  const [packId, setPackId] = useState<AudioPackId>("classic");
  const [engineStats, setEngineStats] = useState<EngineStats>({
    initialized: false,
    state: "uninitialized",
    activeVoices: 0,
    createdNodes: 0,
    disconnectedNodes: 0,
  });

  useEffect(() => {
    const id = window.setInterval(() => {
      void import("@/lib/audio/engine").then(({ audioEngine }) => {
        setEngineStats(audioEngine.getStats());
      });
    }, 300);
    return () => window.clearInterval(id);
  }, []);

  const handleMelody = async () => {
    const [{ audioEngine }, { sfxPlayer }, { SCROLL_STEPS }] = await Promise.all([
      import("@/lib/audio/engine"),
      import("@/lib/audio/sfx"),
      import("@/lib/audio/scroll-melody"),
    ]);
    await audioEngine.resume();
    for (let step = 0; step < SCROLL_STEPS; step += 1) {
      window.setTimeout(() => sfxPlayer.playScrollNote({ step, chapter: step % 11 === 0 }, packId), step * 190);
    }
  };

  const handleSfx = (event: SoundEvent) => {
    playSound(event, { packId });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <div className="camp-card-canvas rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <span className="camp-badge camp-badge-violet mb-1">DEV TOOLING</span>
            <h1 className="text-2xl font-black text-[var(--ink-dark)]">
              Audio Audition Bench
            </h1>
            <p className="text-xs font-medium text-[var(--ink-muted)]">
              All sounds are synthesized in your browser.
            </p>
          </div>
          <Volume2 className="w-6 h-6 text-[var(--accent-brand)]" aria-hidden="true" />
        </div>

        {/* Theme picker */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs font-black text-[var(--ink-dark)]">
            <span>Theme / Sound Pack</span>
            <select
              value={packId}
              onChange={(e) => setPackId(e.target.value as AudioPackId)}
              aria-label="Select theme sound pack"
              className="clay-inset min-h-[44px] px-3 rounded-xl text-sm font-bold text-[var(--ink-dark)]"
            >
              {THEME_LIST.map((t) => (
                <option key={t.id} value={t.audio.packId}>
                  {t.name} — {t.audio.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex items-end">
            <button
              type="button"
              onClick={() => void handleMelody()}
              className="camp-btn camp-btn-yellow min-h-[44px] w-full px-4 text-xs font-black"
            >
              Play scroll melody
            </button>
          </div>
        </div>

        {/* Live telemetry */}
        <div className="clay-inset rounded-xl p-3 grid grid-cols-2 gap-2 text-xs font-mono">
          <div>
            <div className="text-[var(--ink-muted)]">AudioContext</div>
            <div className="font-black text-[var(--ink-dark)]">{engineStats.state}</div>
          </div>
          <div>
            <div className="text-[var(--ink-muted)]">SFX Voices / Nodes</div>
            <div className="font-black text-[var(--ink-dark)]">
              {engineStats.activeVoices} / {engineStats.createdNodes - engineStats.disconnectedNodes}
            </div>
          </div>
        </div>
      </div>

      {/* SFX grid */}
      <div className="camp-card-canvas rounded-3xl p-6 space-y-3">
        <h2 className="text-lg font-black text-[var(--ink-dark)]">
          SFX Pad ({packId})
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {ALL_SFX_EVENTS.map((ev) => (
            <button
              key={ev}
              type="button"
              onClick={() => handleSfx(ev)}
              className="camp-btn camp-btn-white min-h-[44px] px-3 py-2 text-xs font-black text-[var(--ink-dark)]"
            >
              {ev}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
