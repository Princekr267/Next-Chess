"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { BOT_DIFFICULTIES, type BotDifficultyId } from "@/components/chess/bot-helpers";
import { ChessClock } from "@/components/chess/ChessClock";
import { DIFFICULTY_CONFIGS } from "@/lib/engine/difficulty";
import { formatQuotaSummary, type GameSettings } from "@/lib/game-settings";
import {
  INITIAL_BOARD_MAP,
  INITIAL_SQUARES,
  isLightSquare,
  PIECE_GLYPHS,
} from "@/lib/landing-board";
import { toRoomCodeTiles } from "@/lib/play-hub";

function MiniBoard({
  flipped,
}: {
  flipped: boolean;
}) {
  const squares = flipped ? [...INITIAL_SQUARES].reverse() : INITIAL_SQUARES;
  return (
    <div
      className="play-mini-board"
      data-flipped={flipped ? "true" : "false"}
      role="img"
      aria-label={`Chessboard preview oriented for ${flipped ? "Black" : "White"}`}
    >
      {squares.map((sq) => {
        const piece = INITIAL_BOARD_MAP[sq];
        const light = isLightSquare(sq);
        return (
          <span
            key={sq}
            className="flex items-center justify-center"
            style={{
              backgroundColor: light ? "var(--board-sq-light)" : "var(--board-sq-dark)",
            }}
          >
            {piece ? (
              <span
                aria-hidden="true"
                className="play-mini-piece"
                style={
                  {
                    color: piece.startsWith("w") ? "var(--ph-piece-white)" : "var(--ph-piece-black)",
                    "--piece-line": piece.startsWith("w") ? "var(--ph-piece-black)" : "var(--ph-piece-white)",
                  } as CSSProperties
                }
              >
                {PIECE_GLYPHS[piece]}
              </span>
            ) : null}
          </span>
        );
      })}
    </div>
  );
}

