"use client";

import React, { useEffect, useState } from "react";
import { Pause, Play, SkipBack, SkipForward, Volume2 } from "lucide-react";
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
  "themeSwitch",
];

/**
 * Development-only audition bench for tuning SFX timbres and Tone.js music recipes by ear.
 * Shows live Web Audio and Tone node/voice counters. Uses CSS variables only.
 */
export function AudioAuditionClient() {
  const { music, playSound, newVariation, previousVariation } = useSound();
  const [packId, setPackId] = useState<AudioPackId>("classic");
  const [seedInput, setSeedInput] = useState<string>("42");
  const [liteMode, setLiteMode] = useState(false);
  const [isPlayingLocal, setIsPlayingLocal] = useState(false);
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

  const handlePlayMusic = async () => {
    const seed = Math.max(1, Math.floor(Number(seedInput) || 1));
    const theme = THEME_LIST.find((t) => t.audio.packId === packId);
    const { audioEngine } = await import("@/lib/audio/engine");
    const { musicManager } = await import("@/lib/audio/music/manager");
    await audioEngine.resume();
    await musicManager.play({
      packId,
      themeName: theme?.name ?? packId,
      seed,
      liteMode,
    });
    setIsPlayingLocal(true);
  };

  const handlePauseMusic = async () => {
    const { musicManager } = await import("@/lib/audio/music/manager");
    musicManager.pause();
    setIsPlayingLocal(false);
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
              All sounds are synthesized in your browser (raw Web Audio SFX + Tone.js music).
            </p>
          </div>
          <Volume2 className="w-6 h-6 text-[var(--accent-brand)]" aria-hidden="true" />
        </div>

        {/* Theme + Seed picker */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

          <label className="flex flex-col gap-1 text-xs font-black text-[var(--ink-dark)]">
            <span>Seed</span>
            <input
              type="number"
              min={1}
              value={seedInput}
              onChange={(e) => setSeedInput(e.target.value)}
              aria-label="Music seed"
              className="clay-inset min-h-[44px] px-3 rounded-xl text-sm font-bold text-[var(--ink-dark)]"
            />
          </label>

          <div className="flex items-end">
            <button
              type="button"
              role="switch"
              aria-checked={liteMode}
              onClick={() => setLiteMode((v) => !v)}
              className={`camp-btn min-h-[44px] w-full text-xs font-black ${
                liteMode ? "camp-btn-yellow" : "camp-btn-slate"
              }`}
            >
              Lite Mode: {liteMode ? "On (no Reverb)" : "Off"}
            </button>
          </div>
        </div>

        {/* Music transport */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePlayMusic()}
            className="camp-btn camp-btn-teal min-h-[44px] px-4 text-xs font-black inline-flex items-center gap-1.5"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>Play / Crossfade</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePauseMusic()}
            className="camp-btn camp-btn-slate min-h-[44px] px-4 text-xs font-black inline-flex items-center gap-1.5"
          >
            <Pause className="w-4 h-4" aria-hidden="true" />
            <span>Pause</span>
          </button>
          <button
            type="button"
            onClick={previousVariation}
            aria-label="Previous variation"
            className="camp-btn camp-btn-slate min-h-[44px] px-3 text-xs font-black inline-flex items-center gap-1"
          >
            <SkipBack className="w-4 h-4" aria-hidden="true" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            onClick={newVariation}
            aria-label="New variation"
            className="camp-btn camp-btn-yellow min-h-[44px] px-3 text-xs font-black inline-flex items-center gap-1"
          >
            <SkipForward className="w-4 h-4" aria-hidden="true" />
            <span>New Seed</span>
          </button>
          <span className="text-xs font-bold text-[var(--ink-muted)] ml-auto">
            {music.nowPlaying || (isPlayingLocal ? "Playing…" : "Idle")}
          </span>
        </div>

        {/* Foley audition one-shots (while music is playing) */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-black uppercase tracking-wider text-[var(--ink-muted)]">
            Trigger Foley:
          </span>
          {(["droplet", "thunder", "iceCrack", "iceShimmer"] as const).map((shot) => (
            <button
              key={shot}
              type="button"
              onClick={() => {
                void import("@/lib/audio/music/manager").then(({ musicManager }) => {
                  musicManager.triggerAmbienceOneShot(shot);
                });
              }}
              className="camp-btn camp-btn-white min-h-[44px] px-3 py-1.5 text-xs font-black text-[var(--ink-dark)]"
            >
              {shot}
            </button>
          ))}
        </div>

        {/* Live telemetry */}
        <div className="clay-inset rounded-xl p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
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
          <div>
            <div className="text-[var(--ink-muted)]">Tone Active Nodes</div>
            <div className="font-black text-[var(--ink-dark)]">
              {music.activeToneNodes} ({music.createdToneNodes} cr / {music.disposedToneNodes} ds)
            </div>
          </div>
          <div>
            <div className="text-[var(--ink-muted)]">Active Pieces</div>
            <div className="font-black text-[var(--ink-dark)]">{music.activePieceCount}</div>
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