export function PlayHubPreview({
  mode,
  difficulty,
  onSelectDifficulty,
  playerColor,
  settings,
  faceToFace,
  timeControlSec,
  incrementSec,
  onlineTab,
  joinCode,
  isOnlineUnrated,
}: {
  mode: string;
  difficulty: BotDifficultyId;
  onSelectDifficulty?: (id: BotDifficultyId) => void;
  playerColor: "white" | "black" | "random";
  settings: GameSettings;
  faceToFace: boolean;
  timeControlSec: number;
  incrementSec: number;
  onlineTab: "create" | "join";
  joinCode: string;
  isOnlineUnrated: boolean;
}) {
  const [tickSec, setTickSec] = useState(0);
  const [showCodePreview, setShowCodePreview] = useState(false);

  // Subtle ticking preview for Online ChessClock (paused when tab is hidden)
  useEffect(() => {
    if (mode !== "online" || timeControlSec <= 0) return;
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setTickSec((s) => (s + 1) % 60);
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode, timeControlSec]);

  if (mode === "local") {
    const flipped = playerColor === "black";
    return (
      <div className="play-preview-well" data-preview="local">
        <div className="play-mini-board-wrap">
          <div className="play-mini-strip" data-rotated={faceToFace ? "true" : "false"}>
            <span>{flipped ? "White" : "Black"}</span>
            <span>{faceToFace ? "180°" : "Top"}</span>
          </div>
          <MiniBoard flipped={flipped} />
          <div className="play-mini-strip" data-rotated="false">
            <span>{flipped ? "Black" : "White"}</span>
            <span>Start</span>
          </div>
        </div>

        <div className="flex-1 min-w-0 space-y-2.5 text-center sm:text-left">
          <p className="text-xs font-black uppercase tracking-wider text-[var(--ph-muted)]">
            Live Pass &amp; Play Preview
          </p>
          <p className="text-lg font-black text-[var(--ph-ink)] leading-snug">
            {flipped ? "Black" : "White"} moves first ·{" "}
            {faceToFace ? "Top strip rotated 180°" : "Shared upright view"}
          </p>
          <div className="flex flex-wrap justify-center sm:justify-start gap-2 pt-1">
            <span className="play-seg-btn !min-h-[34px] !py-1 !px-3 pointer-events-none">
              Hints: {formatQuotaSummary(settings.hints)}
            </span>
            <span className="play-seg-btn !min-h-[34px] !py-1 !px-3 pointer-events-none">
              Undo: {formatQuotaSummary(settings.undo)}
            </span>
          </div>
        </div>
      </div>
    );
  }

  if (mode === "online") {
    const rawTiles = toRoomCodeTiles(onlineTab === "join" ? joinCode : "NX4C9K");
    const tiles = showCodePreview ? rawTiles : Array.from({ length: 6 }, () => "•");
    const displayMs = timeControlSec > 0 ? Math.max(0, (timeControlSec - tickSec) * 1000) : 0;
    return (
      <div className="play-preview-well" data-preview="online">
        <div className="flex flex-col items-center gap-2 shrink-0">
          <div className="play-room-tiles" aria-label={showCodePreview ? "Room code tile preview" : "Room code hidden"}>
            {tiles.map((ch, idx) => (
              <span
                key={`${idx}-${ch}`}
                className="play-room-tile"
                style={{ animationDelay: `${idx * 35}ms` }}
              >
                {ch}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setShowCodePreview((p) => !p)}
            className="text-[10px] font-bold uppercase tracking-wider text-[var(--ph-muted)] hover:text-[var(--ph-ink)] underline underline-offset-4 cursor-pointer"
          >
            {showCodePreview ? "Hide code" : "Show code"}
          </button>
        </div>

        <div className="flex-1 min-w-0 flex flex-col items-center sm:items-end gap-2">
          {timeControlSec > 0 ? (
            <ChessClock
              key={timeControlSec}
              timeMs={displayMs}
              isActive
              color="white"
              compact
            />
          ) : (
            <span className="play-seg-btn !min-h-[38px] !px-4 pointer-events-none">
              Unlimited time
            </span>
          )}
          <div className="flex flex-wrap justify-center sm:justify-end gap-2 text-xs font-bold text-[var(--ph-muted)]">
            <span>
              {timeControlSec > 0
                ? `${Math.round(timeControlSec / 60)} min + ${incrementSec}s`
                : "No clock"}
            </span>
            <span>·</span>
            <span>{isOnlineUnrated ? "Unrated" : "Rated"}</span>
          </div>
        </div>
      </div>
    );
  }

  /* Default: Bot live preview */
  const botIdx = Math.max(0, BOT_DIFFICULTIES.indexOf(difficulty));
  const cfg = DIFFICULTY_CONFIGS[difficulty];
  const barPcts = [26, 42, 60, 80, 100];

  return (
    <div className="play-preview-well" data-preview="bot">
      <div className="play-mini-board-wrap">
        <MiniBoard flipped={playerColor === "black"} />
      </div>

      <div className="flex-1 min-w-0 w-full space-y-3">
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-[var(--ph-muted)]">
              Stockfish Strength Meter
            </p>
            <p className="text-xl font-black text-[var(--ph-ink)]">
              {cfg.label}
              <span className="text-sm font-bold text-[var(--ph-muted)] ml-2">
                {cfg.uciElo !== undefined ? `~${cfg.uciElo} Elo` : `Skill ${cfg.skillLevel}`}
              </span>
            </p>
          </div>
          <span className="play-seg-btn !min-h-[32px] !px-2.5 !text-[11px] pointer-events-none">
            Playing {playerColor === "black" ? "Black" : "White"}
          </span>
        </div>

        <div className="play-meter-grid" role="group" aria-label="Engine strength">
          {BOT_DIFFICULTIES.map((id, idx) => {
            const tierCfg = DIFFICULTY_CONFIGS[id];
            const tierMeta =
              tierCfg.uciElo !== undefined
                ? `~${tierCfg.uciElo} Elo`
                : `Skill ${tierCfg.skillLevel}`;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={difficulty === id}
                aria-label={`${tierCfg.label} (${tierMeta})`}
                title={`${tierCfg.label} · ${tierMeta}`}
                onClick={() => onSelectDifficulty?.(id)}
                data-active={idx <= botIdx ? "true" : "false"}
                className="play-meter-bar"
                style={{ height: `${barPcts[idx] ?? 50}%`, "--bar": idx } as CSSProperties}
              />
            );
          })}
        </div>
        <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-[var(--ph-muted)]">
          {BOT_DIFFICULTIES.map((id) => (
            <button
              key={`${id}-lbl`}
              type="button"
              onClick={() => onSelectDifficulty?.(id)}
              className={`cursor-pointer hover:text-[var(--ph-ink)] ${
                difficulty === id ? "text-[var(--ph-ink)] font-black" : ""
              }`}
            >
              {DIFFICULTY_CONFIGS[id].label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
